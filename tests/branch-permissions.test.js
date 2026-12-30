import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {effectiveBranches,canEditOwnedAudit} from '../src/multiuser/permissions.js';
import {canWrite} from '../src/multiuser/model.js';

test('alcance efectivo separa consulta, auditoría, informes y propiedad; incluye nuevas activas',()=>{
 const profile={active:true,role:'auditor',all_branches:true,all_can_audit:false,all_can_report:true};
 const branches=[{id:'a',payload:{active:true}},{id:'b',payload:{active:false}},{id:'c',payload:{active:true,deletedAt:'2026-12-30'}},{id:'test',payload:{active:true},test_data:true}];
 profile.branches=effectiveBranches(profile,[],branches);
 assert.deepEqual(profile.branches,[{branch_id:'a',can_audit:false,can_report:true}]);
 const record={kind:'audit',branch_id:'a'};
 assert.equal(canEditOwnedAudit(profile,'user',record,'user'),false);
 assert.equal(canWrite(profile,record),false);
 profile.all_can_audit=true;branches.push({id:'new',payload:{active:true}});
 profile.branches=effectiveBranches(profile,[],branches);
 assert.equal(canEditOwnedAudit(profile,'user',record,'user'),true);
 assert.equal(canEditOwnedAudit(profile,'user',record,'other'),false);
 assert.equal(canWrite(profile,{...record,branch_id:'new'}),true);
 profile.role='direction';profile.branches=effectiveBranches(profile,[],branches);
 assert.equal(canWrite(profile,record),false);
 const assigned=[{branch_id:'b',can_audit:true}];assert.equal(effectiveBranches({...profile,all_branches:false},assigned,branches),assigned);
});

test('Postgres RLS: acceso global optativo, nuevas sucursales, Storage, roles, revocación y asignaciones intactas',async()=>{
 const db=new PGlite(),admin=crypto.randomUUID(),auditor=crypto.randomUUID(),direction=crypto.randomUUID(),other=crypto.randomUUID();
 const a=crypto.randomUUID(),b=crypto.randomUUID(),future=crypto.randomUUID(),inactive=crypto.randomUUID(),audit=crypto.randomUUID();
 const as=async(id)=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec('set role authenticated');};
 const commit=async(kind,id,payload,revision=0,branch=null)=> (await db.query('select public.capo_commit($1,$2,$3,$4,$5,$6,false) result',[crypto.randomUUID(),kind,id,branch,JSON.stringify(payload),revision])).rows[0].result;
 const assigned=[{branch_id:a,can_audit:true,can_report:true}];
 const scope=async(target,role,all,audit=false,report=false)=>db.query('select public.capo_set_member_access($1,$2,$3,true,$4,$5,$6,$7)',[target,'Nombre conservado',role,JSON.stringify(target===auditor?assigned:[]),all,audit,report]);
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema storage;
   create table auth.users(id uuid primary key,deleted_at timestamptz,is_anonymous boolean default false,email_confirmed_at timestamptz default now(),banned_until timestamptz);
   create table auth.sessions(id uuid primary key,user_id uuid);
   create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
   create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('session_id',current_setting('request.jwt.claim.sub',true))$$;
   grant usage on schema auth to authenticated;grant execute on all functions in schema auth to authenticated;
   create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
   create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text,metadata jsonb);alter table storage.objects enable row level security;grant usage on schema storage to authenticated;grant select,insert on storage.objects to authenticated;
   insert into storage.buckets values('capo-evidence','capo-evidence',false,20971520,array['image/jpeg','image/png','image/webp','video/mp4','video/webm','video/quicktime','video/3gpp','video/ogg']);create publication supabase_realtime;`);
  for(const name of ['20261212160552_capo_multiuser','20261213171542_capo_user_management','20261214010752_capo_user_retirement','20261214014518_capo_catalog_retirement','20261214022629_capo_test_archive_visibility'])await db.exec(await readFile('supabase/migrations/'+name+'.sql','utf8'));
  for(const [id,role] of [[admin,'admin'],[auditor,'auditor'],[direction,'direction'],[other,'auditor']]){
   await db.query('insert into auth.users(id) values($1)',[id]);await db.query('insert into auth.sessions values($1,$1)',[id]);
   await db.query('insert into public.capo_members(user_id,display_name,role) values($1,$2,$2)',[id,role]);
  }
  await db.query('insert into public.capo_branch_access values($1,$2,true,true)',[auditor,a]);
  await db.exec(await readFile('supabase/migrations/20261230002917_capo_branch_scope.sql','utf8'));
  assert.equal((await db.query('select count(*) n from public.capo_members where all_branches')).rows[0].n,0);
  await as(admin);for(const [id,active] of [[a,true],[b,true],[inactive,false]])await commit('branch',id,{id,name:'Local',active});
  await as(auditor);assert.deepEqual((await db.query("select id from public.capo_records where kind='branch'")).rows.map(r=>r.id),[a]);
  await assert.rejects(scope(auditor,'auditor',true,true,true),/propios|autorizada/);
  await as(admin);await scope(auditor,'auditor',true,false,false);
  await as(auditor);assert.equal((await db.query("select count(*) n from public.capo_records where kind='branch'")).rows[0].n,2);
  const p={id:audit,branchId:b,status:'draft',items:[]};await assert.rejects(commit('audit',audit,p,0,b),/permiso/);
  await as(admin);await commit('branch',future,{id:future,name:'Nueva',active:true});await scope(auditor,'auditor',true,true,true);
  await as(auditor);assert.equal((await db.query("select count(*) n from public.capo_records where kind='branch'")).rows[0].n,3);
  await commit('audit',audit,p,0,b);
  const path=audit+'/'+'a'.repeat(64);await db.query("insert into storage.objects(bucket_id,name,metadata) values('capo-evidence',$1,'{\"size\":3}')",[path]);
  const signed={...p,managerSignature:{name:'Responsable',signedAt:'2026-12-30T00:00:00Z',remoteFile:{path,sha256:'a'.repeat(64),type:'image/png',size:3}}};
  await commit('audit',audit,signed,1,b);assert.equal((await db.query('select public.capo_check_report($1) ok',[[audit]])).rows[0].ok,true);
  await as(admin);await scope(direction,'direction',true,true,true);
  await as(direction);assert.equal((await db.query("select count(*) n from public.capo_records where kind='audit'")).rows[0].n,1);await assert.rejects(commit('audit',audit,signed,2,b),/permiso/);
  await assert.rejects(db.query("insert into storage.objects(bucket_id,name) values('capo-evidence',$1)",[audit+'/'+'b'.repeat(64)]));
  await as(admin);await scope(other,'auditor',true,true,true);
  await as(other);await assert.rejects(commit('audit',audit,signed,2,b),/permiso/);
  await as(admin);await scope(auditor,'auditor',false);
  await as(auditor);assert.equal((await db.query("select count(*) n from public.capo_records where kind='audit'")).rows[0].n,0);
  await assert.rejects(commit('audit',audit,signed,2,b),/permiso/);await assert.rejects(db.query('select public.capo_check_report($1)',[[audit]]));
  await db.exec('reset role');assert.deepEqual((await db.query('select branch_id,can_audit,can_report from public.capo_branch_access where user_id=$1',[auditor])).rows,assigned);
  assert.deepEqual((await db.query("select payload from public.capo_records where id=$1",[audit])).rows[0].payload,signed);
  assert.equal((await db.query("select has_function_privilege('anon','public.capo_set_member_access(uuid,text,text,boolean,jsonb,boolean,boolean,boolean)','execute') ok")).rows[0].ok,false);
 }finally{await db.close();}
});
