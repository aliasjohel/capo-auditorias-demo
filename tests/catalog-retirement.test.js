import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {PGlite} from '@electric-sql/pglite';
import {catalogAvailable,filterCatalog,retireCatalog,catalogDrafts} from '../src/catalog.js';import {createAudit,validateBackup} from '../src/domain.js';import {catalogRetirement} from '../src/multiuser/catalog.js';
test('catálogo: búsqueda, estados, baja histórica, borradores y nuevos controles',()=>{
 const data={schema:1,checklistVersion:1,branches:[{id:crypto.randomUUID(),name:'Sucursal Córdoba',code:'C01',active:true}],sectors:[{id:crypto.randomUUID(),name:'Salón',active:true,order:0}],controls:[],audits:[]};
 data.controls=[{id:crypto.randomUUID(),sectorId:data.sectors[0].id,name:'Punto aprobado',active:true,order:0,branchIds:[]}];const a=createAudit(data,{branchId:data.branches[0].id,date:'2026-12-13',startTime:'10:00',auditor:'Original'});data.audits.push(a);const saved=JSON.stringify(a);
 assert.equal(filterCatalog(data.branches,'cordoba c01').length,1);assert.equal(catalogDrafts(data,'controls',data.controls[0].id).length,1);
 for(const collection of ['controls','sectors','branches']){retireCatalog(data,collection,data[collection][0].id);assert.equal(filterCatalog(data[collection]).length,0);assert.equal(filterCatalog(data[collection],'','deleted').length,1);assert.equal(filterCatalog(data[collection],'','inactive').length,0);assert.equal(catalogAvailable(data[collection][0]),false);}
 assert.equal(JSON.stringify(a),saved);assert.throws(()=>createAudit(data,{branchId:data.branches[0].id}),/eliminada/);assert.ok(validateBackup({format:'capo-backup',version:1,data}));
});
test('baja compartida exige conexión, administración y cola resuelta antes del RPC',async()=>{
 let calls=0,runs=0;const dependencies={online:true,client:{rpc:async()=>{calls++;return {data:{record:{}}};}},store:{profile:{role:'admin',active:true},transitionStatus:async()=>({pending:0,conflicts:0})},engine:{run:async()=>runs++}};
 await assert.rejects(catalogRetirement({...dependencies,online:false},{}),/Conectate/);assert.equal(calls,0);
 await assert.rejects(catalogRetirement({...dependencies,store:{...dependencies.store,profile:{role:'auditor',active:true}}},{}),/administración/);
 await assert.rejects(catalogRetirement({...dependencies,store:{...dependencies.store,transitionStatus:async()=>({pending:1})}},{}),/pendientes/);assert.equal(calls,0);
 await catalogRetirement(dependencies,{});assert.equal(calls,1);assert.ok(runs>=2);
});
test('Postgres: baja confirmada con borradores, CAS, RLS, inmutabilidad, continuación histórica y roles',async()=>{
 const db=new PGlite(),admin='10000000-0000-4000-8000-000000000001',auditor='10000000-0000-4000-8000-000000000002',direction='10000000-0000-4000-8000-000000000003';
 const branch=crypto.randomUUID(),sector=crypto.randomUUID(),control=crypto.randomUUID(),audit=crypto.randomUUID();
 async function role(id){await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec('set role authenticated');}
 async function commit(kind,id,payload,revision=0,deleted=false){return (await db.query('select public.capo_commit($1,$2,$3,$4,$5,$6,$7) result',[crypto.randomUUID(),kind,id,kind==='audit'?branch:null,JSON.stringify(payload),revision,deleted])).rows[0].result;}
 async function retire(kind,id,revision=null,count=null){return (await db.query('select public.capo_retire_catalog($1,$2,$3,$4) result',[kind,id,revision,count])).rows[0].result;}
 try{
  await db.exec(`create role anon;create role authenticated;create schema auth;create schema storage;create table auth.users(id uuid primary key,deleted_at timestamptz,is_anonymous boolean default false,email_confirmed_at timestamptz default now(),banned_until timestamptz);create table auth.sessions(id uuid primary key,user_id uuid);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('session_id',current_setting('request.jwt.claim.sub',true))$$;grant usage on schema auth to authenticated;grant execute on all functions in schema auth to authenticated;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text,metadata jsonb);alter table storage.objects enable row level security;grant usage on schema storage to authenticated;grant select,insert on storage.objects to authenticated;insert into storage.buckets values('capo-evidence','capo-evidence',false,20971520,array['image/jpeg','image/png','image/webp','video/mp4','video/webm','video/quicktime','video/3gpp','video/ogg']);create publication supabase_realtime;`);
  await db.exec(await readFile('supabase/migrations/20261212160552_capo_multiuser.sql','utf8'));await db.exec(await readFile('supabase/migrations/20261214014518_capo_catalog_retirement.sql','utf8'));await db.exec(await readFile('supabase/migrations/20261214022629_capo_test_archive_visibility.sql','utf8'));
  for(const [id,r] of [[admin,'admin'],[auditor,'auditor'],[direction,'direction']]){await db.query('insert into auth.users(id) values($1)',[id]);await db.query('insert into auth.sessions values($1,$1)',[id]);await db.query('insert into public.capo_members(user_id,display_name,role) values($1,$2,$2)',[id,r]);}
  await db.query('insert into public.capo_branch_access values($1,$2,true,true)',[auditor,branch]);await role(admin);
  const b={id:branch,name:'Sucursal',active:true},s={id:sector,name:'Sector',order:0,active:true},c={id:control,name:'Control',sectorId:sector,branchIds:[],order:0,active:true};
  await commit('branch',branch,b);await commit('sector',sector,s);await commit('control',control,c);
  await db.exec('reset role');await db.query("insert into capo_private.test_data_archive(kind,id,reason) values('branch',$1,'local proof')",[branch]);await role(auditor);assert.equal((await db.query('select public.capo_hidden_test_records() result')).rows[0].result.length,1);await assert.rejects(db.query("insert into capo_private.test_data_archive(kind,id,reason) values('sector',$1,'untrusted')",[sector]));await role(direction);assert.equal((await db.query('select public.capo_hidden_test_records() result')).rows[0].result.length,0);await role(admin);
  const reserved=crypto.randomUUID();await assert.rejects(commit('sector',reserved,{id:reserved,name:'ACEPTACIÓN · Sector ficticio',active:true}),/catálogos ficticios/);
  const p={id:audit,branchId:branch,status:'draft',auditor:'Nombre histórico',items:[{id:control,sectorId:sector,name:'Control histórico'}],sectorSignatures:[{name:'Firma original'}]};await role(auditor);await commit('audit',audit,p);
  await assert.rejects(commit('audit',audit,p,1,true),/Administrador/);
  for(const id of [auditor,direction]){await role(id);await assert.rejects(retire('control',control),/administración/);await assert.rejects(commit('control',control,{...c,active:false},1));}
  await role(admin);
  for(const [kind,id,payload] of [['control',control,c],['sector',sector,s],['branch',branch,b]]){
   const preview=await retire(kind,id);assert.equal(preview.draft_count,1);assert.equal((await retire(kind,id,1,0)).requires_confirmation,true);assert.equal((await retire(kind,id,0,1)).conflict,true);
   await assert.rejects(commit(kind,id,{...payload,active:false,deletedAt:new Date().toISOString()},1),/Confirmá/);
   const result=await retire(kind,id,1,1);assert.equal(result.record.deleted,false);assert.ok(result.record.payload.deletedAt);assert.equal(result.record.payload.active,false);assert.equal(result.record.payload.name,payload.name);
   await assert.rejects(commit(kind,id,payload,2),/eliminado/);assert.equal((await retire(kind,id)).already_deleted,true);
   if(kind!=='branch'){const fresh=crypto.randomUUID();const items=kind==='sector'?[{id:crypto.randomUUID(),sectorId:sector}]:p.items;await assert.rejects(commit('audit',fresh,{...p,id:fresh,items}),/checklist/);}
  }
  await role(auditor);await commit('audit',audit,{...p,general:'Borrador continúa'},1);await assert.rejects(commit('audit',crypto.randomUUID(),{...p,id:crypto.randomUUID()}));
  const fresh=crypto.randomUUID();await assert.rejects(commit('audit',fresh,{...p,id:fresh}),/sucursal/);
  await role(admin);await commit('audit',audit,{...p,general:'Borrador continúa'},2,true);
  await db.exec('reset role');assert.equal((await db.query('select payload from public.capo_records where id=$1',[audit])).rows[0].payload.sectorSignatures[0].name,'Firma original');assert.equal((await db.query('select * from public.capo_branch_access where user_id=$1',[auditor])).rows.length,1);assert.equal((await db.query("select has_function_privilege('anon','public.capo_retire_catalog(text,uuid,bigint,integer)','execute') allowed")).rows[0].allowed,false);
 }finally{await db.close();}
});
