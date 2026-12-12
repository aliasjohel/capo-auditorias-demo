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
 select code_sha256 into previous_hash from capo_private.install_steps where step='91';
 if previous_hash is not null and previous_hash<>'1112be2315a5c100321a9ab2407064b0288f8be415778e1640fd82bbb53d2814' then raise exception 'El paso 91 fue aplicado con otro contenido: no sobrescribir; revisar migración de actualización'; end if;

 execute $capo_body_91$
do $check$ begin if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in ('capo_members','capo_branch_access','capo_records','capo_operations','capo_activity') and not c.relrowsecurity) then raise exception 'No reabrir: RLS deshabilitado'; end if; end;$check$;
do $bucket$ begin if not exists(select 1 from storage.buckets where id='capo-evidence' and public=false and file_size_limit=20971520 and allowed_mime_types @> array['image/jpeg','image/png','image/webp','video/mp4','video/webm','video/quicktime','video/3gpp','video/ogg']::text[] and cardinality(allowed_mime_types)=8) then raise exception 'No reabrir: revisar bucket privado y límites'; end if; end;$bucket$;
grant usage on schema capo_private to authenticated;
grant select on public.capo_members,public.capo_branch_access,public.capo_records,public.capo_activity to authenticated;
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
$capo_body_91$;
 insert into capo_private.install_steps(step,project_ref,code_sha256) values('91','pvbrrjaceohzievqhqjp','1112be2315a5c100321a9ab2407064b0288f8be415778e1640fd82bbb53d2814') on conflict(step) do update set applied_at=now(),database_role=current_user;
end;$capo_install$;
commit;
select step,project_ref,code_sha256,applied_at from capo_private.install_steps where step='91';
