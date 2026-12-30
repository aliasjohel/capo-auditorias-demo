import { test, expect } from "@playwright/test";
import {createAudit} from '../../src/domain.js';
import {recordsOf,cleanData} from '../../src/multiuser/model.js';
import ExcelJS from 'exceljs/dist/exceljs.min.js';
const user = "10000000-0000-4000-8000-000000000001";
for(const [role,label] of [['admin','Administrador'],['auditor','Auditor'],['direction','Dirección']]){
  test(`Mi cuenta móvil: ${label} consulta identidad y cierra sesión desde el menú`,async({page,context})=>{
    await page.setViewportSize({width:393,height:851});await mock(context,role);await page.goto('/');await login(page);
    await expect(page.locator('.top-avatar[data-action=account]')).toBeVisible();
    await page.getByRole('button',{name:'Abrir menú',exact:true}).click();await page.locator('#sidebar [data-action=account]').click();
    const modal=page.getByRole('dialog');await expect(modal).toContainText('Cuenta sintética');await expect(modal).toContainText('synthetic@example.test');await expect(modal).toContainText(label);
    await expect(modal.getByRole('button',{name:'Cambiar contraseña',exact:true})).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
    await modal.getByRole('button',{name:'Cerrar sesión',exact:true}).click();await expect(page.locator('#capo-login')).toBeVisible();
  });
}

