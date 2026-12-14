-- Separate verified test provenance from immutable historical business payloads.
create table capo_private.test_data_archive(
 kind text not null check(kind in ('branch','sector','control','audit')),
 id uuid not null,
 reason text not null,
 verified_at timestamptz not null default now(),
 primary key(kind,id),
 foreign key(kind,id) references public.capo_records(kind,id)
);
alter table capo_private.test_data_archive enable row level security;
revoke all on capo_private.test_data_archive from public,anon,authenticated;
create function capo_private.hidden_test_records() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not capo_private.active_member() then raise exception 'Cuenta no autorizada' using errcode='42501'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('kind',t.kind,'id',t.id)) from capo_private.test_data_archive t join public.capo_records r on r.kind=t.kind and r.id=t.id where capo_private.can_read(r.kind,r.id,r.branch_id,r.payload)),'[]'::jsonb);
end;$$;
create function public.capo_hidden_test_records() returns jsonb language sql security invoker set search_path='' as $$select capo_private.hidden_test_records();$$;
revoke all on function capo_private.hidden_test_records(),public.capo_hidden_test_records() from public,anon,authenticated;
grant execute on function capo_private.hidden_test_records(),public.capo_hidden_test_records() to authenticated;
notify pgrst,'reload schema';
