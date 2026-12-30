import {test,expect} from '@playwright/test';
import {mock,login,user} from './layout-fixture.js';
import {cleanData,recordsOf} from '../../src/multiuser/model.js';
import {createAudit} from '../../src/domain.js';
async function nav(page,id){
 const menu=page.getByRole('button',{name:'Abrir menú',exact:true});
 if(await menu.isVisible() && !await page.locator('#sidebar').evaluate(e=>e.classList.contains('open')))await menu.click();
 await page.locator(`#sidebar [data-page=${id}]`).click();
}

for(const width of [393,1280])test(`Gestión de usuarios ${width}px: alcance global explícito y permisos independientes conservan asignaciones`,async({page,context})=>{
 await page.setViewportSize({width,height:900});const m=await mock(context),branch=crypto.randomUUID(),target=crypto.randomUUID();
 m.records.push({kind:'branch',id:branch,payload:{id:branch,name:'Sucursal local',active:true},revision:1});
 m.managed.push({id:target,display_name:'Persona Local',first_name:'Persona',last_name:'Local',email:'local@example.test',role:'auditor',active:true,branches:[{branch_id:branch,can_audit:true,can_report:false}]});
 await page.goto('/');await login(page);await nav(page,'users');
 await page.locator(`[data-user-edit="${target}"]`).click();await expect(page.getByLabel('Acceso a todas las sucursales',{exact:true})).not.toBeChecked();
 await page.getByLabel('Acceso a todas las sucursales',{exact:true}).check();await expect(page.getByLabel('Consultar sucursal',{exact:true})).toBeDisabled();
 await expect(page.getByLabel('Realizar auditorías en todas las sucursales',{exact:true})).not.toBeChecked();
 await page.getByLabel('Emitir informes de todas las sucursales',{exact:true}).check();await page.getByRole('button',{name:'Guardar usuario',exact:true}).click();
 await expect.poll(()=>m.managed.find(u=>u.id===target).all_branches).toBe(true);let u=m.managed.find(u=>u.id===target);expect(u.all_can_audit).toBe(false);expect(u.all_can_report).toBe(true);expect(u.branches).toEqual([{branch_id:branch,can_audit:true,can_report:false}]);
 await page.locator(`[data-user-edit="${target}"]`).click();await expect(page.getByLabel('Acceso a todas las sucursales',{exact:true})).toBeChecked();await page.getByLabel('Acceso a todas las sucursales',{exact:true}).uncheck();await expect(page.getByLabel('Realizar auditorías',{exact:true})).toBeChecked();await page.getByRole('button',{name:'Guardar usuario',exact:true}).click();await expect.poll(()=>m.managed.find(u=>u.id===target).all_branches).toBe(false);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);expect(m.outbound).toEqual([]);
});

test('celular: firma offline retenida por sucursal, recarga segura y sincronización con segunda cuenta',async({page,context,browser})=>{
 await page.setViewportSize({width:393,height:851});const m=await mock(context,'auditor'),d=cleanData(),branch=crypto.randomUUID(),sector=crypto.randomUUID();
 d.branches=[{id:branch,name:'Sucursal local',active:true}];d.sectors=[{id:sector,name:'Caja',active:true,order:0}];d.controls=[{id:crypto.randomUUID(),name:'Control local',sectorId:sector,active:true,branchIds:[],order:0}];const a=createAudit(d,{branchId:branch,date:'2026-12-30',startTime:'10:00',auditor:'Cuenta sintética',responsible:'Responsable local'});a.items[0].status='ok';d.audits=[a];
 m.records.push(...recordsOf(d).map(r=>({...r,revision:1,created_by:user})));m.branchAccess.push({branch_id:branch,can_audit:true,can_report:true});await page.goto('/');await login(page);await expect(page.locator('#capo-cloud summary')).toContainText('Sincronizado');
 await nav(page,'drafts');await page.locator(`[data-action=resume][data-id="${a.id}"]`).click();await context.setOffline(true);await page.locator('[data-action=sign-manager]').click();const box=await page.locator('#signature-pad').boundingBox();await page.mouse.move(box.x+20,box.y+30);await page.mouse.down();await page.mouse.move(box.x+100,box.y+60,{steps:8});await page.mouse.up();await page.getByRole('button',{name:'Confirmar firma',exact:true}).click();await expect(page.locator('#manager-signature-preview img')).toBeVisible();
 const local=await page.locator('#manager-signature-preview img').getAttribute('src');m.branchAccess[0].can_audit=false;await context.setOffline(false);await page.reload();await expect(page.locator('#capo-cloud summary')).toContainText('1 pendiente(s)');
 await nav(page,'drafts');await expect(page.locator('[data-action=resume]')).toHaveCount(0);
 await nav(page,'new');await expect(page.locator('[name=branchId] option[value="'+branch+'"]')).toHaveCount(0);
 m.branchAccess[0].can_audit=true;await page.locator('#capo-cloud summary').click();await page.getByRole('button',{name:'Reintentar sincronización',exact:true}).click();await expect(page.locator('#capo-cloud summary')).toContainText('Sincronizado · 0 pendiente(s)');
 const viewer=await browser.newContext({baseURL:'http://127.0.0.1:4175',viewport:{width:1280,height:900}});try{await mock(viewer,'direction',crypto.randomUUID(),'viewer@example.test',m);const p=await viewer.newPage();await p.goto('/');await login(p);await expect(p.locator('#capo-cloud summary')).toContainText('Sincronizado');await nav(p,'history');await p.locator(`[data-action=detail][data-id="${a.id}"]`).click();await expect(p.getByRole('dialog').locator('.manager-conformity img')).toHaveAttribute('src',local);await expect(p.getByRole('dialog')).toContainText('Responsable local');}finally{await viewer.close();}
 expect(m.outbound).toEqual([]);
});