for(const role of ['admin','auditor'])test(`auditor autenticado ${role}: nombre no editable, creación offline y nombre histórico estable`,async({page,context})=>{
 const m=await mock(context,role),d=cleanData(),branch=crypto.randomUUID(),sector=crypto.randomUUID(),control=crypto.randomUUID();d.branches=[{id:branch,name:'Sucursal de identidad',active:true}];d.sectors=[{id:sector,name:'Caja',active:true,order:0}];d.controls=[{id:control,name:'Control identidad',sectorId:sector,active:true,order:0,branchIds:[]}];m.records.push(...recordsOf(d).map(r=>({...r,revision:1,created_by:user})));m.branchAccess.push({branch_id:branch,can_audit:true,can_report:true});
 await page.goto('/');await login(page);await context.setOffline(true);await page.getByRole('button',{name:'Iniciar control',exact:true}).click();const field=page.getByLabel('Nombre del auditor *',{exact:true});await expect(field).toHaveValue('Cuenta sintética');await expect(field).toHaveAttribute('readonly','');await field.evaluate(input=>{input.value='Nombre alterado desde formulario';});await page.getByLabel('Sucursal *',{exact:true}).selectOption(branch);await page.getByRole('button',{name:'Comenzar auditoría',exact:true}).click();await expect(page.locator('.sector-tabs')).toBeVisible();
 const audit=await page.evaluate(async()=>new Promise(resolve=>{const r=indexedDB.open('capo-v2-pvbrrjaceohzievqhqjp-10000000-0000-4000-8000-000000000001',1);r.onsuccess=()=>{const db=r.result,q=db.transaction('vault').objectStore('vault').get('workspace');q.onsuccess=()=>{resolve(q.result.data.audits[0]);db.close();}}}));expect(audit.auditor).toBe('Cuenta sintética');expect(audit.auditorUserId).toBe(user);
 await context.setOffline(false);await page.evaluate(()=>window.dispatchEvent(new Event('online')));await expect.poll(()=>m.records.find(r=>r.kind==='audit')?.payload.auditor).toBe('Cuenta sintética');
 await context.route('**/rest/v1/capo_members*',route=>route.fulfill({status:200,json:[{user_id:user,display_name:'Nombre de perfil nuevo',role,active:true}]}));await page.reload();await expect(page.getByRole('heading',{name:'Cada control cuenta.'})).toBeVisible();await page.getByRole('button',{name:'Auditorías en curso',exact:true}).click();await expect(page.locator('.draft-card')).toContainText('Cuenta sintética');expect(m.records.find(r=>r.kind==='audit').payload.auditorUserId).toBe(user);
});
test('cambio de contraseña propio desde Mi cuenta conserva la identidad y vuelve a abrir la sesión',async({page,context})=>{
  await mock(context,'auditor');await page.goto('/');await login(page);await page.locator('.top-avatar[data-action=account]').click();
  await page.getByLabel('Contraseña actual',{exact:true}).fill('synthetic-password');
  const next=page.getByLabel('Contraseña nueva',{exact:true});
  await next.fill('abcde');await page.getByLabel('Repetir contraseña nueva').fill('abcde');
  await page.getByRole('button',{name:'Cambiar contraseña',exact:true}).click();
  expect(await next.evaluate(input=>input.validity.tooShort)).toBe(true);
  await expect(page.locator('#capo-account-password')).toBeVisible();
  await next.fill('abcdef');await page.getByLabel('Repetir contraseña nueva').fill('abcdef');
  await page.getByRole('button',{name:'Cambiar contraseña',exact:true}).click();await expect(page.getByRole('heading',{name:'Cada control cuenta.'})).toBeVisible();
  await expect(page.locator('#capo-cloud')).toContainText('Auditor');
});
test('móvil bloquea salida con cola offline y cambia de Auditor a Dirección sin mezclar datos ni permisos',async({page,context})=>{
  await page.setViewportSize({width:393,height:851});
  const m=await mock(context,'auditor'),data=cleanData(),branch=crypto.randomUUID(),sector=crypto.randomUUID(),control=crypto.randomUUID();
  data.branches=[{id:branch,name:'Privada de Auditor A',active:true}];data.sectors=[{id:sector,name:'Sector',active:true,order:0}];data.controls=[{id:control,sectorId:sector,name:'Control',active:true,order:0,branchIds:[]}];
  data.audits=[createAudit(data,{branchId:branch,date:'2026-12-13',startTime:'10:00',auditor:'Auditor A',general:'Original privado'})];
  m.records.push(...recordsOf(data).map(r=>({...r,revision:1,created_by:user})));m.branchAccess.push({branch_id:branch,can_audit:true,can_report:true});
  await page.goto('/');await login(page);await expect(page.locator('#capo-cloud summary')).toContainText('Sincronizado');
  await page.getByRole('button',{name:'Abrir menú',exact:true}).click();await page.getByRole('button',{name:'Auditorías en curso',exact:true}).click();await page.getByRole('button',{name:'Continuar auditoría',exact:true}).click();
  await context.setOffline(true);await page.locator('[data-audit-field=general]').fill('Cambio privado offline');await page.locator('[data-audit-field=general]').blur();
  await expect(page.locator('#capo-cloud summary')).toContainText('1 pendiente');
  await page.getByRole('button',{name:'Abrir menú',exact:true}).click();await page.locator('#sidebar [data-action=account]').click();
  await page.getByRole('dialog').getByRole('button',{name:'Cerrar sesión',exact:true}).click();await expect(page.locator('#cloud-message')).toContainText('pendiente');await expect(page.locator('#capo-login')).toHaveCount(0);
  await context.setOffline(false);await expect(page.locator('#capo-cloud summary')).toContainText('0 pendiente',{timeout:20000});await page.getByRole('dialog').getByRole('button',{name:'Cerrar sesión',exact:true}).click();await expect(page.locator('#capo-login')).toBeVisible();
  await context.unrouteAll({behavior:'wait'});const next='10000000-0000-4000-8000-000000000099';await mock(context,'direction',next);
  await login(page);await expect(page.locator('#capo-cloud')).toContainText('Dirección');await expect(page.locator('#main')).not.toContainText('Privada de Auditor A');
  const states=await page.evaluate(async({first,next})=>{const read=id=>new Promise(resolve=>{const r=indexedDB.open(`capo-v2-pvbrrjaceohzievqhqjp-${id}`,1);r.onsuccess=()=>{const db=r.result,q=db.transaction('vault').objectStore('vault').get('workspace');q.onsuccess=()=>{resolve(q.result);db.close();}}});return {first:await read(first),second:await read(next)};},{first:user,next});
  expect(states.first.pending).toHaveLength(0);expect(states.first.data.audits[0].general).toBe('Cambio privado offline');expect(states.second.data.audits).toHaveLength(0);expect(states.second.profile.role).toBe('direction');
});
async function mock(context, role = "admin", accountId=user, accountEmail="synthetic@example.test") {
  const user=accountId;
  const outbound = [];
  const records = [];
  const branchAccess = [];
  const files = new Map();
  const managed=[{id:user,first_name:'Admin',last_name:'Prueba',display_name:'Admin Prueba',email:'admin@example.test',role:'admin',active:true,branches:[],status:'Activo',last_sign_in_at:null}];
  await context.routeWebSocket(/supabase\.co/, (ws) => ws.close());
  await context.route("https://**/*", async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (url.hostname !== "pvbrrjaceohzievqhqjp.supabase.co") {
      outbound.push(url.origin);
      return route.abort();
    }
    const identity = {
      id: user,
      aud: "authenticated",
      email: accountEmail,
      role: "authenticated",
      app_metadata: {},
      user_metadata: {},
      identities: [],
    };
    let value;
    if(url.pathname==='/functions/v1/capo-admin') {
      const body=req.postDataJSON();
      if(role!=='admin'&&!['complete-password','change-password'].includes(body.action))return route.fulfill({status:403,json:{error:'Administración no autorizada'}});
      if(body.action==='list')return route.fulfill({status:200,json:{users:managed}});
      if(body.action==='create'){
        const u={...body,id:crypto.randomUUID(),display_name:body.first_name+' '+body.last_name,status:'Cambio de contraseña pendiente',temporary_required:true,last_sign_in_at:null};managed.push(u);
        return route.fulfill({status:200,json:{ok:true,id:u.id,temporary_password:'synthetic-private-temporary-password',temporary_expires_at:'2099-01-01T00:00:00Z'}});
      }
      if(body.action==='delete'){const u=managed.find(u=>u.id===body.target);Object.assign(u,{active:false,deleted_at:new Date().toISOString(),status:'Eliminado',auth_blocked:true});return route.fulfill({status:200,json:{ok:true,deleted:true}});}
      if(body.action==='set-active'){const u=managed.find(u=>u.id===body.target);Object.assign(u,{active:body.active,status:body.active?'Activo':'Inactivo'});return route.fulfill({status:200,json:{ok:true,active:body.active}});}
      if(body.action==='update'){const u=managed.find(u=>u.id===body.target);Object.assign(u,body,{display_name:body.first_name+' '+body.last_name,status:body.active?'Activo':'Inactivo'});return route.fulfill({status:200,json:{ok:true}});}
      if(body.action==='reset-password')return route.fulfill({status:200,json:{ok:true,temporary_password:'synthetic-reset-temporary-password',temporary_expires_at:'2099-01-01T00:00:00Z'}});
      return route.fulfill({status:200,json:{ok:true}});
    }
    if(url.pathname.startsWith('/storage/v1/object/capo-evidence/')) {
      if(req.method()==='POST') {files.set(url.pathname,{body:req.postDataBuffer(),contentType:req.headers()['content-type']});return route.fulfill({status:200,json:{Key:url.pathname}});}
      const file=files.get(url.pathname);return route.fulfill(file?{status:200,...file}:{status:404,json:{error:'not found'}});
    }
    if (["/auth/v1/token", "/auth/v1/verify"].includes(url.pathname)) {
      const body = req.postDataJSON();
      if (body.password === "wrong")
        return route.fulfill({
          status: 400,
          json: {
            error: "invalid_grant",
            error_description: "Invalid credentials",
          },
        });
      const jwt = [
        { alg: "HS256", typ: "JWT" },
        {
          sub: user,
          role: "authenticated",
          aud: "authenticated",
          exp: Math.floor(Date.now() / 1000) + 3600,
        },
        "c3ludGhldGlj",
      ]
        .map((v, i) =>
          i < 2 ? Buffer.from(JSON.stringify(v)).toString("base64url") : v,
        )
        .join(".");
      value = {
        access_token: jwt,
        refresh_token: "synthetic-refresh",
        token_type: "bearer",
        expires_in: 3600,
        user: identity,
      };
    } else if (url.pathname === "/auth/v1/user") value = identity;
    else if (url.pathname === "/auth/v1/recover") value = {};
    else if (url.pathname === "/auth/v1/logout")
      return route.fulfill({ status: 204 });
    else if (url.pathname === "/rest/v1/rpc/capo_access_state") value={required:false};
    else if (url.pathname === "/rest/v1/capo_members")
      value = [
        { user_id: user, display_name: "Cuenta sintética", role, active: true },
      ];
    else if (url.pathname === "/rest/v1/capo_branch_access") value = branchAccess;
    else if (url.pathname === "/rest/v1/capo_records") value = records;
    else if(url.pathname==='/rest/v1/rpc/capo_hidden_test_records')value=records.filter(r=>r.test_data).map(r=>({kind:r.kind,id:r.id}));
    else if(url.pathname==='/rest/v1/rpc/capo_retire_catalog'){
      if(role!=='admin')return route.fulfill({status:403,json:{message:'Administración requerida',code:'42501'}});
      const b=req.postDataJSON(),r=records.find(r=>r.kind===b.kind&&r.id===b.id),drafts=records.filter(a=>a.kind==='audit'&&!a.deleted&&a.payload.status==='draft'&&(b.kind==='branch'?a.branch_id===b.id:a.payload.items.some(i=>b.kind==='sector'?i.sectorId===b.id:i.id===b.id))).length;
      const preview={kind:r.kind,id:r.id,name:r.payload.name,revision:r.revision,draft_count:drafts};
      if(b.expected_revision==null)value=preview;
      else if(r.revision!==b.expected_revision)value={...preview,conflict:true};
      else if(drafts!==b.acknowledged_drafts)value={...preview,requires_confirmation:true};
      else {r.payload={...r.payload,active:false,deletedAt:new Date().toISOString()};r.revision++;value={record:r};}
    }
    else if (url.pathname === "/rest/v1/rpc/capo_commit") {
      const body=req.postDataJSON(),old=records.find(r=>r.kind===body.kind&&r.id===body.id);
      if((old?.revision||0)!==body.expected_revision)value={conflict:true,record:old};
      else {
        const record={kind:body.kind,id:body.id,branch_id:body.branch_id,payload:body.payload,revision:(old?.revision||0)+1,created_by:user,deleted:body.deleted};
        if(old)records.splice(records.indexOf(old),1,record);else records.push(record);
        value={conflict:false,record};
      }
    }
    else if (url.pathname === "/rest/v1/rpc/capo_check_report") value=true;
    else if (url.pathname === "/rest/v1/rpc/capo_usage")
      value = { storageBytes: 0, storageObjects: 0, recordsBytes: 0 };
    else throw Error("Solicitud no prevista en prueba local: " + url.pathname);
    return route.fulfill({ status: 200, json: value });
  });
  return { outbound, records, branchAccess, managed };
}
test('Gestión de usuarios visible tras Configuración: alta, sucursales, secreto único, edición y cuenta interactiva',async({page,context})=>{
  const m=await mock(context),id=crypto.randomUUID();m.records.push({kind:'branch',id,revision:1,payload:{id,name:'Sucursal ficticia',active:true}});
  await page.goto('/');await login(page);
  const nav=await page.locator('#sidebar nav button').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label')));
  expect(nav[nav.indexOf('Configuración')+1]).toBe('Gestión de usuarios');
  await page.getByRole('button',{name:'Gestión de usuarios',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Gestión de usuarios',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Crear usuario',exact:true}).click();
  await page.getByLabel('Nombre',{exact:true}).fill('Persona');await page.getByLabel('Apellido',{exact:true}).fill('Sintética');
  await page.getByLabel('Correo electrónico',{exact:true}).fill('personal@example.test');
  await page.getByLabel('Consultar sucursal',{exact:true}).check();
  await page.getByLabel('Realizar auditorías',{exact:true}).check();
  await page.getByLabel('Emitir informes',{exact:true}).check();
  await page.getByRole('button',{name:'Crear usuario y contraseña temporal'}).click();
  await expect(page.getByRole('dialog')).toContainText('Se muestra una sola vez');
  expect(await page.getByLabel('Contraseña temporal',{exact:true}).inputValue()).toBe('synthetic-private-temporary-password');
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).not.toContain('synthetic-private-temporary-password');
  await page.getByRole('button',{name:'Ya la guardé de forma privada'}).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const row=page.locator('#users-list tr').filter({hasText:'Persona Sintética'});
  await expect(row).toContainText('Cambio de contraseña pendiente');expect(m.managed[1].branches[0].can_audit).toBe(true);
  await page.setViewportSize({width:393,height:851});
  const reset=row.getByRole('button',{name:'Restablecer contraseña',exact:true});await expect(reset).toBeVisible();await reset.scrollIntoViewIfNeeded();
  const bounds=await reset.boundingBox();expect(bounds.x).toBeGreaterThanOrEqual(0);expect(bounds.x+bounds.width).toBeLessThanOrEqual(393);
  await reset.click();
  await expect(page.getByRole('dialog')).toContainText('vence en 24 horas');
  expect(await page.getByLabel('Contraseña temporal',{exact:true}).inputValue()).toBe('synthetic-reset-temporary-password');
  await page.getByRole('button',{name:'Ya la guardé de forma privada'}).click();
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).not.toContain('synthetic-reset-temporary-password');
  await page.getByRole('button',{name:'Actualizar lista',exact:true}).click();await expect(page.getByRole('dialog')).toHaveCount(0);
  await row.getByRole('button',{name:'Editar usuario'}).click();
  await page.getByLabel('Rol',{exact:true}).selectOption('direction');await page.getByLabel('Usuario activo').uncheck();
  await page.getByRole('button',{name:'Guardar usuario'}).click();await page.getByLabel('Estado de usuarios').selectOption('inactive');await expect(row).toContainText('Inactivo');
  await expect(row.getByRole('button',{name:'Restablecer contraseña',exact:true})).toBeDisabled();
  await row.getByRole('button',{name:'Reactivar usuario',exact:true}).click();await page.getByLabel('Estado de usuarios').selectOption('active');await expect(row).toContainText('Activo');await expect(row.getByRole('button',{name:'Restablecer contraseña',exact:true})).toBeEnabled();page.once('dialog',d=>d.accept());await row.getByRole('button',{name:'Desactivar usuario',exact:true}).click();await page.getByLabel('Estado de usuarios').selectOption('inactive');await expect(row).toContainText('Inactivo');
  await page.locator('.top-avatar[data-action=account]').click();await expect(page.getByRole('dialog')).toContainText('Administrador');
  await page.getByRole('button',{name:'Cerrar',exact:true}).click();await page.setViewportSize({width:393,height:851});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
});


