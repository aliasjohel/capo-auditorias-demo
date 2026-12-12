-- CAPO pvbrrjaceohzievqhqjp exclusivamente. Paquete manual v1. Leer README.md.
-- No ejecutar contra otro proyecto. Rellenar solo dashboard_url, sin secretos.
begin;
set local lock_timeout='5s';
set local statement_timeout='90s';
do $capo_install$
declare dashboard_url text := 'PEGAR_URL_ACTUAL_DEL_SQL_EDITOR'; server_ref text; previous_hash text;
begin

 -- Confirmación humana, no una prueba criptográfica de identidad del servidor.
 -- Copiar AQUÍ la URL visible de SQL Editor del proyecto CAPO, sin parámetros.
 if dashboard_url !~ '^https://supabase\.com/dashboard/project/pvbrrjaceohzievqhqjp/sql(/[^?#]*)?$' then
  raise exception 'Confirmar primero la URL del SQL Editor de CAPO: pvbrrjaceohzievqhqjp';
 end if;
 server_ref=nullif(current_setting('supabase.project_ref',true),'');
 if server_ref is not null and server_ref<>'pvbrrjaceohzievqhqjp' then raise exception 'El servidor informa otro proyecto'; end if;
 if to_regclass('auth.sessions') is null or to_regclass('storage.objects') is null then raise exception 'No es el esquema Supabase esperado'; end if;
 perform pg_advisory_xact_lock(hashtextextended('capo-install-pvbrrjaceohzievqhqjp',0));


 if to_regclass('capo_private.install_steps') is null then
  if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where (n.nspname='public' and c.relname like 'capo\_%' escape '\') or n.nspname='capo_private')
   or exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where (n.nspname='public' and p.proname like 'capo\_%' escape '\') or n.nspname='capo_private') then raise exception 'Hay objetos CAPO previos sin registro: detenerse y revisar 00; no borrar'; end if;
  create schema if not exists capo_private;
  revoke all on schema capo_private from public,anon,authenticated;
  create table capo_private.install_steps(step text primary key,project_ref text not null check(project_ref='pvbrrjaceohzievqhqjp'),code_sha256 text not null,applied_at timestamptz not null default now(),database_role text not null default current_user);
  alter table capo_private.install_steps enable row level security;
  revoke all on capo_private.install_steps from public,anon,authenticated;
 end if;

 if exists(select 1 from capo_private.install_steps where project_ref<>'pvbrrjaceohzievqhqjp') then raise exception 'Registro ligado a otro proyecto'; end if;

 select code_sha256 into previous_hash from capo_private.install_steps where step='01';
 if previous_hash is not null and previous_hash<>'3fb9844eb30a3d1c64ef3aa0d09dc099940fda3b75ce8c51fb8c29771879f245' then raise exception 'El paso 01 fue aplicado con otro contenido: no sobrescribir; revisar migración de actualización'; end if;
if previous_hash='3fb9844eb30a3d1c64ef3aa0d09dc099940fda3b75ce8c51fb8c29771879f245' then raise notice 'Paso 01 ya aplicado: no se repite'; return; end if;
 execute $capo_body_01$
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
$capo_body_01$;
 insert into capo_private.install_steps(step,project_ref,code_sha256) values('01','pvbrrjaceohzievqhqjp','3fb9844eb30a3d1c64ef3aa0d09dc099940fda3b75ce8c51fb8c29771879f245') on conflict(step) do update set applied_at=now(),database_role=current_user;
end;$capo_install$;
commit;
select step,project_ref,code_sha256,applied_at from capo_private.install_steps where step='01';
