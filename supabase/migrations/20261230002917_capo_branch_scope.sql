-- CAPO pvbrrjaceohzievqhqjp only. No existing assignment is expanded.
alter table public.capo_members add column all_branches boolean not null default false;
alter table public.capo_members add column all_can_audit boolean not null default false;
alter table public.capo_members add column all_can_report boolean not null default false;

create function capo_private.branch_permission(b uuid, permission text) returns boolean
language sql stable security definer set search_path='' as $$
 select capo_private.active_member() and exists(
  select 1 from public.capo_members m where m.user_id=(select auth.uid()) and (
   m.role='admin' or
   case when m.all_branches then
    exists(select 1 from public.capo_records r where r.kind='branch' and r.id=b and not r.deleted
     and r.payload->>'active'='true' and nullif(r.payload->>'deletedAt','') is null
     and not exists(select 1 from capo_private.test_data_archive t where t.kind='branch' and t.id=b))
    and (permission='read' or (permission='audit' and m.role='auditor' and m.all_can_audit)
     or (permission='report' and m.all_can_report))
   else exists(select 1 from public.capo_branch_access a where a.user_id=m.user_id and a.branch_id=b
    and (permission='read' or (permission='audit' and m.role='auditor' and a.can_audit)
     or (permission='report' and a.can_report))) end
  )
 );
$$;
create or replace function capo_private.branch_allowed(b uuid, writing boolean default false)
returns boolean language sql stable security definer set search_path='' as $$
 select capo_private.branch_permission(b,case when writing then 'audit' else 'read' end);
$$;
create or replace function capo_private.can_read(k text,i uuid,b uuid,p jsonb)
returns boolean language sql stable security definer set search_path='' as $$
 select capo_private.active_member() and case
 when k='audit' then capo_private.branch_allowed(b)
 when k='branch' then capo_private.branch_allowed(i)
 when k='control' then capo_private.is_admin() or coalesce(jsonb_array_length(p->'branchIds'),0)=0 or exists(
  select 1 from jsonb_array_elements_text(p->'branchIds') x where capo_private.branch_allowed(x::uuid))
 else true end;
$$;
create or replace function capo_private.check_report(ids uuid[]) returns boolean
language plpgsql stable security definer set search_path='' as $$
begin
 if not capo_private.active_member() then raise exception 'Cuenta no autorizada' using errcode='42501'; end if;
 if exists(select 1 from unnest(ids) i where not exists(
  select 1 from public.capo_records r where r.kind='audit' and r.id=i and not r.deleted
   and capo_private.branch_permission(r.branch_id,'report')
 )) then raise exception 'Informe fuera de permisos' using errcode='42501'; end if;
 return true;
end;$$;

-- A separate RPC keeps older clients compatible: their updates preserve the
-- explicit global scope. The existing administration guard and lock still run.
create function capo_private.set_member_access(target uuid,display text,member_role text,enabled boolean,branches jsonb,
 all_branches boolean,all_can_audit boolean,all_can_report boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 if all_branches is null or all_can_audit is null or all_can_report is null then
  raise exception 'Alcance de sucursales inválido'; end if;
 perform capo_private.set_member(target,display,member_role,enabled,branches);
 update public.capo_members m set all_branches=set_member_access.all_branches,
  all_can_audit=(member_role='auditor' and set_member_access.all_can_audit),
  all_can_report=set_member_access.all_can_report,updated_at=now() where m.user_id=target;
 insert into public.capo_activity(actor,action,record_id,detail) values((select auth.uid()),'member_branch_scope',target,
  jsonb_build_object('all_branches',all_branches,'can_audit',member_role='auditor' and all_can_audit,'can_report',all_can_report));
end;$$;
create function public.capo_set_member_access(target uuid,display text,member_role text,enabled boolean,branches jsonb,
 all_branches boolean,all_can_audit boolean,all_can_report boolean) returns void
language sql security invoker set search_path='' as $$
 select capo_private.set_member_access(target,display,member_role,enabled,branches,all_branches,all_can_audit,all_can_report);
$$;
revoke all on function capo_private.branch_permission(uuid,text),capo_private.set_member_access(uuid,text,text,boolean,jsonb,boolean,boolean,boolean),public.capo_set_member_access(uuid,text,text,boolean,jsonb,boolean,boolean,boolean) from public,anon,authenticated;
grant execute on function capo_private.branch_permission(uuid,text),capo_private.set_member_access(uuid,text,text,boolean,jsonb,boolean,boolean,boolean),public.capo_set_member_access(uuid,text,text,boolean,jsonb,boolean,boolean,boolean) to authenticated;
-- Periodic full authorization refresh remains the fallback for missed events.
do $$ begin
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='capo_members') then
  alter publication supabase_realtime add table public.capo_members;
 end if;
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='capo_branch_access') then
  alter publication supabase_realtime add table public.capo_branch_access;
 end if;
end;$$;
notify pgrst,'reload schema';
