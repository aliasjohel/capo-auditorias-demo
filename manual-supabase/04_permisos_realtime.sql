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

if to_regclass('capo_private.install_steps') is null then raise exception 'Ejecutar y verificar 01 primero'; end if;
 if exists(select 1 from capo_private.install_steps where project_ref<>'pvbrrjaceohzievqhqjp') then raise exception 'Registro ligado a otro proyecto'; end if;
if not exists(select 1 from capo_private.install_steps where step='03' and project_ref='pvbrrjaceohzievqhqjp' and code_sha256='5798a76efa77d7086822a655e492cad8a40988448dcb851116c70423eda3c4a7') then raise exception 'Falta el paso 03 de esta misma versión del paquete'; end if;
 select code_sha256 into previous_hash from capo_private.install_steps where step='04';
 if previous_hash is not null and previous_hash<>'16a2442e465675ba1cb0238fe371ac0a0baf958f7bfe6125db6ed79f0d5206da' then raise exception 'El paso 04 fue aplicado con otro contenido: no sobrescribir; revisar migración de actualización'; end if;
if previous_hash='16a2442e465675ba1cb0238fe371ac0a0baf958f7bfe6125db6ed79f0d5206da' then raise notice 'Paso 04 ya aplicado: no se repite'; return; end if;
 execute $capo_body_04$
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

grant execute on function capo_private.snapshot(),capo_private.usage(),capo_private.check_report(uuid[]),public.capo_snapshot(),public.capo_usage(),public.capo_check_report(uuid[]) to authenticated;

notify pgrst,'reload schema';
$capo_body_04$;
 insert into capo_private.install_steps(step,project_ref,code_sha256) values('04','pvbrrjaceohzievqhqjp','16a2442e465675ba1cb0238fe371ac0a0baf958f7bfe6125db6ed79f0d5206da') on conflict(step) do update set applied_at=now(),database_role=current_user;
end;$capo_install$;
commit;
select step,project_ref,code_sha256,applied_at from capo_private.install_steps where step='04';
