-- CAPO pvbrrjaceohzievqhqjp only. Not applied to a hosted project by this agent.
-- For SQL Editor use the ordered, transactional scripts in manual-supabase/.
-- First create capo-evidence through the Storage Dashboard/API, never INSERT it.
-- SECTION 01: schema
create schema if not exists capo_private;
revoke all on schema capo_private from public, anon;
grant usage on schema capo_private to authenticated;

create table public.capo_members (
 user_id uuid primary key references auth.users(id),
 display_name text not null check(length(display_name) between 1 and 200),
 role text not null check(role in ('admin','auditor','direction')),
 active boolean not null default true,
 updated_at timestamptz not null default now()
);
create table public.capo_branch_access (
 user_id uuid not null references public.capo_members(user_id),
 branch_id uuid not null,
 can_audit boolean not null default false,
 can_report boolean not null default true,
 primary key(user_id,branch_id)
);
create table public.capo_records (
 kind text not null check(kind in ('branch','sector','control','audit','config')),
 id uuid not null,
 branch_id uuid,
 payload jsonb not null check(jsonb_typeof(payload)='object'),
 revision bigint not null default 1 check(revision>0),
 deleted boolean not null default false,
 created_by uuid not null references auth.users(id),
 updated_by uuid not null references auth.users(id),
 updated_at timestamptz not null default now(),
 primary key(kind,id),
 check((kind='audit' and branch_id is not null) or (kind<>'audit' and branch_id is null))
);
create index capo_records_branch on public.capo_records(branch_id);
create table public.capo_operations (
 operation_id uuid primary key,
 actor uuid not null references auth.users(id),
 kind text not null,
 record_id uuid not null,
 revision bigint not null,
 request_hash text not null,
 result jsonb not null,
 created_at timestamptz not null default now()
);
create table public.capo_activity (
 id bigint generated always as identity primary key,
 actor uuid not null references auth.users(id),
 action text not null,
 record_id uuid,
 at timestamptz not null default now(),
 detail jsonb not null default '{}'
);
alter table public.capo_members enable row level security;
alter table public.capo_branch_access enable row level security;
alter table public.capo_records enable row level security;
alter table public.capo_operations enable row level security;
alter table public.capo_activity enable row level security;
revoke all on public.capo_members,public.capo_branch_access,public.capo_records,public.capo_operations,public.capo_activity from public,anon,authenticated;
grant select on public.capo_members,public.capo_branch_access,public.capo_records,public.capo_activity to authenticated;

-- SECTION 02: security_rpc

create function capo_private.active_member() returns boolean
language sql stable security definer set search_path='' as $$
 select (select auth.uid()) is not null and coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false)=false and exists(
  select 1 from public.capo_members m where m.user_id=(select auth.uid()) and m.active
 ) and exists(select 1 from auth.users u where u.id=(select auth.uid()) and u.deleted_at is null and not coalesce(u.is_anonymous,false) and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<now()))
 and exists(select 1 from auth.sessions s where s.id::text=(select auth.jwt()->>'session_id') and s.user_id=(select auth.uid()));
$$;
create function capo_private.is_admin() returns boolean
language sql stable security definer set search_path='' as $$
 select capo_private.active_member() and exists(select 1 from public.capo_members where user_id=(select auth.uid()) and role='admin');
$$;
create function capo_private.branch_allowed(b uuid, writing boolean default false) returns boolean
language sql stable security definer set search_path='' as $$
 select capo_private.active_member() and (capo_private.is_admin() or exists(
 select 1 from public.capo_branch_access a join public.capo_members m on m.user_id=a.user_id
 where a.user_id=(select auth.uid()) and a.branch_id=b and (not writing or (m.role='auditor' and a.can_audit))));
$$;
create function capo_private.can_read(k text,i uuid,b uuid,p jsonb) returns boolean
language sql stable security definer set search_path='' as $$
 select capo_private.active_member() and case
 when k='audit' then capo_private.branch_allowed(b)
 when k='branch' then capo_private.branch_allowed(i)
 when k='control' then capo_private.is_admin() or coalesce(jsonb_array_length(p->'branchIds'),0)=0 or exists(
 select 1 from public.capo_branch_access a where a.user_id=(select auth.uid()) and p->'branchIds' ? a.branch_id::text)
 else true end;
$$;
create policy capo_member_read on public.capo_members for select to authenticated
 using(capo_private.active_member() and (user_id=(select auth.uid()) or capo_private.is_admin()));
