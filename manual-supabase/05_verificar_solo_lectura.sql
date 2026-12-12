-- Esperado: exactamente un administrador activo y ningún permiso de sucursal necesario para él.
select user_id,display_name,role,active from public.capo_members where role='admin';
select count(*) as administradores_activos from public.capo_members where role='admin' and active;
select step,project_ref,applied_at from capo_private.install_steps where step='05';