test('rechazo local durante la firma no anuncia éxito y permite recuperar el trazo sin volver a firmar',async({page,context})=>{
 const m=await mock(context,'auditor'),d=cleanData(),branch=crypto.randomUUID(),sector=crypto.randomUUID();
 d.branches=[{id:branch,name:'Sucursal local',active:true}];d.sectors=[{id:sector,name:'Caja',active:true,order:0}];d.controls=[{id:crypto.randomUUID(),name:'Control',sectorId:sector,active:true,branchIds:[],order:0}];const a=createAudit(d,{branchId:branch,date:'2026-12-30',startTime:'10:00',auditor:'Cuenta sintética',responsible:'Responsable local'});d.audits=[a];m.records.push(...recordsOf(d).map(r=>({...r,revision:1,created_by:user})));m.branchAccess.push({branch_id:branch,can_audit:true,can_report:true});
 await page.goto('/');await login(page);await expect(page.locator('#capo-cloud summary')).toContainText('Sincronizado');await nav(page,'drafts');await page.locator(`[data-action=resume][data-id="${a.id}"]`).click();await page.locator('[data-action=sign-manager]').click();
 await page.evaluate(async()=>{
  const {AccountStore}=await import('/src/multiuser/local.js'),{recordsOf}=await import('/src/multiuser/model.js');const write=AccountStore.prototype.write;
  AccountStore.prototype.write=async function(data,token){
   const signed=recordsOf(data).find(r=>r.kind==='audit'&&r.payload.managerSignature);
   if(signed&&!window.deniedOnce){window.deniedOnce=true;const current=recordsOf(await this.read()).find(r=>r.id===signed.id);throw Object.assign(Error('Permiso retirado durante la firma'),{code:'CAPO_FORBIDDEN',rejected:[{operation:{...signed,operation_id:crypto.randomUUID(),expected_revision:1,queuedAt:new Date().toISOString()},record:current}]});}
   return write.call(this,data,token);
  };
 });
 await page.locator('#signature-pad').scrollIntoViewIfNeeded();const box=await page.locator('#signature-pad').boundingBox();await page.mouse.move(box.x+20,box.y+30);await page.mouse.down();await page.mouse.move(box.x+100,box.y+60,{steps:8});await page.mouse.up();const image=await page.locator('#signature-pad').evaluate(e=>e.toDataURL());await page.getByRole('button',{name:'Confirmar firma',exact:true}).click();
 await expect(page.getByRole('dialog')).toBeVisible();await expect(page.locator('#toast')).toContainText('Permiso retirado');await expect(page.locator('#toast')).not.toContainText('Firma guardada');expect(m.records.find(r=>r.id===a.id).payload.managerSignature).toBeUndefined();
 await page.getByRole('dialog').getByRole('button',{name:'Cerrar',exact:true}).click();await page.locator('#capo-cloud summary').click();await page.getByRole('button',{name:'Recuperar cambios pendientes',exact:true}).click();await expect(page.getByRole('dialog')).toContainText('1 firma del encargado');
 await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Reintentar auditoría conservada',exact:true}).click()]);await expect(page.getByRole('dialog')).not.toBeVisible();await expect(page.locator('#capo-cloud summary')).toContainText('Sincronizado · 0 pendiente(s)');await expect.poll(()=>!!m.records.find(r=>r.id===a.id).payload.managerSignature).toBe(true);
 await nav(page,'drafts');await page.locator(`[data-action=resume][data-id="${a.id}"]`).click();await expect(page.locator('#manager-signature-preview img')).toHaveAttribute('src',image);expect(m.outbound).toEqual([]);
});