create policy capo_access_read on public.capo_branch_access for select to authenticated
 using(capo_private.active_member() and (user_id=(select auth.uid()) or capo_private.is_admin()));
create policy capo_record_read on public.capo_records for select to authenticated
 using(capo_private.can_read(kind,id,branch_id,payload));
create policy capo_activity_read on public.capo_activity for select to authenticated using(capo_private.is_admin());

-- Every mutation is a transaction with revision CAS + an idempotency receipt.
-- The private definer is necessary to keep all direct table writes revoked.
create function capo_private.commit_record(op uuid,k text,i uuid,b uuid,p jsonb,expected bigint,tombstone boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare current public.capo_records; receipt public.capo_operations; result jsonb; who uuid=(select auth.uid()); admin boolean; f jsonb; v jsonb; limits jsonb; fingerprint text;
begin
 if not capo_private.active_member() then raise exception 'Cuenta no autorizada' using errcode='42501'; end if;
 admin=capo_private.is_admin();
 if op is null or k is null or i is null or p is null or expected is null or tombstone is null then raise exception 'Solicitud incompleta' using errcode='22023'; end if;
 fingerprint=encode(sha256(convert_to(jsonb_build_object('kind',k,'id',i,'branch',b,'payload',p,'expected',expected,'deleted',tombstone)::text,'UTF8')),'hex');
 -- Serialize retries of the same operation and competing insert/update requests.
 perform pg_advisory_xact_lock(hashtextextended(op::text,0));
 select * into receipt from public.capo_operations where operation_id=op;
 if found then
  if receipt.actor<>who or receipt.kind<>k or receipt.record_id<>i then raise exception 'Operación inválida' using errcode='42501'; end if;
  select * into current from public.capo_records where kind=k and id=i;
  if not found or not capo_private.can_read(k,i,current.branch_id,current.payload) then raise exception 'Acceso revocado' using errcode='42501'; end if;
  if not admin and (k<>'audit' or not capo_private.branch_allowed(current.branch_id,true) or current.created_by<>who) then raise exception 'Permiso de edición revocado' using errcode='42501'; end if;
  if receipt.request_hash<>fingerprint then raise exception 'La operación ya existe con otro contenido' using errcode='22023'; end if;
  return receipt.result;
 end if;
 if k not in ('branch','sector','control','audit','config') or expected<0 or jsonb_typeof(p)<>'object' then raise exception 'Registro inválido'; end if;
 if jsonb_path_exists(p, '$.**.data ? (@ like_regex "^data:")') then raise exception 'Los originales van a Storage privado'; end if;
 if k<>'config' and (p->>'id' is distinct from i::text) then raise exception 'Identificador inválido'; end if;
 if k='config' and i<>'00000000-0000-4000-8000-000000000001'::uuid then raise exception 'Configuración inválida'; end if;
 if k='config' and p->'videoLimits' is not null and ((p->'videoLimits'->>'megabytes')::numeric not between 1 and 20 or (p->'videoLimits'->>'seconds')::numeric not between 1 and 300) then raise exception 'Límites de video inválidos'; end if;
 perform pg_advisory_xact_lock(hashtextextended(k||i::text,0));
 select * into current from public.capo_records where kind=k and id=i for update;
 if not admin then
  if k<>'audit' or not capo_private.branch_allowed(b,true) or (current.id is not null and current.created_by<>who) then
   raise exception 'Sin permiso de edición' using errcode='42501';
  end if;
  if tombstone and (current.payload->>'status' is distinct from 'draft') then raise exception 'No se elimina una auditoría finalizada' using errcode='42501'; end if;
 end if;
 if current.id is not null and current.branch_id is distinct from b then raise exception 'No se cambia la sucursal del control' using errcode='42501'; end if;
 if k='audit' then
  if p->>'branchId' is distinct from b::text or p->>'status' not in ('draft','completed') or not exists(
   select 1 from public.capo_records where kind='branch' and id=b and not deleted
  ) then raise exception 'Sucursal o control inválido'; end if;
  select payload->'videoLimits' into limits from public.capo_records where kind='config' and id='00000000-0000-4000-8000-000000000001';
  for v in select * from jsonb_path_query(p,'$.items[*].videos[*]') loop
   if exists(select 1 from jsonb_path_query(current.payload,'$.items[*].videos[*]') old where old->'remoteFile'->>'path'=v->'remoteFile'->>'path') then continue; end if;
   if jsonb_typeof(v->'duration') is distinct from 'number' or (v->>'duration')::numeric<=0 or (v->>'duration')::numeric>coalesce((limits->>'seconds')::numeric,30) or v->'remoteFile' is null then raise exception 'Duración de video inválida'; end if;
   if (v->'remoteFile'->>'size')::bigint>coalesce((limits->>'megabytes')::numeric,20)*1048576 then raise exception 'Tamaño de video inválido'; end if;
  end loop;
  for f in select * from jsonb_path_query(p,'$.**.remoteFile') loop
   if f->>'path' !~ ('^'||i::text||'/[0-9a-f]{64}$') or (f->>'size')::bigint<=0 or (f->>'size')::bigint>20971520 or not exists(
    select 1 from storage.objects o where o.bucket_id='capo-evidence' and o.name=f->>'path' and (o.metadata->>'size')::bigint=(f->>'size')::bigint
   ) then raise exception 'Evidencia no confirmada en Storage privado'; end if;
  end loop;
 end if;
 if coalesce(current.revision,0)<>expected then
  if current.id is not null and not capo_private.can_read(k,i,current.branch_id,current.payload) then raise exception 'Sin acceso' using errcode='42501'; end if;
  return jsonb_build_object('conflict',true,'record',case when current.id is null then null else to_jsonb(current) end);
 end if;
 insert into public.capo_records(kind,id,branch_id,payload,revision,deleted,created_by,updated_by)
 values(k,i,b,p,expected+1,tombstone,who,who)
 on conflict(kind,id) do update set payload=excluded.payload,revision=excluded.revision,deleted=excluded.deleted,updated_by=who,updated_at=now()
 returning * into current;
 result=jsonb_build_object('conflict',false,'record',to_jsonb(current));
 insert into public.capo_operations(operation_id,actor,kind,record_id,revision,request_hash,result,created_at) values(op,who,k,i,current.revision,fingerprint,result,now());
 insert into public.capo_activity(actor,action,record_id,detail) values(who,case when tombstone then 'archive' else 'save' end,i,jsonb_build_object('kind',k,'revision',current.revision,'operation',op));
 return result;
end;$$;
create function public.capo_commit(operation_id uuid,kind text,id uuid,branch_id uuid,payload jsonb,expected_revision bigint,deleted boolean default false)
returns jsonb language sql security invoker set search_path='' as $$
 select capo_private.commit_record(operation_id,kind,id,branch_id,payload,expected_revision,deleted);
$$;

create function capo_private.set_member(target uuid, display text, member_role text, enabled boolean, branches jsonb)
returns void language plpgsql security definer set search_path='' as $$
begin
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
create function public.capo_set_member(target uuid,display text,member_role text,enabled boolean,branches jsonb)
returns void language sql security invoker set search_path='' as $$ select capo_private.set_member(target,display,member_role,enabled,branches); $$;

-- SECTION 03: storage
-- Create the bucket via Dashboard/API before running this section. SQL is used
-- only for checking its settings and creating access policies.
do $capo_bucket$
begin
 if not exists(select 1 from storage.buckets where id='capo-evidence' and public=false and file_size_limit=20971520
 and allowed_mime_types @> array['image/jpeg','image/png','image/webp','video/mp4','video/webm','video/quicktime','video/3gpp','video/ogg']::text[]
 and cardinality(allowed_mime_types)=8) then raise exception 'Crear/verificar capo-evidence privado: 20971520 bytes y los ocho MIME indicados en la guía, desde Storage/API'; end if;
end;$capo_bucket$;
create function capo_private.evidence_access(path text,writing boolean) returns boolean
language plpgsql stable security definer set search_path='' as $$
declare audit_id uuid; branch uuid; author uuid;
begin
 if not capo_private.active_member() then return false; end if;
 if path !~ '^[0-9a-f-]{36}/[0-9a-f]{64}$' then return false; end if;
 audit_id=split_part(path,'/',1)::uuid;
 select branch_id,created_by into branch,author from public.capo_records where kind='audit' and id=audit_id and not deleted;
 return found and capo_private.branch_allowed(branch,writing) and (not writing or capo_private.is_admin() or author=(select auth.uid()));
exception when invalid_text_representation then return false;
end;$$;
create policy capo_evidence_read on storage.objects for select to authenticated
 using(bucket_id='capo-evidence' and capo_private.evidence_access(name,false));
create policy capo_evidence_insert on storage.objects for insert to authenticated
 with check(bucket_id='capo-evidence' and capo_private.evidence_access(name,true));

-- SECTION 04: grants_realtime
-- Default EXECUTE belongs to PUBLIC in Postgres; revoke it explicitly.
revoke all on all functions in schema capo_private from public,anon,authenticated;
grant execute on function capo_private.active_member(),capo_private.is_admin(),capo_private.branch_allowed(uuid,boolean),capo_private.can_read(text,uuid,uuid,jsonb),capo_private.evidence_access(text,boolean) to authenticated;
grant execute on function capo_private.commit_record(uuid,text,uuid,uuid,jsonb,bigint,boolean),capo_private.set_member(uuid,text,text,boolean,jsonb) to authenticated;
revoke all on function public.capo_commit(uuid,text,uuid,uuid,jsonb,bigint,boolean),public.capo_set_member(uuid,text,text,boolean,jsonb) from public,anon;
grant execute on function public.capo_commit(uuid,text,uuid,uuid,jsonb,bigint,boolean),public.capo_set_member(uuid,text,text,boolean,jsonb) to authenticated;

-- Read-only Realtime uses the same RLS policies. Full pull repairs missed events.
do $capo_publication$ begin
 if not exists(select 1 from pg_publication where pubname='supabase_realtime') then raise exception 'No existe supabase_realtime: revisar el proyecto'; end if;
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='capo_records') then alter publication supabase_realtime add table public.capo_records; end if;
end;$capo_publication$;

