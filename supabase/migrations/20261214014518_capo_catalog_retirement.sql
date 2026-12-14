-- Serialize catalogue changes and audit creation with lifecycle validation.
create or replace function capo_private.commit_record(op uuid,k text,i uuid,b uuid,p jsonb,expected bigint,tombstone boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare current public.capo_records; receipt public.capo_operations; result jsonb; who uuid=(select auth.uid()); admin boolean; f jsonb; v jsonb; limits jsonb; fingerprint text;
begin
 if not capo_private.active_member() then raise exception 'Cuenta no autorizada' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended('capo-catalog-lifecycle',0));
 admin=capo_private.is_admin();
 if op is null or k is null or i is null or p is null or expected is null or tombstone is null then raise exception 'Solicitud incompleta' using errcode='22023'; end if;
 fingerprint=encode(sha256(convert_to(jsonb_build_object('kind',k,'id',i,'branch',b,'payload',p,'expected',expected,'deleted',tombstone)::text,'UTF8')),'hex');
 -- Serialize retries of the same operation and competing insert/update requests.
 perform pg_advisory_xact_lock(hashtextextended(op::text,0));
 select * into receipt from public.capo_operations where operation_id=op;
 if found then
  if receipt.actor<>who or receipt.kind<>k or receipt.record_id<>i then raise exception 'Operación inválida' using errcode='42501'; end if;
  select * into current from public.capo_records where kind=k and id=i;
  if not found or not capo_private.can_read(k,i,current.branch_id,current.payload) then raise exception 'Acceso revocado' using errcode='42501'; end if;
  if not admin and (k<>'audit' or not capo_private.branch_allowed(current.branch_id,true) or current.created_by<>who) then raise exception 'Permiso de edición revocado' using errcode='42501'; end if;
  if receipt.request_hash<>fingerprint then raise exception 'La operación ya existe con otro contenido' using errcode='22023'; end if;
  return receipt.result;
 end if;
 if k not in ('branch','sector','control','audit','config') or expected<0 or jsonb_typeof(p)<>'object' then raise exception 'Registro inválido'; end if;
 if jsonb_path_exists(p, '$.**.data ? (@ like_regex "^data:")') then raise exception 'Los originales van a Storage privado'; end if;
 if k<>'config' and (p->>'id' is distinct from i::text) then raise exception 'Identificador inválido'; end if;
 if k='config' and i<>'00000000-0000-4000-8000-000000000001'::uuid then raise exception 'Configuración inválida'; end if;
 if k='config' and p->'videoLimits' is not null and ((p->'videoLimits'->>'megabytes')::numeric not between 1 and 20 or (p->'videoLimits'->>'seconds')::numeric not between 1 and 300) then raise exception 'Límites de video inválidos'; end if;
 perform pg_advisory_xact_lock(hashtextextended(k||i::text,0));
 select * into current from public.capo_records where kind=k and id=i for update;
 if not admin then
  if k<>'audit' or not capo_private.branch_allowed(b,true) or (current.id is not null and current.created_by<>who) then
   raise exception 'Sin permiso de edición' using errcode='42501';
  end if;
  if tombstone and (current.payload->>'status' is distinct from 'draft') then raise exception 'No se elimina una auditoría finalizada' using errcode='42501'; end if;
 end if;
 if current.id is not null and current.branch_id is distinct from b then raise exception 'No se cambia la sucursal del control' using errcode='42501'; end if;
 if k='audit' then
  if p->>'branchId' is distinct from b::text or p->>'status' not in ('draft','completed') or not exists(
   select 1 from public.capo_records where kind='branch' and id=b and not deleted
  ) then raise exception 'Sucursal o control inválido'; end if;
  select payload->'videoLimits' into limits from public.capo_records where kind='config' and id='00000000-0000-4000-8000-000000000001';
  for v in select * from jsonb_path_query(p,'$.items[*].videos[*]') loop
   if exists(select 1 from jsonb_path_query(current.payload,'$.items[*].videos[*]') old where old->'remoteFile'->>'path'=v->'remoteFile'->>'path') then continue; end if;
   if jsonb_typeof(v->'duration') is distinct from 'number' or (v->>'duration')::numeric<=0 or (v->>'duration')::numeric>coalesce((limits->>'seconds')::numeric,30) or v->'remoteFile' is null then raise exception 'Duración de video inválida'; end if;
   if (v->'remoteFile'->>'size')::bigint>coalesce((limits->>'megabytes')::numeric,20)*1048576 then raise exception 'Tamaño de video inválido'; end if;
  end loop;
  for f in select * from jsonb_path_query(p,'$.**.remoteFile') loop
   if f->>'path' !~ ('^'||i::text||'/[0-9a-f]{64}$') or (f->>'size')::bigint<=0 or (f->>'size')::bigint>20971520 or not exists(
    select 1 from storage.objects o where o.bucket_id='capo-evidence' and o.name=f->>'path' and (o.metadata->>'size')::bigint=(f->>'size')::bigint
   ) then raise exception 'Evidencia no confirmada en Storage privado'; end if;
  end loop;
 end if;
 if coalesce(current.revision,0)<>expected then
  if current.id is not null and not capo_private.can_read(k,i,current.branch_id,current.payload) then raise exception 'Sin acceso' using errcode='42501'; end if;
  return jsonb_build_object('conflict',true,'record',case when current.id is null then null else to_jsonb(current) end);
 end if;
 insert into public.capo_records(kind,id,branch_id,payload,revision,deleted,created_by,updated_by)
 values(k,i,b,p,expected+1,tombstone,who,who)
 on conflict(kind,id) do update set payload=excluded.payload,revision=excluded.revision,deleted=excluded.deleted,updated_by=who,updated_at=now()
 returning * into current;
 result=jsonb_build_object('conflict',false,'record',to_jsonb(current));
 insert into public.capo_operations(operation_id,actor,kind,record_id,revision,request_hash,result,created_at) values(op,who,k,i,current.revision,fingerprint,result,now());
 insert into public.capo_activity(actor,action,record_id,detail) values(who,case when tombstone then 'archive' else 'save' end,i,jsonb_build_object('kind',k,'revision',current.revision,'operation',op));
 return result;
