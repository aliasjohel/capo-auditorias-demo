-- Solo CAPO. Completar URL y UUID de una cuenta de prueba que ya inició sesión.
-- Ejecutar para admin, auditor, direction y cuenta SIN membresía (Auth existente).
-- No solicita ni imprime JWT, contraseñas, correos o auditorías.
-- Emula contexto SQL de una sesión existente; NO verifica la firma JWT ni HTTP.
begin read only;
set local statement_timeout='30s';
do $test$
declare
 dashboard_url text := 'PEGAR_URL_ACTUAL_DEL_SQL_EDITOR';
 user_text text := 'PEGAR_UUID_AUTH_CUENTA_DE_PRUEBA';
 u uuid; s uuid; member_role text; enabled boolean;
 expected_records bigint; expected_members bigint; expected_access bigint;
 actual_records bigint; actual_members bigint; actual_access bigint;
begin
 if dashboard_url !~ '^https://supabase\.com/dashboard/project/pvbrrjaceohzievqhqjp/sql(/[^?#]*)?$' then raise exception 'Confirmar URL de CAPO antes de ejecutar'; end if;
 if user_text !~ '^[0-9a-fA-F-]{36}$' then raise exception 'Completar UUID de cuenta de prueba'; end if;
 u:=user_text::uuid;
 if not exists(select 1 from auth.users where id=u and deleted_at is null and not coalesce(is_anonymous,false) and email_confirmed_at is not null and (banned_until is null or banned_until<now())) then raise exception 'Se necesita una cuenta normal confirmada y no bloqueada'; end if;
 select id into s from auth.sessions where user_id=u limit 1;
 if s is null then raise exception 'Primero iniciar sesión real con esta cuenta'; end if;
 select role,active into member_role,enabled from public.capo_members where user_id=u;
 enabled:=coalesce(enabled,false);
 select count(*) into expected_records from public.capo_records r where enabled and (
  member_role='admin' or
  (r.kind='audit' and exists(select 1 from public.capo_branch_access a where a.user_id=u and a.branch_id=r.branch_id)) or
  (r.kind='branch' and exists(select 1 from public.capo_branch_access a where a.user_id=u and a.branch_id=r.id)) or
  (r.kind='control' and (coalesce(jsonb_array_length(r.payload->'branchIds'),0)=0 or exists(select 1 from public.capo_branch_access a where a.user_id=u and r.payload->'branchIds' ? a.branch_id::text))) or
  r.kind in ('sector','config'));
 select count(*) into expected_members from public.capo_members where enabled and (member_role='admin' or user_id=u);
 select count(*) into expected_access from public.capo_branch_access where enabled and (member_role='admin' or user_id=u);
 perform set_config('request.jwt.claim.sub',u::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated','session_id',s,'is_anonymous',false)::text,true);
 set local role authenticated;
 select count(*) into actual_records from public.capo_records;
 select count(*) into actual_members from public.capo_members;
 select count(*) into actual_access from public.capo_branch_access;
 if actual_records<>expected_records or actual_members<>expected_members or actual_access<>expected_access then raise exception 'Fallo de aislamiento RLS: resultados inesperados'; end if;
 if has_table_privilege(current_user,'public.capo_members','UPDATE') or has_table_privilege(current_user,'public.capo_records','INSERT') or has_table_privilege(current_user,'public.capo_operations','SELECT') then raise exception 'Permiso directo excesivo'; end if;
 reset role;
 raise notice 'RLS verificado para perfil %, activo %, registros visibles %, membresías %, accesos %',coalesce(member_role,'sin membresía'),enabled,actual_records,actual_members,actual_access;
end;$test$;
rollback;