-- SECTION 02B: support_rpc

create function capo_private.snapshot() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not capo_private.is_admin() then raise exception 'Solo administración' using errcode='42501'; end if;
 return jsonb_build_object('exportedAt',now(),'records',coalesce((select jsonb_agg(r) from public.capo_records r),'[]'::jsonb),
 'members',coalesce((select jsonb_agg(m) from public.capo_members m),'[]'::jsonb),
 'access',coalesce((select jsonb_agg(a) from public.capo_branch_access a),'[]'::jsonb),
 'activity',coalesce((select jsonb_agg(l) from public.capo_activity l),'[]'::jsonb));
end;$$;
create function public.capo_snapshot() returns jsonb language sql security invoker set search_path='' as $$select capo_private.snapshot();$$;
revoke all on function capo_private.snapshot(),public.capo_snapshot() from public,anon;
grant execute on function capo_private.snapshot(),public.capo_snapshot() to authenticated;

create function capo_private.usage() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not capo_private.active_member() then raise exception 'Cuenta no autorizada' using errcode='42501'; end if;
 return jsonb_build_object('storageBytes',coalesce((select sum(coalesce((metadata->>'size')::bigint,0)) from storage.objects where bucket_id='capo-evidence'),0),
 'storageObjects',(select count(*) from storage.objects where bucket_id='capo-evidence'),
 'recordsBytes',pg_total_relation_size('public.capo_records')+pg_total_relation_size('public.capo_operations')+pg_total_relation_size('public.capo_activity'),
 'measuredAt',now());