for(const width of [1440,393])test(`personal ${width}px: búsqueda estados eliminación confirmada y cuenta propia protegida`,async({page,context})=>{
 await page.setViewportSize({width,height:900});const m=await mock(context),target=crypto.randomUUID(),inactive=crypto.randomUUID();m.managed.push({id:target,first_name:'José',last_name:'Pérez',display_name:'José Pérez',email:'jp@example.org',role:'auditor',active:true,branches:[],status:'Activo'},{id:inactive,first_name:'Ana',last_name:'Gómez',display_name:'Ana Gómez',email:'ana@example.org',role:'auditor',active:false,branches:[],status:'Inactivo'});
 await page.goto('/');await login(page);if(width===393)await page.getByRole('button',{name:'Abrir menú',exact:true}).click();await page.getByRole('button',{name:'Gestión de usuarios',exact:true}).click();await expect(page.getByLabel('Estado de usuarios')).toHaveValue('active');await expect(page.locator('#users-list')).not.toContainText('Ana Gómez');
 const search=page.getByLabel('Buscar por nombre, apellido o correo');await search.fill('perez');const row=page.locator('#users-list tbody tr').filter({hasText:'jp@example.org'});await expect(row).toBeVisible();page.once('dialog',d=>d.dismiss());await row.getByRole('button',{name:'Eliminar usuario',exact:true}).click();expect(m.managed.find(u=>u.id===target).deleted_at).toBeUndefined();page.once('dialog',d=>d.accept());await row.getByRole('button',{name:'Eliminar usuario',exact:true}).click();await expect(row).toHaveCount(0);await expect(page.locator('#users-message')).toContainText('Usuario eliminado');
 await page.getByLabel('Estado de usuarios').selectOption('deleted');await expect(row).toContainText('Eliminado');await expect(row.getByRole('button',{name:'Editar usuario',exact:true})).toHaveCount(0);await expect(row.getByRole('button',{name:'Reactivar usuario',exact:true})).toHaveCount(0);await search.fill('ana@');await page.getByLabel('Estado de usuarios').selectOption('inactive');await expect(page.locator('#users-list')).toContainText('Ana Gómez');await search.fill('');await page.getByLabel('Estado de usuarios').selectOption('all');await expect(page.locator('#users-list tbody tr')).toHaveCount(3);await expect(page.locator('#users-list tbody tr').filter({hasText:'admin@example.test'}).getByRole('button',{name:'Eliminar usuario',exact:true})).toHaveCount(0);
});
test('temporal vencida muestra recuperación administrativa y no abre datos',async({page,context})=>{
 await mock(context,'auditor');let opened=false;page.on('request',r=>{if(r.url().includes('/rest/v1/capo_records'))opened=true;});
 await context.route('**/rest/v1/rpc/capo_access_state',route=>route.fulfill({status:200,json:{required:true,expired:true,version:1}}));
 await page.goto('/');await login(page,false);await expect(page.getByRole('heading',{name:'Contraseña temporal vencida'})).toBeVisible();expect(opened).toBe(false);
 await page.getByRole('button',{name:'Volver al acceso'}).click();await expect(page.locator('#capo-login')).toBeVisible();
});
test('contraseña temporal exige cambio antes de abrir datos',async({page,context})=>{
  await mock(context,'auditor');let required=true,opened=false;
  page.on('request',r=>{if(r.url().includes('/rest/v1/capo_records')&&required)opened=true;});
  await context.route('**/rest/v1/rpc/capo_access_state',route=>route.fulfill({status:200,json:{required,expired:false,version:1}}));
  await context.route('**/functions/v1/capo-admin',route=>{expect(route.request().postDataJSON().action).toBe('complete-password');required=false;return route.fulfill({status:200,json:{ok:true}});});
  await page.goto('/');await page.getByLabel('Correo electrónico').fill('temporary@example.test');await page.getByLabel('Contraseña',{exact:true}).fill('synthetic-temporary');await page.getByRole('button',{name:'Iniciar sesión',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Establecer contraseña'})).toBeVisible();expect(opened).toBe(false);
  const next=page.getByLabel('Contraseña nueva');await next.fill('abcde');await page.getByRole('button',{name:'Guardar contraseña'}).click();
  expect(await next.evaluate(input=>input.validity.tooShort)).toBe(true);expect(required).toBe(true);expect(opened).toBe(false);
  await next.fill('123456');await page.getByRole('button',{name:'Guardar contraseña'}).click();
  await expect(page.getByRole('heading',{name:'Cada control cuenta.'})).toBeVisible();expect(required).toBe(false);
  await expect(page.getByRole('button',{name:'Gestión de usuarios',exact:true})).toHaveCount(0);
});
test('textos e indicadores reflejan autenticación, sincronización y error real del servidor',async({page,context})=>{
  await mock(context);await page.goto('/');await login(page);await expect(page.locator('.connection')).toContainText('Conectado a CAPO · sincronizado');
  await page.getByRole('button',{name:'Configuración',exact:true}).click();
  await expect(page.locator('#main')).not.toContainText('Modo local sin autenticación');await expect(page.locator('#main')).not.toContainText('ADMINISTRACIÓN LOCAL');
  await page.getByRole('button',{name:'Inicio',exact:true}).click();await expect(page.locator('#main')).not.toContainText('los datos se guardan solo en este dispositivo');
  await context.setOffline(true);await expect(page.locator('.connection')).toContainText('Sin conexión');
  await context.route('**/rest/v1/capo_records*',route=>route.fulfill({status:503,json:{message:'unavailable'}}));
  await context.setOffline(false);await expect(page.locator('.connection')).toContainText('No se pudo verificar CAPO',{timeout:20000});
});
test('Administrador conserva navegación, catálogos e importación Excel de 1.3',async({page,context})=>{
  const m=await mock(context);await page.goto('/');await login(page);
  for(const name of ['Inicio','Iniciar control','Auditorías en curso','Cronograma e historial','Informes','Configuración','Copias de seguridad'])await expect(page.getByRole('button',{name,exact:true}).first()).toBeVisible();
  await page.getByRole('button',{name:'Configuración',exact:true}).click();
  await page.getByRole('button',{name:'Agregar',exact:true}).click();
  await page.getByLabel('Nombre *',{exact:true}).fill('ACEPTACIÓN · Sucursal de paridad');
  await page.getByRole('button',{name:'Guardar',exact:true}).click();
  await expect(page.locator('#main')).toContainText('ACEPTACIÓN · Sucursal de paridad');
  await page.getByRole('button',{name:'Sectores',exact:true}).click();
  await page.getByRole('button',{name:'Agregar',exact:true}).click();
  await page.getByLabel('Nombre *',{exact:true}).fill('ACEPTACIÓN · Sector de paridad');
  await page.getByRole('button',{name:'Guardar',exact:true}).click();
  await page.getByRole('button',{name:'Puntos de control',exact:true}).click();
  const workbook=new ExcelJS.Workbook(),sheet=workbook.addWorksheet('Checklist');
  sheet.addRows([['Sector','Control','Descripción'],['ACEPTACIÓN · Sector Excel','Control Excel','Descripción conservada']]);
  await page.locator('#checklist-file').setInputFiles({name:'ficticio.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(await workbook.xlsx.writeBuffer())});
  await expect(page.getByRole('dialog')).toContainText('Control Excel',{timeout:15000});
  await page.getByRole('button',{name:'Confirmar importación',exact:true}).click();
  await expect(page.locator('#main tbody')).toContainText('Control Excel');
  await expect.poll(()=>m.records.filter(r=>r.kind==='control').length).toBe(1);
  await page.getByRole('button',{name:'Copias de seguridad',exact:true}).click();
  for(const label of ['Descargar respaldo JSON','Instalar aplicación','Buscar actualizaciones'])await expect(page.getByRole('button',{name:label,exact:true})).toBeAttached();
  await page.reload();await expect(page.getByRole('heading',{name:'Cada control cuenta.'})).toBeVisible();
  expect(m.records.some(r=>r.kind==='sector'&&r.payload.name==='ACEPTACIÓN · Sector de paridad')).toBe(true);
});
test('Auditor móvil firma y finaliza con sincronización durante ambos diálogos, sin perder evidencia',async({page,context})=>{
  await page.setViewportSize({width:393,height:851});
  const m=await mock(context,'auditor'),d=cleanData();
  const branch=crypto.randomUUID(),sector=crypto.randomUUID(),control=crypto.randomUUID();
  d.branches=[{id:branch,name:'ACEPTACIÓN · Sucursal',active:true}];
  d.sectors=[{id:sector,name:'Sector ficticio',active:true,order:0}];
  d.controls=[{id:control,sectorId:sector,name:'Control ficticio',active:true,order:0,branchIds:[]}];
  const audit=createAudit(d,{branchId:branch,date:'2026-12-13',startTime:'13:00',auditor:'ACEPTACIÓN',responsible:'Encargado',general:'Borrador conservado'});
  audit.items[0].observation='Evidencia de prueba';audit.items[0].status='observed';
  d.audits=[audit];
  m.records.push(...recordsOf(d).map(r=>({...r,revision:1,created_by:user})));
  m.branchAccess.push({branch_id:branch,can_audit:true,can_report:true});
  await page.goto('/');await login(page);
  await page.getByRole('button',{name:'Abrir menú',exact:true}).click();
  await page.getByRole('button',{name:'Auditorías en curso',exact:true}).click();
  await page.getByRole('button',{name:'Continuar auditoría',exact:true}).click();
  const poll=()=>page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await page.getByRole('button',{name:'Firma del encargado',exact:true}).click();
  await page.locator('#signature-name').fill('Encargado de prueba');
  const canvas=page.locator('#signature-pad');await canvas.scrollIntoViewIfNeeded();
  const box=await canvas.boundingBox();
  await page.mouse.move(box.x+20,box.y+25);await page.mouse.down();await page.mouse.move(box.x+85,box.y+60,{steps:10});await page.mouse.up();
  let pull=page.waitForResponse(r=>r.url().includes('/rest/v1/capo_records'));
  await poll();await pull;
  await page.getByRole('button',{name:'Confirmar firma',exact:true}).click();
  await expect(page.locator('#manager-signature-preview img')).toHaveCount(1);
  await page.getByRole('button',{name:'Revisar y finalizar',exact:true}).click();
  pull=page.waitForResponse(r=>r.url().includes('/rest/v1/capo_records'));
  await poll();await pull;
  await page.getByRole('button',{name:'Confirmar finalización',exact:true}).click();
  await expect(page.locator('#save-state')).toHaveText('Guardado en este dispositivo');
  await expect.poll(()=>m.records.find(r=>r.kind==='audit').payload.status).toBe('completed');
  expect(m.records.find(r=>r.kind==='audit').payload.managerSignature.name).toBe('Encargado de prueba');
  expect(m.records.find(r=>r.kind==='audit').payload.items[0].observation).toBe('Evidencia de prueba');
  await page.reload();await expect(page.getByRole('heading',{name:'Cada control cuenta.'})).toBeVisible();
  await expect(page.locator('#toast')).not.toContainText('Otra ventana');
});

test('firmas de Caja y Salón no se pisan entre sectores ni auditorías y Resolución no repite el Libro de actas',async({page,context})=>{
 await page.setViewportSize({width:393,height:851});const m=await mock(context,'auditor'),d=cleanData();
 d.branches=[{id:crypto.randomUUID(),name:'ACEPTACIÓN · Firma por sector',active:true}];d.sectors=['Caja','Salón'].map((name,order)=>({id:crypto.randomUUID(),name,order,active:true}));d.controls=d.sectors.map(x=>({id:crypto.randomUUID(),name:x.name==='Caja'?'Caja de prueba':'Libro de actas',sectorId:x.id,order:0,active:true,branchIds:[]}));
 const make=time=>{const a=createAudit(d,{branchId:d.branches[0].id,date:'2026-12-13',startTime:time,auditor:'Auditor de prueba',responsible:'Encargado',general:''});a.items.forEach(i=>{i.status='observed';i.observation='Observación de prueba';});return a;},a=make('10:00'),b=make('11:00');d.audits=[a,b];
 m.records.push(...recordsOf(d).map(r=>({...r,revision:1,created_by:user})));m.branchAccess.push({branch_id:d.branches[0].id,can_audit:true,can_report:true});
 await page.goto('/');await login(page);
 async function resume(id){await page.getByRole('button',{name:'Abrir menú',exact:true}).click();await page.getByRole('button',{name:'Auditorías en curso',exact:true}).click();await page.locator(`[data-action=resume][data-id="${id}"]`).click();}
 async function sign(sector,name){await page.locator('.sector-tabs [data-action=sector]').filter({hasText:sector}).click();await page.locator('[data-action=sign-sector]').click();await page.locator('#signature-name').fill(name);const canvas=page.locator('#signature-pad');await canvas.scrollIntoViewIfNeeded();const box=await canvas.boundingBox();await page.mouse.move(box.x+10,box.y+15);await page.mouse.down();await page.mouse.move(box.x+90,box.y+50,{steps:8});await page.mouse.up();const pull=page.waitForResponse(r=>r.url().includes('/rest/v1/capo_records'));await page.evaluate(()=>window.dispatchEvent(new Event('online')));await pull;await page.getByRole('button',{name:'Confirmar firma',exact:true}).click();await expect(page.locator('#sector-signature-preview img')).toHaveCount(1);}
 await resume(a.id);await sign('Caja','Firma Caja A');await sign('Salón','Firma Salón A');
 await expect.poll(()=>m.records.find(r=>r.id===a.id)?.payload.sectorSignatures?.length).toBe(2);
 await resume(b.id);await sign('Caja','Firma Caja B');await page.reload();await expect(page.getByRole('heading',{name:'Cada control cuenta.'})).toBeVisible();await resume(a.id);
 await expect(page.locator('#sector-signature-preview')).toContainText('Firma Caja A');await page.locator('.sector-tabs [data-action=sector]').filter({hasText:'Salón'}).click();await expect(page.locator('#sector-signature-preview')).toContainText('Firma Salón A');
 await page.getByRole('button',{name:'Revisar y finalizar',exact:true}).click();await page.getByRole('button',{name:'Confirmar finalización',exact:true}).click();
 await page.locator(`[data-action=detail][data-id="${a.id}"]`).click();const modal=page.getByRole('dialog');await expect(modal.locator('.sector-auditor-signature')).toHaveCount(2);await expect(modal.locator('h4').filter({hasText:'Libro de actas'})).toHaveCount(1);
 const book=modal.locator('.detail-control').filter({hasText:'Libro de actas'});await expect(book.locator('.resolution-actions')).toHaveCount(1);await book.getByRole('button',{name:'Marcar solucionada',exact:true}).click();await expect(page.getByRole('dialog').locator('.sector-auditor-signature')).toHaveCount(2);
 await expect.poll(()=>m.records.find(r=>r.id===a.id).payload.items.find(i=>i.name==='Libro de actas').resolutionEvents?.length).toBe(1);expect(m.records.find(r=>r.id===b.id).payload.sectorSignatures[0].name).toBe('Firma Caja B');
 const downloaded=page.waitForEvent('download');await page.getByRole('dialog').getByRole('button',{name:'Exportar Excel',exact:true}).click();const file=await downloaded,bookFile=new ExcelJS.Workbook();await bookFile.xlsx.load(await (await import('node:fs/promises')).readFile(await file.path()));expect(bookFile.worksheets[0].getImages().length).toBe(2);
});
for (const type of ["invite", "recovery"]) {
  test(`correo predeterminado ${type}: acepta sesión implícita con cliente PKCE`, async ({page,context}) => {
    await mock(context, "auditor");
    await page.goto('/');
    const session = await page.evaluate(async () => (await fetch('https://pvbrrjaceohzievqhqjp.supabase.co/auth/v1/token?grant_type=password', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:'synthetic-password'})})).json());
    const fragment = new URLSearchParams({access_token:session.access_token,refresh_token:session.refresh_token,type,token_type:'bearer',expires_in:'3600'});
    await page.goto('about:blank');
    await page.goto('/#'+fragment);
    await expect(page.getByRole('heading',{name:'Establecer contraseña'})).toBeVisible();
    await expect(page).not.toHaveURL(/access_token|refresh_token/);
    await page.getByLabel('Contraseña nueva').fill('synthetic-new-password-123');
    await page.getByRole('button',{name:'Guardar contraseña'}).click();
    await expect(page.getByRole('heading',{name:'Cada control cuenta.'})).toBeVisible();
  });
  test(`enlace ${type}: contraseña nueva, token retirado y sesión autorizada`, async ({page,context}) => {
    await mock(context, "auditor");
    await page.goto(`/#token_hash=synthetic-single-use&type=${type}`);
    await expect(page.getByRole('heading',{name:'Establecer contraseña'})).toBeVisible();
    await expect(page).not.toHaveURL(/token_hash/);
    await page.getByLabel('Contraseña nueva').fill('synthetic-new-password-123');
    await page.getByRole('button',{name:'Guardar contraseña'}).click();
    await expect(page.getByRole('heading',{name:'Cada control cuenta.'})).toBeVisible();
  });
}
test('enlace vencido vuelve al acceso sin conservar token en URL', async ({page,context}) => {
  await mock(context);
  await context.route('**/auth/v1/verify', route => route.fulfill({status:403,json:{error_code:'otp_expired',msg:'Expired'}}));
  await page.goto('/#token_hash=synthetic-expired&type=invite');
  await expect(page.locator('#capo-login')).toBeVisible();
  await expect(page.locator('#auth-status')).toContainText('venció');
  await expect(page).not.toHaveURL(/token_hash/);
});
async function login(page,workspace=true) {
  await page.getByLabel("Correo electrónico").fill("synthetic@example.test");
  await page
    .getByLabel("Contraseña", { exact: true })
    .fill("synthetic-password");
  await page
    .getByRole("button", { name: "Iniciar sesión", exact: true })
    .click();
  if(workspace)await expect(
    page.getByRole("heading", { name: "Cada control cuenta." }),
  ).toBeVisible();
}
test("acceso privado, recuperación, sesión persistente y separación de la DEMO", async ({
  page,
  context,
}, info) => {
  const m = await mock(context);
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "CAPO Auditorías", exact: true }),
  ).toBeVisible();
  await page.getByLabel("Correo electrónico").fill("synthetic@example.test");
  await expect(page.getByText('Si olvidaste tu contraseña, contactá al administrador',{exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Recuperar contraseña'})).toHaveCount(0);
  await page.getByLabel("Contraseña", { exact: true }).fill("wrong");
  await page
    .getByRole("button", { name: "Iniciar sesión", exact: true })
    .click();
  await expect(page.locator("#auth-status")).toContainText("credenciales");
  await login(page);
  await expect(page.locator("#capo-cloud")).toContainText("Cuenta sintética");
  const local = await page.evaluate(async () => {
    const { AccountStore } = await import("/src/multiuser/local.js");
    const { PROJECT_REF } = await import("/src/multiuser/model.js");
    const store = new AccountStore(
      PROJECT_REF,
      "10000000-0000-4000-8000-000000000001",
      null,
    );
    const value = await store.read();
    store.lock();
    return value;
  });
  expect(local.controls).toEqual([]);
  expect(local.sectors).toEqual([]);
  expect(local.branches).toEqual([]);
  expect(local.audits).toEqual([]);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Cada control cuenta." }),
  ).toBeVisible();
  const databases = await page.evaluate(() => indexedDB.databases());
  expect(databases.map((d) => d.name)).not.toContain("capo-auditorias-demo");
  expect(m.outbound).toEqual([]);
  await page.locator("#capo-cloud summary").click();
  await page
    .getByRole("button", { name: "Recuperar cambios pendientes", exact: true })
    .click();
  const pendingDownload = page.waitForEvent("download");
  await page
    .getByRole("button", {
      name: "Descargar copia de recuperación",
      exact: true,
    })
    .click();
  const recoveryFile = await pendingDownload;
  const recovery = JSON.parse(
    await (
      await import("node:fs/promises")
    ).readFile(await recoveryFile.path(), "utf8"),
  );
  expect(recovery.format).toBe("capo-account-recovery");
  expect(recovery.userId).toBe(user);
  expect(recovery.workspace.pending).toEqual([]);
  expect(recovery.workspace.profile).toBeUndefined();
  expect(JSON.stringify(recovery)).not.toContain("synthetic-refresh");
  await page.screenshot({ path: info.outputPath("recuperacion-cuenta.png") });
  await page
    .locator("#capo-recovery-file")
    .setInputFiles({
      name: "recuperacion.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(recovery)),
    });
  page.once("dialog", (d) => d.accept());
  const previousCopy = page.waitForEvent("download");
  await Promise.all([
    page.waitForEvent("load"),
    page
      .getByRole("button", { name: "Validar y restaurar", exact: true })
      .click(),
  ]);
  expect((await previousCopy).suggestedFilename()).toBe(
    "CAPO-recuperacion-cuenta.json",
  );
  await expect(
    page.getByRole("heading", { name: "Cada control cuenta." }),
  ).toBeVisible();
  await page.locator("#capo-cloud summary").click();
  await page
    .getByRole("button", { name: "Cerrar sesión", exact: true })
    .click();
  await expect(page.locator("#capo-login")).toBeVisible();
});
test("Dirección tiene navegación de lectura y no puede abrir configuración mediante el hash", async ({
  page,
  context,
}) => {
  await mock(context, "direction");
  await page.goto("/");
  await login(page);
  await expect(
    page.getByRole("button", { name: "Iniciar control", exact: true }),
  ).toBeHidden();
  await expect(
    page.getByRole("button", { name: "Configuración", exact: true }),
  ).toBeHidden();
  await page.evaluate(() => (location.hash = "settings"));
  await expect(
    page.getByRole("heading", { name: "Cada control cuenta." }),
  ).toBeVisible();
  await expect(page.locator("#capo-users")).toHaveCount(0);
});

