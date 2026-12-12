-- Esperado: cinco tablas con rls=true; cero filas de negocio.
select step,project_ref,applied_at from capo_private.install_steps order by step;
select c.relname,c.relrowsecurity as rls from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in ('capo_members','capo_branch_access','capo_records','capo_operations','capo_activity') order by c.relname;
select 'members' as tabla,count(*) from public.capo_members union all select 'records',count(*) from public.capo_records union all select 'operations',count(*) from public.capo_operations union all select 'activity',count(*) from public.capo_activity;
