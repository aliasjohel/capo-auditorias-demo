-- CAPO only. Forward review after phases 02-04; never replays schema phase 01.
begin;
set local lock_timeout='5s';
set local statement_timeout='90s';
do $guard$
begin
 if not exists(select 1 from capo_private.install_steps where step='01' and project_ref='pvbrrjaceohzievqhqjp' and code_sha256='3fb9844eb30a3d1c64ef3aa0d09dc099940fda3b75ce8c51fb8c29771879f245')
 or not exists(select 1 from capo_private.install_steps where step='04' and project_ref='pvbrrjaceohzievqhqjp') then raise exception 'CAPO baseline 01/04 not confirmed'; end if;
 if to_regprocedure('public.rls_auto_enable()') is not null then
  if not exists(select 1 from pg_proc where oid=to_regprocedure('public.rls_auto_enable()') and prorettype='event_trigger'::regtype and prosecdef) then raise exception 'Unexpected platform helper: review before changing grants'; end if;
  -- Automatic event-trigger invocation is retained; client RPC execution is not needed.
  revoke execute on function public.rls_auto_enable() from public,anon,authenticated;
 end if;
end;$guard$;
create index if not exists capo_activity_actor on public.capo_activity(actor);
create index if not exists capo_operations_actor on public.capo_operations(actor);
create index if not exists capo_records_created_by on public.capo_records(created_by);
create index if not exists capo_records_updated_by on public.capo_records(updated_by);
insert into capo_private.install_steps(step,project_ref,code_sha256)
values('security_review_01','pvbrrjaceohzievqhqjp','capo-security-review-v1')
on conflict(step) do nothing;
commit;
