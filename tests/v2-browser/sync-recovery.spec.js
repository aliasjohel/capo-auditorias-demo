import {test,expect} from '@playwright/test';
import {mock,login,user} from './layout-fixture.js';
import {cleanData,recordsOf} from '../../src/multiuser/model.js';
import {createAudit} from '../../src/domain.js';

for(const width of [393,1440])test(`eliminación pendiente del borrador frente a finalización de otro usuario ${width}px: elegir compartida conserva originales sin escribir`,async({page,context})=>{
  await page.setViewportSize({width,height:900});
  const m=await mock(context,'admin'),d=cleanData(),branch=crypto.randomUUID(),sector=crypto.randomUUID();
  d.branches=[{id:branch,name:'Sucursal sintética local',active:true}];d.sectors=[{id:sector,name:'Caja',active:true}];d.controls=[{id:crypto.randomUUID(),name:'Control',sectorId:sector,branchIds:[],active:true}];
  const audit=createAudit(d,{branchId:branch,date:'2026-12-14',startTime:'09:51',auditor:'Otra cuenta de Auditor',responsible:'Encargado',general:'Inicial'});d.audits=[audit];
  const original=recordsOf(d).map(r=>({...r,revision:1,created_by:'20000000-0000-4000-8000-000000000002'})),rows=structuredClone(original),saved=rows.find(r=>r.kind==='audit');
  saved.revision=52;saved.payload.status='completed';saved.payload.endTime='11:44';saved.payload.finishedAt='2026-12-14T14:44:00Z';saved.payload.items[0].status='observed';saved.payload.items[0].observation='Observación de otra cuenta conservada';
  const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aZxkAAAAASUVORK5CYII=';
  saved.payload.items[0].photos=[{id:crypto.randomUUID(),data:png}];saved.payload.managerSignature={name:'Encargado',data:png,signedAt:'2026-12-14T14:43:00Z'};m.records.push(...rows);
  let commits=0;page.on('request',r=>{if(r.url().endsWith('/rpc/capo_commit'))commits++;});
  await page.goto('/');await page.evaluate(async({original,saved,user})=>{
    const {AccountStore}=await import('/src/multiuser/local.js');const s=new AccountStore('pvbrrjaceohzievqhqjp',user,{active:true,role:'admin'});
    await s.reconcile(original);const d=await s.read();d.audits=[];await s.write(d,d.token);const op=await s.claim((await s.get()).pending[0].operation_id);await s.conflict(op,saved);await s.reconcile(original.map(r=>r.kind==='audit'?saved:r));s.lock();
  },{original,saved,user});await login(page);
  await expect(page.locator('#capo-cloud summary')).toContainText('1 conflicto(s)');await page.locator('#capo-cloud summary').click();await page.getByRole('button',{name:'Revisar conflictos',exact:true}).click();
  const dialog=page.getByRole('dialog');await expect(dialog).toContainText('Solicitud pendiente: eliminar auditoría. Basada en revisión 1.');await expect(dialog).toContainText('Versión compartida: Finalizada · revisión 52.');await expect(dialog).toContainText('Fotografías: 1');await expect(dialog).toContainText('firma del encargado: sí');await expect(dialog.getByRole('button',{name:'Mantener solicitud de eliminación',exact:true})).toBeVisible();
  const confirmation=page.waitForEvent('dialog').then(async d=>{expect(d.message()).toContain('cancelar la solicitud local de eliminación');await d.accept();});
  const download=page.waitForEvent('download');await dialog.getByRole('button',{name:'Conservar versión compartida',exact:true}).click();await confirmation;
  const file=await download,stream=await file.createReadStream();let text='';for await(const part of stream)text+=part.toString();const backup=JSON.parse(text);expect(backup.workspace.pending[0].deleted).toBe(true);expect(backup.workspace.conflicts[0].remote.payload.managerSignature.data).toBe(png);
  await expect(page.locator('#capo-cloud summary')).toContainText('Sincronizado · 0 pendiente(s)');expect(commits).toBe(0);expect(m.records.find(r=>r.id===audit.id)).toEqual(saved);
  const recovered=await page.evaluate(async({user,id})=>{const {AccountStore}=await import('/src/multiuser/local.js');const s=new AccountStore('pvbrrjaceohzievqhqjp',user,{active:true,role:'admin'}),v=await s.get();s.lock();return {audit:v.data.audits.find(a=>a.id===id),resolutions:v.resolutions,conflicts:v.conflicts};},{user,id:audit.id});
  expect(recovered.audit).toEqual(saved.payload);expect(recovered.conflicts).toHaveLength(0);expect(recovered.resolutions[0].operation.deleted).toBe(true);expect(recovered.resolutions[0].remote.payload).toEqual(saved.payload);
});

