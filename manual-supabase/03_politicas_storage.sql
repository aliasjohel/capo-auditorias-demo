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
if not exists(select 1 from capo_private.install_steps where step='02' and project_ref='pvbrrjaceohzievqhqjp' and code_sha256='79b4cbf016432251c0122faaa5ff0523db8103b3aa95f1f7efb7828593a9394b') then raise exception 'Falta el paso 02 de esta misma versión del paquete'; end if;
 select code_sha256 into previous_hash from capo_private.install_steps where step='03';
 if previous_hash is not null and previous_hash<>'5798a76efa77d7086822a655e492cad8a40988448dcb851116c70423eda3c4a7' then raise exception 'El paso 03 fue aplicado con otro contenido: no sobrescribir; revisar migración de actualización'; end if;
if previous_hash='5798a76efa77d7086822a655e492cad8a40988448dcb851116c70423eda3c4a7' then raise notice 'Paso 03 ya aplicado: no se repite'; return; end if;
 execute $capo_body_03$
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

revoke all on all functions in schema capo_private from public,anon,authenticated;

revoke all on function public.capo_commit(uuid,text,uuid,uuid,jsonb,bigint,boolean),public.capo_set_member(uuid,text,text,boolean,jsonb),public.capo_snapshot(),public.capo_usage(),public.capo_check_report(uuid[]) from public,anon,authenticated;
$capo_body_03$;
 insert into capo_private.install_steps(step,project_ref,code_sha256) values('03','pvbrrjaceohzievqhqjp','5798a76efa77d7086822a655e492cad8a40988448dcb851116c70423eda3c4a7') on conflict(step) do update set applied_at=now(),database_role=current_user;
end;$capo_install$;
commit;
select step,project_ref,code_sha256,applied_at from capo_private.install_steps where step='03';
