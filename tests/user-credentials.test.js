import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
const admin='10000000-0000-4000-8000-000000000001',auditor='10000000-0000-4000-8000-000000000002';
test('credenciales temporales: RLS bloquea antes del cambio, caducidad, huella y revocación de sesiones',async()=>{
 const db=new PGlite();
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema storage;
  create table auth.users(id uuid primary key,deleted_at timestamptz,is_anonymous boolean default false,email_confirmed_at timestamptz default now(),banned_until timestamptz);
  create table auth.sessions(id uuid primary key,user_id uuid);
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
  create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('session_id',current_setting('request.jwt.claim.sub',true))$$;
  grant usage on schema auth to authenticated;grant execute on all functions in schema auth to authenticated;
  create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
  create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text,metadata jsonb);alter table storage.objects enable row level security;grant usage on schema storage to authenticated;grant select,insert,update,delete on storage.objects to authenticated;
  insert into storage.buckets values('capo-evidence','capo-evidence',false,20971520,array['image/jpeg','image/png','image/webp','video/mp4','video/webm','video/quicktime','video/3gpp','video/ogg']);create publication supabase_realtime;`);
  await db.exec(await readFile('supabase/migrations/20261212160552_capo_multiuser.sql','utf8'));
  await db.exec(await readFile('supabase/migrations/20261213171542_capo_user_management.sql','utf8'));
  await db.exec(await readFile('supabase/migrations/20261213172924_capo_password_completion_sessions.sql','utf8'));
  await db.exec(await readFile('supabase/migrations/20261213173130_capo_completed_credential_privacy.sql','utf8'));
  await db.exec(await readFile('supabase/migrations/20261214000726_capo_member_activation.sql','utf8'));
  for(const [id,role] of [[admin,'admin'],[auditor,'auditor']]){
   await db.query('insert into auth.users(id) values($1)',[id]);await db.query('insert into auth.sessions values($1,$1)',[id]);await db.query('insert into public.capo_members values($1,$2,$3,true,now())',[id,'Sintético',role]);
  }
  await db.exec(`set role service_role`);
  const issued=await db.query(`select public.capo_credential_control($1,'issue',$2,null,$3,$3) as state`,[auditor,'a'.repeat(64),admin]);assert.equal(issued.rows[0].state.required,true);
  await db.exec('reset role');assert.equal((await db.query('select * from auth.sessions where user_id=$1',[auditor])).rows.length,0);
  await db.query('insert into auth.sessions values($1,$1)',[auditor]);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[auditor]);await db.exec('set role authenticated');
  assert.equal((await db.query('select * from public.capo_members')).rows.length,0);
  assert.equal((await db.query('select public.capo_access_state() as state')).rows[0].state.required,true);
  assert.equal((await db.query("select has_function_privilege('authenticated','public.capo_credential_control(uuid,text,text,bigint,uuid,uuid)','execute') as allowed")).rows[0].allowed,false);
  await assert.rejects(db.query(`select public.capo_credential_control($1,'complete',$2,1,$1,$1)`,[auditor,'b'.repeat(64)]));
  await db.exec('reset role;set role service_role');
  await assert.rejects(db.query(`select public.capo_credential_control($1,'complete',$2,1,$1,$1)`,[auditor,'a'.repeat(64)]));
  await assert.rejects(db.query(`select public.capo_credential_control($1,'complete',$2,2,$1,$1)`,[auditor,'b'.repeat(64)]));
  await db.exec('reset role');await db.query('delete from auth.sessions where user_id=$1',[auditor]);await db.exec('set role service_role');
  await db.query(`select public.capo_credential_control($1,'complete',$2,1,$1,$1)`,[auditor,'b'.repeat(64)]);
  await db.exec('reset role');assert.notEqual((await db.query('select fingerprint from capo_private.temporary_credentials where user_id=$1',[auditor])).rows[0].fingerprint,'b'.repeat(64));await db.query('insert into auth.sessions values($1,$1)',[auditor]);
  await db.exec('reset role;set role authenticated');assert.equal((await db.query('select * from public.capo_members')).rows.length,1);
  await db.exec('reset role');await db.query("update capo_private.temporary_credentials set required=true,expires_at=now()-interval '1 minute' where user_id=$1",[auditor]);
  await db.exec('set role authenticated');assert.equal((await db.query('select public.capo_access_state() as state')).rows[0].state.expired,true);
  await db.exec('reset role;set role service_role');await assert.rejects(db.query(`select public.capo_credential_control($1,'complete',$2,1,$1,$1)`,[auditor,'c'.repeat(64)]));
  await db.exec('reset role');
  await db.query("insert into public.capo_branch_access values($1,'20000000-0000-4000-8000-000000000001',true,true)",[auditor]);
  const before=(await db.query('select display_name,role from public.capo_members where user_id=$1',[auditor])).rows;
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[admin]);await db.exec('set role authenticated');
  await assert.rejects(db.query('select public.capo_set_member_active($1,false)',[admin]));
  await db.query('select public.capo_set_member_active($1,false)',[auditor]);
  await db.query('select public.capo_set_member_active($1,true)',[auditor]);await db.exec('reset role');
  assert.deepEqual((await db.query('select display_name,role from public.capo_members where user_id=$1',[auditor])).rows,before);
  assert.equal((await db.query('select * from public.capo_branch_access where user_id=$1',[auditor])).rows.length,1);
  assert.equal((await db.query('select * from auth.sessions where user_id=$1',[auditor])).rows.length,0);
  await db.query('insert into auth.sessions values($1,$1)',[auditor]);await db.query("select set_config('request.jwt.claim.sub',$1,false)",[auditor]);await db.exec('set role authenticated');
  await assert.rejects(db.query('select public.capo_set_member_active($1,true)',[admin]));
 }finally{await db.close();}
});
