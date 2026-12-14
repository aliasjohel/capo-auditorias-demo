alter table public.capo_members add column deleted_at timestamptz;
alter table public.capo_members add column deleted_by uuid references auth.users(id);
alter table public.capo_members add constraint capo_deleted_member_inactive check(deleted_at is null or not active);

create function capo_private.guard_member_retirement() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended('capo-member-administration',0));
 if old.deleted_at is not null then
   if new is distinct from old then raise exception 'La cuenta eliminada conserva su identidad histórica y no se puede modificar'; end if;
   return new;
 end if;
 if old.role='admin' and old.active and (not new.active or new.role<>'admin' or new.deleted_at is not null) and
   not exists(select 1 from public.capo_members m where m.user_id<>old.user_id and m.role='admin' and m.active and m.deleted_at is null)
 then raise exception 'Debe conservarse al menos un administrador activo' using errcode='42501'; end if;
 return new;
end;$$;
create trigger capo_member_retirement_guard before update on public.capo_members
for each row execute function capo_private.guard_member_retirement();
revoke all on function capo_private.guard_member_retirement() from public,anon,authenticated;

create function capo_private.delete_member(target uuid) returns void
language plpgsql security definer set search_path='' as $$
declare member public.capo_members;
begin
 perform pg_advisory_xact_lock(hashtextextended('capo-member-administration',0));
 perform 1 from public.capo_members where user_id=(select auth.uid()) and role='admin' and active and deleted_at is null for update;
 if not found or not capo_private.is_admin() or target=(select auth.uid()) then
   raise exception 'No se puede eliminar la propia cuenta ni operar sin administración vigente' using errcode='42501';
 end if;
 select * into member from public.capo_members where user_id=target for update;
 if not found then raise exception 'Cuenta no disponible'; end if;
 if member.deleted_at is null then
   update public.capo_members set active=false,deleted_at=now(),deleted_by=(select auth.uid()),updated_at=now() where user_id=target;
   insert into public.capo_activity(actor,action,record_id,detail) values((select auth.uid()),'member_delete',target,jsonb_build_object('historical_identity_preserved',true));
 end if;
 delete from auth.sessions where user_id=target;
end;$$;
create function public.capo_delete_member(target uuid) returns void
language sql security invoker set search_path='' as $$select capo_private.delete_member(target);$$;
revoke all on function capo_private.delete_member(uuid),public.capo_delete_member(uuid) from public,anon,authenticated;
grant execute on function capo_private.delete_member(uuid),public.capo_delete_member(uuid) to authenticated;
notify pgrst,'reload schema';
