-- Only the CAPO membership status changes; grants and records stay untouched.
create function capo_private.set_member_active(target uuid, enabled boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended('capo-member-administration',0));
 perform 1 from public.capo_members where user_id=(select auth.uid()) and active and role='admin' for update;
 if not found or not capo_private.is_admin() or target=(select auth.uid()) or enabled is null then
   raise exception 'Administración no autorizada' using errcode='42501';
 end if;
 update public.capo_members set active=enabled,updated_at=now() where user_id=target;
 if not found then raise exception 'Cuenta no disponible'; end if;
 if not enabled then delete from auth.sessions where user_id=target; end if;
 insert into public.capo_activity(actor,action,record_id,detail)
 values((select auth.uid()),'member_active',target,jsonb_build_object('active',enabled));
end;$$;
create function public.capo_set_member_active(target uuid,enabled boolean)
returns void language sql security invoker set search_path='' as $$
 select capo_private.set_member_active(target,enabled);
$$;
revoke all on function capo_private.set_member_active(uuid,boolean),public.capo_set_member_active(uuid,boolean) from public,anon,authenticated;
grant execute on function capo_private.set_member_active(uuid,boolean),public.capo_set_member_active(uuid,boolean) to authenticated;
notify pgrst,'reload schema';
