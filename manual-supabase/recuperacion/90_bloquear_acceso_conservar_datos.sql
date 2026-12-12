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
if not exists(select 1 from capo_private.install_steps where step='04' and project_ref='pvbrrjaceohzievqhqjp' and code_sha256='16a2442e465675ba1cb0238fe371ac0a0baf958f7bfe6125db6ed79f0d5206da') then raise exception 'Falta el paso 04 de esta misma versión del paquete'; end if;
 select code_sha256 into previous_hash from capo_private.install_steps where step='90';
 if previous_hash is not null and previous_hash<>'2f26bc7577214eb3201a75410932b311a767206d185cb1278abeec8c64c75b78' then raise exception 'El paso 90 fue aplicado con otro contenido: no sobrescribir; revisar migración de actualización'; end if;

 execute $capo_body_90$
revoke all on public.capo_members,public.capo_branch_access,public.capo_records,public.capo_operations,public.capo_activity from public,anon,authenticated;
revoke usage on schema capo_private from public,anon,authenticated;
revoke all on all functions in schema capo_private from public,anon,authenticated;
revoke all on function public.capo_commit(uuid,text,uuid,uuid,jsonb,bigint,boolean),public.capo_set_member(uuid,text,text,boolean,jsonb),public.capo_snapshot(),public.capo_usage(),public.capo_check_report(uuid[]) from public,anon,authenticated;
$capo_body_90$;
 insert into capo_private.install_steps(step,project_ref,code_sha256) values('90','pvbrrjaceohzievqhqjp','2f26bc7577214eb3201a75410932b311a767206d185cb1278abeec8c64c75b78') on conflict(step) do update set applied_at=now(),database_role=current_user;
end;$capo_install$;
commit;
select step,project_ref,code_sha256,applied_at from capo_private.install_steps where step='90';
