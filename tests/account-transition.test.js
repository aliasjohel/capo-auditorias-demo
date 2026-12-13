import test from 'node:test';
import assert from 'node:assert/strict';
import {settleAccount} from '../src/multiuser/account.js';
import {AccountStore} from '../src/multiuser/local.js';
import {IDBFactory} from 'fake-indexeddb';
import {PROJECT_REF} from '../src/multiuser/model.js';
import {accountFetch} from '../src/multiuser/auth.js';
import {SupabaseRemote} from '../src/multiuser/sync.js';
test('auditorías archivadas no intentan descargar evidencias protegidas ni bloquean la sincronización',async()=>{
 const remote=new SupabaseRemote({storage:{from:()=>({download:()=>{throw Error('No descargar un archivo archivado');}})}});
 const record={kind:'audit',id:crypto.randomUUID(),deleted:true,revision:4,payload:{photo:{remoteFile:{path:'archived/original'}}}};
 const result=await remote.hydrate(record);assert.deepEqual(result,record);assert.notEqual(result,record);
});
test('peticiones de datos quedan ligadas a su usuario aunque otra ventana cambie el token',async()=>{
 const url='https://pvbrrjaceohzievqhqjp.supabase.co',calls=[];
 const guarded=accountFetch(url,()=> 'first',async(...args)=>{calls.push(args);return new Response('{}');});
 const jwt=id=>'header.'+btoa(JSON.stringify({sub:id}))+'.signature';
 await guarded(url+'/rest/v1/capo_records',{headers:{Authorization:'Bearer '+jwt('first')}});
 await assert.rejects(guarded(url+'/rest/v1/rpc/capo_commit',{method:'POST',headers:{Authorization:'Bearer '+jwt('second')}}),/cuenta cambió/);
 assert.equal(calls.length,1);
});
test('cierre espera guardado y sincronización, detiene peticiones y comprueba cola final',async()=>{
 const calls=[];
 const engine={run:async()=>calls.push('sync'),stop:async()=>calls.push('stop')};
 await settleAccount({flush:async()=>calls.push('flush'),engine,store:{transitionStatus:async()=>{calls.push('check');return {pending:0,conflicts:0};}},online:()=>true});
 assert.deepEqual(calls,['flush','sync','stop','check']);
 for(const state of [{pending:1,conflicts:0},{pending:0,conflicts:1}])await assert.rejects(settleAccount({engine,store:{transitionStatus:async()=>state},online:()=>false}),/pendiente/);
});
test('cierre de cuenta bloqueada inspecciona solo contadores y conserva su base aislada',async()=>{
 globalThis.indexedDB=new IDBFactory();
 const store=new AccountStore(PROJECT_REF,'first',{role:'admin',active:true});
 let data=await store.read();data.branches=[{id:crypto.randomUUID(),name:'Privada'}];await store.write(data,data.token);store.lock();
 assert.deepEqual(await store.transitionStatus(),{pending:1,conflicts:0});
 await assert.rejects(store.read(),/cerrada/);
 const next=new AccountStore(PROJECT_REF,'second',{role:'direction',active:true});assert.equal((await next.read()).branches.length,0);
 assert.deepEqual(await store.transitionStatus(),{pending:1,conflicts:0});next.lock();
});
