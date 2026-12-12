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
 select code_sha256 into previous_hash from capo_private.install_steps where step='05';
 if previous_hash is not null and previous_hash<>'f8f46e3a75fe49c4ebda51dc2965ac8f0549b78f7497b2876c5e3fa093c539ac' then raise exception 'El paso 05 fue aplicado con otro contenido: no sobrescribir; revisar migración de actualización'; end if;
if previous_hash='f8f46e3a75fe49c4ebda51dc2965ac8f0549b78f7497b2876c5e3fa093c539ac' then raise notice 'Paso 05 ya aplicado: no se repite'; return; end if;
 execute $capo_body_05$
-- Completar estos valores en SQL Editor, nunca enviar contraseñas ni tokens.
do $bootstrap$
declare account_text text := 'PEGAR_UUID_AUTH_DE_ALEJANDRO';
 expected_email text := 'PEGAR_CORREO_AUTH_DE_ALEJANDRO';
 account uuid;
begin
 if account_text !~ '^[0-9a-fA-F-]{36}$' or expected_email like 'PEGAR_%' then raise exception 'Completar UUID y correo del primer administrador creado en Auth Users'; end if;
 account:=account_text::uuid;
 if not exists(select 1 from auth.users where id=account and lower(email)=lower(expected_email) and email_confirmed_at is not null and deleted_at is null and coalesce(is_anonymous,false)=false and (banned_until is null or banned_until<now())) then raise exception 'La cuenta no existe, no coincide, no está confirmada o está bloqueada'; end if;
 if exists(select 1 from public.capo_members where role='admin' and active and user_id<>account) then raise exception 'Ya hay otro administrador; usar la administración de CAPO, no este bootstrap'; end if;
 insert into public.capo_members(user_id,display_name,role,active) values(account,'Alejandro','admin',true) on conflict(user_id) do update set display_name=excluded.display_name,role='admin',active=true,updated_at=now();
 insert into public.capo_activity(actor,action,detail) values(account,'bootstrap_admin',jsonb_build_object('channel','manual SQL Editor','database_role',current_user));
end;$bootstrap$;
$capo_body_05$;
 insert into capo_private.install_steps(step,project_ref,code_sha256) values('05','pvbrrjaceohzievqhqjp','f8f46e3a75fe49c4ebda51dc2965ac8f0549b78f7497b2876c5e3fa093c539ac') on conflict(step) do update set applied_at=now(),database_role=current_user;
end;$capo_install$;
commit;
select step,project_ref,code_sha256,applied_at from capo_private.install_steps where step='05';
