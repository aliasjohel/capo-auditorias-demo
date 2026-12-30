import test from 'node:test';import assert from 'node:assert/strict';import {IDBFactory} from 'fake-indexeddb';import {readFile} from 'node:fs/promises';
import {AccountStore} from '../src/multiuser/local.js';import {SyncEngine} from '../src/multiuser/sync.js';import {cleanData,recordsOf,keyOf,PROJECT_REF} from '../src/multiuser/model.js';import {mediaWire,hydrateRecord} from '../src/multiuser/media.js';import {createAudit} from '../src/domain.js';import {setSectorSignature} from '../src/sector-signatures.js';import {recoverableAudits} from '../src/multiuser/rejected.js';import {reportHTML,selectReport} from '../src/reports.js';import {workbook} from '../src/export.js';import {pdfDefinition} from '../src/pdf.js';
const png='data:image/png;base64,'+(await readFile('public/icon-192.png')).toString('base64');
async function fixture(){
 globalThis.indexedDB=new IDBFactory();const user=crypto.randomUUID(),branch=crypto.randomUUID(),data=cleanData();
 data.branches=[{id:branch,name:'Local',active:true}];data.sectors=['Caja','Salón'].map((name,order)=>({id:crypto.randomUUID(),name,order,active:true}));data.controls=data.sectors.map(s=>({id:crypto.randomUUID(),name:'Control',sectorId:s.id,active:true,branchIds:[],order:0}));
 const a=createAudit(data,{branchId:branch,date:'2026-12-30',startTime:'10:00',auditor:'Auditor local',responsible:'Responsable local'});a.items.forEach(i=>i.status='ok');data.audits=[a];
 const profile={user_id:user,role:'auditor',active:true,branches:[{branch_id:branch,can_audit:true,can_report:true}]},store=new AccountStore(PROJECT_REF,user,profile),rows=new Map(recordsOf(data).map(r=>[keyOf(r),{...r,revision:1,created_by:user}])),files=new Map();
 let allowed=true,online=true;const remote={profile:async()=>structuredClone(profile),current:async r=>structuredClone(rows.get(keyOf(r))),hydrate:r=>hydrateRecord(r,p=>files.get(p)),pull:async()=>Promise.all([...rows.values()].map(r=>hydrateRecord(r,p=>files.get(p)))),upload:async(p,b)=>{if(!allowed)throw Object.assign(Error('RLS Storage'),{statusCode:'403'});files.set(p,b);},commit:async r=>{if(!allowed)throw Object.assign(Error('Sin permiso'),{code:'42501'});const current=rows.get(keyOf(r));if(current.revision!==r.expected_revision)return {conflict:true,record:current};const wire={...r,revision:current.revision+1,created_by:user};rows.set(keyOf(r),wire);return {record:wire};}};
 await store.reconcile([...rows.values()]);const engine=new SyncEngine(store,remote,{online:()=>online});
 const sign=async()=>{const d=await store.read(),a=d.audits[0];a.managerSignature={data:png,name:'Responsable local',signedAt:'2026-12-30T10:00:00Z'};for(const sector of d.sectors)setSectorSignature(a,sector.id,{data:png,name:'Auditor '+sector.name,signedAt:'2026-12-30T10:00:00Z'});await store.write(d,d.token);return structuredClone(a);};
 return {store,engine,rows,files,remote,profile,user,a,sign,setAllowed:v=>allowed=v,setOnline:v=>online=v};
}
test('firma offline + revocación de sucursal + rechazo Storage: mismos bytes se recuperan en otro dispositivo y exportaciones',async()=>{
 const f=await fixture();try{
  f.setOnline(false);const signed=await f.sign();await f.engine.run();assert.equal((await f.store.get()).pending.length,1);
  f.profile.branches[0].can_audit=false;f.setOnline(true);await f.engine.run();let v=await f.store.get();assert.equal(v.pending.length,1);assert.deepEqual(v.pending[0].payload.managerSignature,signed.managerSignature);
  f.profile.branches[0].can_audit=true;f.setAllowed(false);await f.engine.run();v=await f.store.get();assert.equal(v.pending.length,1);assert.equal(v.resolutions?.length||0,0);
  f.setAllowed(true);await f.engine.run();assert.equal((await f.store.get()).pending.length,0);
  const other=new AccountStore(PROJECT_REF,crypto.randomUUID(),{role:'admin',active:true});await other.reconcile(await f.remote.pull());const d=await other.read(),a=d.audits[0];assert.deepEqual(a.managerSignature,signed.managerSignature);assert.deepEqual(a.sectorSignatures,signed.sectorSignatures);
  const report=selectReport(d,{}, {auditId:a.id,includeDrafts:true});assert.equal((reportHTML(report).match(/class="signature-image"/g)||[]).length,3);
  const wb=await workbook(report);assert.ok(wb.worksheets[0].getImages().length>=3);for(const i of wb.worksheets[0].getImages())assert.equal(wb.getImage(i.imageId).base64,png);
  const pdf=JSON.stringify(await pdfDefinition(report));assert.ok(pdf.includes('Responsable local'));assert.ok(pdf.includes('Auditor Caja'));assert.ok(pdf.includes('Auditor Salón'));other.lock();
 }finally{await f.engine.stop();f.store.lock();}
});
test('rechazos de versiones anteriores: recuperación explícita conserva firma y detecta conflicto sin sobrescribir servidor',async()=>{
 const f=await fixture();try{
  const signed=await f.sign(),op=(await f.store.get()).pending[0];await f.store.reject(op,'Permiso anterior');assert.equal((await f.store.get()).pending.length,0);
  f.store.profile={...f.profile,branches:[]};await assert.rejects(f.store.retryRejectedAudit(op.operation_id),/sucursal/);assert.equal(recoverableAudits(await f.store.get()).length,1);
  f.store.profile=f.profile;const original=f.rows.get(keyOf(op));f.rows.set(keyOf(op),{...original,revision:2,payload:{...original.payload,general:'Otro cambio remoto'}});
  await f.store.retryRejectedAudit(op.operation_id);await assert.rejects(f.store.retryRejectedAudit(op.operation_id));await f.engine.run();
  const v=await f.store.get();assert.equal(v.conflicts.length,1);assert.deepEqual(v.conflicts[0].operation.payload.managerSignature,signed.managerSignature);assert.deepEqual(v.conflicts[0].operation.payload.sectorSignatures,signed.sectorSignatures);assert.equal(f.rows.get(keyOf(op)).payload.general,'Otro cambio remoto');assert.ok(v.resolutions[0].retriedAt);
 }finally{await f.engine.stop();f.store.lock();}
});