end;$$;

create function capo_private.catalog_drafts(k text,i uuid) returns integer
language sql stable security definer set search_path='' as $$
 select count(*)::integer from public.capo_records r where r.kind='audit' and not r.deleted and r.payload->>'status'='draft' and
 case k when 'branch' then r.branch_id=i when 'sector' then exists(select 1 from jsonb_array_elements(r.payload->'items') j where j->>'sectorId'=i::text)
 when 'control' then exists(select 1 from jsonb_array_elements(r.payload->'items') j where j->>'id'=i::text) else false end;
$$;

create function capo_private.guard_catalog_lifecycle() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.kind in ('branch','sector','control') then
  if tg_op='INSERT' and not exists(select 1 from public.capo_records where kind=new.kind and id=new.id) and (upper(new.payload->>'name') ~ '^ACEPTACI[ÓO]N · ' or upper(coalesce(new.payload->>'code','')) ~ '^TEST-') then
   raise exception 'No se permiten catálogos ficticios de aceptación en el entorno compartido. Usá pruebas aisladas' using errcode='42501';
  end if;
  if tg_op='UPDATE' and old.payload->>'deletedAt' is not null then
   if new.payload is distinct from old.payload or new.deleted is distinct from old.deleted then
    raise exception 'El elemento fue eliminado. Se conserva su referencia histórica y no se puede modificar ni reactivar' using errcode='42501';
   end if;
  elsif new.deleted or new.payload->>'deletedAt' is not null then
   if current_setting('capo.catalog_retirement',true) is distinct from new.kind||':'||new.id::text or not capo_private.is_admin() then
    raise exception 'Confirmá la eliminación desde Configuración después de verificar las auditorías en curso' using errcode='42501';
   end if;
   if new.deleted or new.payload->>'active' is distinct from 'false' then raise exception 'La eliminación del catálogo debe conservar su referencia histórica'; end if;
  end if;
 elsif new.kind='audit' and new.deleted and not capo_private.is_admin() then
  raise exception 'Solo un Administrador puede eliminar auditorías' using errcode='42501';
 elsif new.kind='audit' and tg_op='INSERT' and not new.deleted and not exists(select 1 from public.capo_records where kind='audit' and id=new.id) then
  if not exists(select 1 from public.capo_records r where r.kind='branch' and r.id=new.branch_id and not r.deleted and r.payload->>'active'='true' and r.payload->>'deletedAt' is null) then
   raise exception 'La sucursal fue desactivada o eliminada. Conservá el borrador local y revisá la configuración antes de iniciar otro control' using errcode='42501';
  end if;
  if exists(select 1 from jsonb_array_elements(new.payload->'items') j join public.capo_records c on c.kind='control' and c.id::text=j->>'id'
    where c.deleted or c.payload->>'deletedAt' is not null or c.payload->>'active' is distinct from 'true') or
    exists(select 1 from jsonb_array_elements(new.payload->'items') j join public.capo_records s on s.kind='sector' and s.id::text=j->>'sectorId'
    where s.deleted or s.payload->>'deletedAt' is not null or s.payload->>'active' is distinct from 'true') then
   raise exception 'El checklist cambió: contiene sectores o controles desactivados o eliminados. Conservá el borrador local y actualizá antes de iniciar otro control' using errcode='42501';
  end if;
 end if;
 return new;