for(const role of ['admin','auditor'])for(const identical of [true,false])test(`Android ${role}: actualización conserva cola y ${identical?'verifica copias idénticas':'retiene diferencias reales'}`,async({page,context})=>{
  await page.setViewportSize({width:393,height:851});
  const m=await mock(context,role),d=cleanData(),branch=crypto.randomUUID(),sector=crypto.randomUUID();
  d.branches=[{id:branch,name:'Sucursal sintética local',active:true}];d.sectors=[{id:sector,name:'Caja',active:true,order:0}];d.controls=[{id:crypto.randomUUID(),name:'Control local',sectorId:sector,branchIds:[],active:true,order:0}];
  const a=createAudit(d,{branchId:branch,date:'2026-12-14',startTime:'09:51',auditor:'Cuenta sintética',responsible:'Encargado',general:'Inicial'});d.audits=[a];
  const base=recordsOf(d).map(r=>({...r,revision:1,created_by:user}));m.branchAccess.push({branch_id:branch,can_audit:true,can_report:true});
  const remote=structuredClone(base);Object.assign(remote.find(r=>r.kind==='audit'),{revision:52});remote.find(r=>r.kind==='audit').payload.general=identical?'Comentario local recuperable':'Comentario de otro dispositivo';m.records.push(...remote);
  let commits=0;page.on('request',r=>{if(r.url().endsWith('/rpc/capo_commit'))commits++;});
  await page.goto('/');
  await page.evaluate(async({base,remote,user,role,branch})=>{
    const {AccountStore}=await import('/src/multiuser/local.js');
    const s=new AccountStore('pvbrrjaceohzievqhqjp',user,{active:true,role,user_id:user,branches:[{branch_id:branch,can_audit:true,can_report:true}]});
    await s.reconcile(base);const d=await s.read();d.audits[0].general='Comentario local recuperable';await s.write(d,d.token);const op=await s.claim((await s.get()).pending[0].operation_id);await s.conflict(op,remote.find(r=>r.kind==='audit'));s.lock();
  },{base,remote,user,role,branch});
  await login(page);
  await expect(page.locator('#capo-cloud summary')).toContainText(identical?'Sincronizado · 0 pendiente(s)':'Conflicto de edición · 1 pendiente(s) · 1 conflicto(s)');
  await page.reload();await expect(page.locator('#capo-cloud summary')).toContainText(identical?'Sincronizado · 0 pendiente(s)':'Conflicto de edición · 1 pendiente(s) · 1 conflicto(s)');
  expect(commits).toBe(0);
  await page.locator('#capo-cloud summary').click();await page.getByRole('button',{name:'Recuperar cambios pendientes',exact:true}).click();
  const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Descargar copia de recuperación',exact:true}).click()]);
  const stream=await download.createReadStream();let text='';for await(const chunk of stream)text+=chunk.toString();const packet=JSON.parse(text);
  expect(packet.workspace.data.audits[0].general).toBe('Comentario local recuperable');
  if(identical){expect(packet.workspace.pending).toHaveLength(0);expect(packet.workspace.resolutions[0].choice).toBe('identical');expect(packet.workspace.resolutions[0].operation.payload.general).toBe('Comentario local recuperable');}
  else {expect(packet.workspace.pending).toHaveLength(1);expect(packet.workspace.conflicts[0].remote.payload.general).toBe('Comentario de otro dispositivo');}
});

test('dos ventanas comparten el bloqueo de sincronización y guardan la edición siguiente sin falso conflicto',async({page,context})=>{
  const records=new Map(),receipts=new Map();let commits=0,inflight=0,max=0,release;
  const gate=new Promise(r=>release=r);
  await context.route('**/sync-test.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Prueba local aislada</title>'}));
  await context.route('**/sync-test-commit',async route=>{
    const r=route.request().postDataJSON();inflight++;max=Math.max(max,inflight);commits++;
    if(commits===1)await gate;
    const old=records.get(r.id);let result=receipts.get(r.operation_id);
    if(!result){result=(old?.revision||0)!==r.expected_revision?{conflict:true,record:old}:{record:{...r,revision:(old?.revision||0)+1}};if(!result.conflict){records.set(r.id,result.record);receipts.set(r.operation_id,result);}}
    inflight--;await route.fulfill({json:result});
  });
  await context.route('**/sync-test-pull',r=>r.fulfill({json:[...records.values()]}));
  const second=await context.newPage();await Promise.all([page.goto('/sync-test.html'),second.goto('/sync-test.html')]);
  for(const p of [page,second])await p.evaluate(async()=>{
    const {AccountStore}=await import('/src/multiuser/local.js'),{SyncEngine}=await import('/src/multiuser/sync.js');
    const profile={active:true,role:'admin',branches:[]};window.store=new AccountStore('pvbrrjaceohzievqhqjp','same-window-test',profile);
    window.engine=new SyncEngine(window.store,{profile:async()=>profile,commit:async r=>(await fetch('/sync-test-commit',{method:'POST',body:JSON.stringify(r)})).json(),pull:async()=>(await fetch('/sync-test-pull')).json()},{online:()=>true});
  });
  await page.evaluate(async()=>{const d=await window.store.read();d.branches=[{id:crypto.randomUUID(),name:'Primera edición'}];await window.store.write(d,d.token);window.done=window.engine.run();});
  await expect.poll(()=>commits).toBe(1);
  await second.evaluate(async()=>{const d=await window.store.read();d.branches[0].name='Segunda edición';await window.store.write(d,d.token);window.done=window.engine.run();});
  expect(await second.evaluate(()=>navigator.locks.query().then(s=>s.pending.length))).toBe(1);
  release();await Promise.all([page.evaluate(()=>window.done),second.evaluate(()=>window.done)]);
  expect(max).toBe(1);expect(commits).toBe(2);expect([...records.values()][0].payload.name).toBe('Segunda edición');
  const v=await page.evaluate(()=>window.store.get());expect(v.pending).toHaveLength(0);expect(v.conflicts).toHaveLength(0);expect(Object.values(v.base)[0].revision).toBe(2);
  await Promise.all([page.evaluate(()=>window.engine.stop()),second.evaluate(()=>window.engine.stop())]);
});