end;$$;
create function public.capo_usage() returns jsonb language sql security invoker set search_path='' as $$select capo_private.usage();$$;
revoke all on function capo_private.usage(),public.capo_usage() from public,anon;
grant execute on function capo_private.usage(),public.capo_usage() to authenticated;

create function capo_private.check_report(ids uuid[]) returns boolean language plpgsql stable security definer set search_path='' as $$
begin
 if not capo_private.active_member() then raise exception 'Cuenta no autorizada' using errcode='42501'; end if;
 if exists(select 1 from unnest(ids) i where not exists(
  select 1 from public.capo_records r where r.kind='audit' and r.id=i and not r.deleted and (
    capo_private.is_admin() or exists(select 1 from public.capo_branch_access a where a.user_id=(select auth.uid()) and a.branch_id=r.branch_id and a.can_report)
  )
 )) then raise exception 'Informe fuera de permisos' using errcode='42501'; end if;
 return true;
end;$$;
create function public.capo_check_report(ids uuid[]) returns boolean language sql security invoker set search_path='' as $$select capo_private.check_report(ids);$$;
revoke all on function capo_private.check_report(uuid[]),public.capo_check_report(uuid[]) from public,anon;
grant execute on function capo_private.check_report(uuid[]),public.capo_check_report(uuid[]) to authenticated;