end;$$;
create trigger capo_catalog_lifecycle before insert or update on public.capo_records for each row execute function capo_private.guard_catalog_lifecycle();

create function capo_private.retire_catalog(k text,i uuid,expected bigint,acknowledged integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare item public.capo_records; drafts integer; preview jsonb; result jsonb;
begin
 if not capo_private.is_admin() then raise exception 'Esta operación requiere administración vigente' using errcode='42501'; end if;
 if k not in ('branch','sector','control') or i is null then raise exception 'Elemento de configuración inválido'; end if;
 perform pg_advisory_xact_lock(hashtextextended('capo-catalog-lifecycle',0));
 select * into item from public.capo_records where kind=k and id=i and not deleted for update;
 if not found then raise exception 'Elemento no disponible. Actualizá la lista'; end if;
 drafts=capo_private.catalog_drafts(k,i);
 preview=jsonb_build_object('kind',k,'id',i,'name',item.payload->>'name','revision',item.revision,'draft_count',drafts);
 if item.payload->>'deletedAt' is not null then return preview||jsonb_build_object('already_deleted',true,'record',to_jsonb(item)); end if;
 if expected is null then return preview; end if;
 if expected<>item.revision then return preview||jsonb_build_object('conflict',true); end if;
 if acknowledged is distinct from drafts then return preview||jsonb_build_object('requires_confirmation',true); end if;
 perform set_config('capo.catalog_retirement',k||':'||i::text,true);
 result=capo_private.commit_record(gen_random_uuid(),k,i,null,item.payload||jsonb_build_object('active',false,'deletedAt',now(),'deletedBy',(select auth.uid())),expected,false);
 perform set_config('capo.catalog_retirement','',true);
 insert into public.capo_activity(actor,action,record_id,detail) values((select auth.uid()),'catalog_delete',i,jsonb_build_object('kind',k,'drafts_acknowledged',drafts,'historical_references_preserved',true));
 return result;
end;$$;
create function public.capo_retire_catalog(kind text,id uuid,expected_revision bigint default null,acknowledged_drafts integer default null) returns jsonb
language sql security invoker set search_path='' as $$select capo_private.retire_catalog(kind,id,expected_revision,acknowledged_drafts);$$;
revoke all on function capo_private.catalog_drafts(text,uuid),capo_private.guard_catalog_lifecycle(),capo_private.retire_catalog(text,uuid,bigint,integer),public.capo_retire_catalog(text,uuid,bigint,integer) from public,anon,authenticated;
grant execute on function capo_private.retire_catalog(text,uuid,bigint,integer),public.capo_retire_catalog(text,uuid,bigint,integer) to authenticated;
notify pgrst,'reload schema';
