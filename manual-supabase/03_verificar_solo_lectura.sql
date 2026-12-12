-- Esperado: bucket PRIVADO, 20971520 bytes, 8 MIME; dos políticas CAPO SELECT/INSERT.
select step,project_ref,applied_at from capo_private.install_steps order by step;
select id,public,file_size_limit,allowed_mime_types from storage.buckets where id='capo-evidence';
select policyname,roles,cmd,qual,with_check from pg_policies where schemaname='storage' and tablename='objects' and policyname in ('capo_evidence_read','capo_evidence_insert') order by policyname;