for(const width of [1440,393])test(`catálogos ${width}px: búsqueda estados advertencia CAS y baja conserva históricos`,async({page,context})=>{
 await page.setViewportSize({width,height:900});const m=await mock(context),d=cleanData(),branch=crypto.randomUUID(),sector=crypto.randomUUID(),control=crypto.randomUUID();d.branches=[{id:branch,name:'Sucursal Córdoba',code:'C01',active:true}];d.sectors=[{id:sector,name:'Salón',active:true,order:0}];d.controls=[{id:control,name:'Control local',sectorId:sector,branchIds:[],active:true,order:0}];d.audits=[createAudit(d,{branchId:branch,date:'2026-12-13',startTime:'10:00',auditor:'Histórico'})];m.records.push(...recordsOf(d).map(r=>({...r,revision:1,created_by:user})));const original=JSON.stringify(m.records.find(r=>r.kind==='audit'));
 await page.goto('/');await login(page);if(width===393)await page.getByRole('button',{name:'Abrir menú',exact:true}).click();await page.getByRole('button',{name:'Configuración',exact:true}).click();
 for(const [tab,name,term] of [['controls','Puntos de control','local'],['sectors','Sectores','salon'],['branches','Sucursales','cordoba c01']]){
  await page.locator(`[data-action=config-tab][data-id="${tab}"]`).click();await expect(page.getByLabel('Estado del catálogo')).toHaveValue('active');await page.getByLabel('Buscar en configuración').fill(term);await expect(page.locator('#catalog-list tbody tr')).toHaveCount(1);await page.locator('#catalog-list [data-action=config-delete]').click();await expect(page.getByRole('dialog')).toContainText('1 auditoría(s) en curso');await page.getByRole('button',{name:'Cancelar',exact:true}).click();await expect(page.locator('#catalog-list tbody tr')).toHaveCount(1);
  await page.locator('#catalog-list [data-action=config-delete]').click();await expect(page.getByRole('dialog')).toBeVisible();if(tab==='controls'){m.records.find(r=>r.kind==='control').revision++;await page.getByRole('button',{name:'Confirmar eliminación',exact:true}).click();await expect(page.locator('#toast')).toContainText('estado compartido cambió');}
  await page.getByRole('button',{name:'Confirmar eliminación',exact:true}).click();await expect(page.getByRole('dialog')).not.toBeVisible();await expect(page.locator('#catalog-list tbody tr')).toHaveCount(0);await page.getByLabel('Estado del catálogo').selectOption('deleted');await expect(page.locator('#catalog-list')).toContainText('Referencia histórica conservada');await expect(page.locator('#catalog-list button')).toHaveCount(0);await page.getByLabel('Estado del catálogo').selectOption('all');await expect(page.locator('#catalog-list tbody tr')).toHaveCount(1);
 }
 expect(JSON.stringify(m.records.find(r=>r.kind==='audit'))).toBe(original);
});
for(const role of ['admin','auditor','direction'])test(`navegación móvil ${role}: acciones rechazadas no bloquean menú ni dañan datos`,async({page,context})=>{
 await page.setViewportSize({width:393,height:851});const m=await mock(context,role),d=cleanData(),branch=crypto.randomUUID();d.branches=[{id:branch,name:'Sucursal local',active:true}];const own=createAudit(d,{branchId:branch,date:'2026-12-13',startTime:'10:00',auditor:'Propio'}),other=createAudit(d,{branchId:branch,date:'2026-12-13',startTime:'11:00',auditor:'Ajeno'});d.audits=[own,other];m.branchAccess.push({branch_id:branch,can_audit:true,can_report:true});m.records.push(...recordsOf(d).map(r=>({...r,revision:1,created_by:r.id===other.id?'10000000-0000-4000-8000-000000000099':user})));
 await page.goto('/');await login(page);
 async function nav(name){await page.getByRole('button',{name:'Abrir menú',exact:true}).click();await page.locator('#sidebar').getByRole('button',{name,exact:true}).click();}
 if(role!=='direction'){await nav('Auditorías en curso');await expect(page.locator('[data-action=delete-draft]')).toHaveCount(role==='admin'?2:0);await expect(page.locator('[data-action=resume]')).toHaveCount(role==='admin'?2:1);}
 if(role==='admin'){
  await page.locator(`[data-action=delete-draft][data-id="${other.id}"]`).click();await page.getByRole('dialog').getByRole('button',{name:'Eliminar borrador',exact:true}).click();await expect.poll(()=>m.records.find(r=>r.id===other.id).deleted).toBe(true);
 }else{
  await page.evaluate(id=>{const b=document.createElement('button');b.dataset.action='confirm-delete';b.dataset.id=id;b.id='forbidden-test';b.textContent='Operación no autorizada simulada';document.body.append(b);},own.id);await page.locator('#forbidden-test').click();await expect(page.locator('#toast')).toContainText('Administrador');expect(m.records.find(r=>r.id===own.id).deleted).not.toBe(true);
 }
 for(const name of ['Inicio','Cronograma e historial','Informes','Copias de seguridad']){await nav(name);await expect(page.locator('#main')).toBeVisible();await expect(page.locator('#sidebar')).not.toHaveClass(/open/);}
 if(role==='auditor'){
  await nav('Auditorías en curso');await page.locator(`[data-action=resume][data-id="${own.id}"]`).click();
  await page.evaluate(async({user,id})=>{const db=await new Promise(resolve=>{const r=indexedDB.open('capo-v2-pvbrrjaceohzievqhqjp-'+user,1);r.onsuccess=()=>resolve(r.result);});await new Promise(resolve=>{const tx=db.transaction('vault','readwrite'),s=tx.objectStore('vault'),r=s.get('workspace');r.onsuccess=()=>{const v=r.result;v.base['audit:'+id].created_by='10000000-0000-4000-8000-000000000099';s.put(v,'workspace');};tx.oncomplete=resolve;});db.close();},{user,id:own.id});
  await page.locator('[data-audit-field=general]').fill('Edición con permiso revocado');await expect(page.locator('#toast')).toContainText('No tenés permiso');await nav('Inicio');await expect(page.getByRole('heading',{name:'Cada control cuenta.'})).toBeVisible();await nav('Iniciar control');await expect(page.locator('#new-audit')).toBeVisible();
 }
});
