-- CAPO only. Additive credential gate; existing users and installation phases stay intact.
create table capo_private.temporary_credentials (
 user_id uuid primary key references auth.users(id) on delete cascade,
 required boolean not null default true,
 expires_at timestamptz not null,
 fingerprint text not null check(fingerprint ~ '^[0-9a-f]{64}$'),
 version bigint not null default 1,
 changed_at timestamptz
);
alter table capo_private.temporary_credentials enable row level security;
revoke all on capo_private.temporary_credentials from public,anon,authenticated;

create function capo_private.session_member() returns boolean
language sql stable security definer set search_path='' as $$
 select (select auth.uid()) is not null and coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false)=false and exists(
  select 1 from public.capo_members m where m.user_id=(select auth.uid()) and m.active
 ) and exists(select 1 from auth.users u where u.id=(select auth.uid()) and u.deleted_at is null and not coalesce(u.is_anonymous,false) and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<now()))
 and exists(select 1 from auth.sessions s where s.id::text=(select auth.jwt()->>'session_id') and s.user_id=(select auth.uid()));
$$;
create or replace function capo_private.set_member(target uuid, display text, member_role text, enabled boolean, branches jsonb)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended('capo-member-administration',0));
 perform 1 from public.capo_members where user_id=(select auth.uid()) and active and role='admin' for update;
 if not found then raise exception 'Administración no autorizada' using errcode='42501'; end if;
 if not capo_private.is_admin() or target=(select auth.uid()) then raise exception 'No se modifican permisos propios' using errcode='42501'; end if;
 if member_role not in ('admin','auditor','direction') or jsonb_typeof(branches)<>'array' then raise exception 'Permisos inválidos'; end if;
 if exists(select 1 from jsonb_array_elements(branches) j where not exists(select 1 from public.capo_records r where r.kind='branch' and r.id=(j->>'branch_id')::uuid and not r.deleted)) then raise exception 'Sucursal no disponible'; end if;
 insert into public.capo_members(user_id,display_name,role,active) values(target,display,member_role,enabled)
 on conflict(user_id) do update set display_name=excluded.display_name,role=excluded.role,active=excluded.active,updated_at=now();
 delete from public.capo_branch_access where user_id=target;
 insert into public.capo_branch_access(user_id,branch_id,can_audit,can_report)
 select target,(j->>'branch_id')::uuid,coalesce((j->>'can_audit')::boolean,false),coalesce((j->>'can_report')::boolean,true) from jsonb_array_elements(branches) j
 where exists(select 1 from public.capo_records r where r.kind='branch' and r.id=(j->>'branch_id')::uuid and not r.deleted);
 insert into public.capo_activity(actor,action,record_id,detail) values((select auth.uid()),'member_access',target,jsonb_build_object('active',enabled,'role',member_role));
end;$$;


create or replace function capo_private.active_member() returns boolean
language sql stable security definer set search_path='' as $$
 select capo_private.session_member() and not exists(
 select 1 from capo_private.temporary_credentials t where t.user_id=(select auth.uid()) and t.required);
$$;
create function capo_private.access_state() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare t capo_private.temporary_credentials;
begin
 if not capo_private.session_member() then raise exception 'Sesión no autorizada' using errcode='42501'; end if;
 select * into t from capo_private.temporary_credentials where user_id=(select auth.uid());
 return jsonb_build_object('required',coalesce(t.required,false),'expires_at',t.expires_at,
 'expired',coalesce(t.required and t.expires_at<=now(),false),'version',t.version,
 'session_id',(select auth.jwt()->>'session_id'));
end;$$;
create function public.capo_access_state() returns jsonb
language sql security invoker set search_path='' as $$select capo_private.access_state();$$;

create function capo_private.credential_control(target uuid, operation text, fingerprint text, expected_version bigint, keep_session uuid, operator uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare t capo_private.temporary_credentials;
begin
 if operation='inventory' then
  return coalesce((select jsonb_agg(jsonb_build_object('user_id',c.user_id,'required',c.required,'expires_at',c.expires_at,'changed_at',c.changed_at)) from capo_private.temporary_credentials c),'[]'::jsonb);
 end if;
 if not exists(select 1 from auth.users where id=target and deleted_at is null) then raise exception 'Cuenta inexistente'; end if;
 perform pg_advisory_xact_lock(hashtextextended('capo-credential-'||target::text,0));
 select * into t from capo_private.temporary_credentials where user_id=target for update;
 if operation='state' then return to_jsonb(t); end if;
 if fingerprint is null or fingerprint !~ '^[0-9a-f]{64}$' then raise exception 'Huella inválida'; end if;
 if operation='issue' then
  if not exists(select 1 from public.capo_members m join auth.sessions s on s.user_id=m.user_id join auth.users u on u.id=m.user_id
   where m.user_id=operator and m.role='admin' and m.active and s.id=keep_session and u.deleted_at is null and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<now())
   and not exists(select 1 from capo_private.temporary_credentials c where c.user_id=operator and c.required)) then raise exception 'Administración no autorizada' using errcode='42501'; end if;
  insert into capo_private.temporary_credentials(user_id,required,expires_at,fingerprint,version)
  values(target,true,now()+interval '24 hours',fingerprint,1)
  on conflict(user_id) do update set required=true,expires_at=now()+interval '24 hours',fingerprint=excluded.fingerprint,version=temporary_credentials.version+1,changed_at=null
  returning * into t;
  delete from auth.sessions where user_id=target;
 elsif operation='complete' then
  if operator<>target or t.user_id is null or not t.required or t.expires_at<=now() or t.version<>expected_version or t.fingerprint=fingerprint
   or not exists(select 1 from auth.sessions where id=keep_session and user_id=target)
   or not exists(select 1 from public.capo_members where user_id=target and active) then raise exception 'Cambio de contraseña no autorizado' using errcode='42501'; end if;
  update capo_private.temporary_credentials set required=false,changed_at=now(),fingerprint=credential_control.fingerprint where user_id=target returning * into t;
  delete from auth.sessions where user_id=target and id<>keep_session;
 else raise exception 'Operación inválida'; end if;
 insert into public.capo_activity(actor,action,record_id,detail) values(operator,'credential_'||operation,target,jsonb_build_object('temporary',operation='issue'));
 return jsonb_build_object('required',t.required,'expires_at',t.expires_at,'version',t.version);
end;$$;
create function public.capo_credential_control(target uuid,operation text,fingerprint text default null,expected_version bigint default null,keep_session uuid default null,operator uuid default null) returns jsonb
language sql security invoker set search_path='' as $$select capo_private.credential_control(target,operation,fingerprint,expected_version,keep_session,operator);$$;

revoke all on function capo_private.session_member(),capo_private.access_state(),public.capo_access_state() from public,anon;
grant execute on function capo_private.session_member(),capo_private.access_state(),public.capo_access_state() to authenticated;
revoke all on function capo_private.credential_control(uuid,text,text,bigint,uuid,uuid),public.capo_credential_control(uuid,text,text,bigint,uuid,uuid) from public,anon,authenticated;
grant usage on schema capo_private to service_role;
grant execute on function capo_private.credential_control(uuid,text,text,bigint,uuid,uuid),public.capo_credential_control(uuid,text,text,bigint,uuid,uuid) to service_role;
notify pgrst,'reload schema';
