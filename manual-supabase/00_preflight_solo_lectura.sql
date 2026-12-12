-- CAPO exclusivamente. Ejecutar en:
-- https://supabase.com/dashboard/project/pvbrrjaceohzievqhqjp/sql/new
-- Confirmar en la barra de direcciones y cabecera el proyecto ANTES de Run.
-- Este archivo solo consulta metadatos. No imprime claves, contraseñas o tokens.
-- PostgreSQL por sí solo no identifica de forma fiable el ref del panel.
select current_database() as base_de_datos,
 current_user as rol_sql,
 has_schema_privilege(current_user,'public','CREATE') as puede_crear_en_public,
 has_table_privilege(current_user,'auth.users','SELECT') as puede_verificar_usuarios_auth,
 has_table_privilege(current_user,'auth.sessions','SELECT') as puede_validar_sesiones,
 current_setting('server_version') as version_postgres;

select n.nspname as esquema,c.relname as objeto,c.relkind,c.relrowsecurity as rls
 from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where (n.nspname='public' and c.relname like 'capo\_%' escape '\')
 or n.nspname='capo_private'
 order by 1,2;

select n.nspname as esquema,p.proname as funcion
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where (n.nspname='public' and p.proname like 'capo\_%' escape '\') or n.nspname='capo_private'
 order by 1,2;

select id,name,public,file_size_limit,allowed_mime_types
 from storage.buckets where id='capo-evidence';
select count(*) as archivos_capo,coalesce(sum((metadata->>'size')::numeric),0) as bytes_declarados
 from storage.objects where bucket_id='capo-evidence';
select schemaname,tablename,policyname,roles,cmd,permissive,qual,with_check
 from pg_policies where policyname like 'capo\_%' escape '\'
 or (schemaname='public' and tablename like 'capo\_%' escape '\')
 or (schemaname='storage' and tablename='objects') order by 1,2,3;
select pubname,puballtables from pg_publication where pubname='supabase_realtime';
select schemaname,tablename from pg_publication_tables
 where pubname='supabase_realtime' and tablename like 'capo\_%' escape '\';

-- Si aparecen objetos CAPO y no sabemos quién los creó, DETENERSE.
-- No borrar ni sustituirlos. Compartir solo estas salidas de metadatos para revisar.
