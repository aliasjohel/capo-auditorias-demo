-- Auth Admin password changes invalidate sessions. Completion is service-only and CAS-bound to the prevalidated credential version.
create or replace function capo_private.credential_control(target uuid, operation text, fingerprint text, expected_version bigint, keep_session uuid, operator uuid) returns jsonb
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
   or not exists(select 1 from public.capo_members where user_id=target and active) then raise exception 'Cambio de contraseña no autorizado' using errcode='42501'; end if;
  update capo_private.temporary_credentials set required=false,changed_at=now(),fingerprint=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','') where user_id=target returning * into t;
  delete from auth.sessions where user_id=target and id<>keep_session;
 else raise exception 'Operación inválida'; end if;
 insert into public.capo_activity(actor,action,record_id,detail) values(operator,'credential_'||operation,target,jsonb_build_object('temporary',operation='issue'));
 return jsonb_build_object('required',t.required,'expires_at',t.expires_at,'version',t.version);
end;$$;

-- Completed credentials retain no fingerprint of the permanent password.
update capo_private.temporary_credentials set fingerprint=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','') where not required;
