import test from 'node:test';
import assert from 'node:assert/strict';
import {makeAdminHandler} from '../supabase/functions/capo-admin/handler.js';
const admin='10000000-0000-4000-8000-000000000001',other='10000000-0000-4000-8000-000000000002',branch='20000000-0000-4000-8000-000000000001';
const origin='https://capo.example.test',url='https://pvbrrjaceohzievqhqjp.supabase.co';
function fixture(role='admin',expired=false,temporary=role!=='admin',options={}){
 const calls=[],members=[{user_id:admin,display_name:'Administrador Prueba',role,active:true},{user_id:other,display_name:'Auditor Prueba',role:'auditor',active:true}];
 const tables={capo_members:members,capo_branch_access:[],capo_records:[{kind:'branch',id:branch,deleted:false}]};
 const caller={auth:{signInWithPassword:async args=>{calls.push({name:'proof',args});return args.password==='incorrect'?{error:{status:400},data:{user:null}}:{data:{user:{id:admin}}};},signOut:async()=>({error:null}),getUser:async()=>({data:{user:{id:admin,email:'owner@example.test'}},error:null})},from:table=>{
  let rows=tables[table];const q={select:()=>q,eq:(k,v)=>{rows=rows.filter(r=>r[k]===v);return q;},order:()=>q,range:(a,b)=>{rows=rows.slice(a,b+1);return q;},single:async()=>({data:rows[0]||null,error:rows.length===1?null:{code:'missing'}}),then:(resolve,reject)=>Promise.resolve({data:rows,error:null}).then(resolve,reject)};return q;
 },rpc:async(name,args)=>{calls.push({name,args});return name==='capo_access_state'?{data:{required:temporary,expired,version:1,session_id:admin}}:{data:null};}};
 const server={auth:{admin:{
  createUser:async args=>{calls.push({name:'create',args});return options.createError?{error:options.createError,data:{user:null}}:{data:{user:{id:other}}};},
  updateUserById:async(target,args)=>{calls.push({name:'update',target,args});return {data:{user:{id:target}}};},
  getUserById:async id=>({data:{user:{id,email:'synthetic@example.test',user_metadata:{first_name:'Nombre',last_name:'Apellido'}}}}),
 }},rpc:async(name,args)=>{calls.push({name:args.operation,args});return {data:args.operation==='inventory'?[{user_id:other,required:true,expires_at:'2099-01-01T00:00:00Z'}]:{required:true,expires_at:'2099-01-01T00:00:00Z',version:1,fingerprint:'a'.repeat(64)}};}};
 const handler=makeAdminHandler({getEnv:k=>({CAPO_ALLOWED_ORIGIN:origin,CAPO_APP_URL:origin+'/capo/',SUPABASE_URL:url,SUPABASE_ANON_KEY:'public',SUPABASE_SERVICE_ROLE_KEY:'secret-only'})[k],createClient:(_,key)=>key==='secret-only'?server:caller});
 if(options.inactive)members[1].active=false;
 if(options.deleted)members[1].deleted_at='2026-12-13T20:00:00Z';
 return {calls,handler};
}
const request=body=>new Request(origin+'/capo-admin',{method:'POST',headers:{Origin:origin,Authorization:'Bearer synthetic','Content-Type':'application/json'},body:JSON.stringify(body)});
const create={action:'create',first_name:'Nombre',last_name:'Apellido',email:'personal@example.org',role:'auditor',active:true,branches:[{branch_id:branch,can_audit:true,can_report:true}]};

test('acceso global explícito se valida y se guarda en RPC protegido; Dirección no puede auditar',async()=>{
 const f=fixture();assert.equal((await f.handler(request({...create,action:'update',target:other,all_branches:true,all_can_audit:true,all_can_report:false}))).status,200);
 assert.deepEqual(f.calls.find(c=>c.name==='capo_set_member_access').args,{target:other,display:'Nombre Apellido',member_role:'auditor',enabled:true,branches:create.branches,all_branches:true,all_can_audit:true,all_can_report:false});
 const d=fixture();assert.equal((await d.handler(request({...create,role:'direction',all_branches:true,all_can_audit:true,all_can_report:true}))).status,200);assert.equal(d.calls.find(c=>c.name==='capo_set_member_access').args.all_can_audit,false);
 const invalid=fixture();assert.equal((await invalid.handler(request({...create,all_branches:'true'}))).status,400);assert.equal(invalid.calls.length,0);
});
test('altas manuales: secreto generado en servidor, cambio requerido antes de permisos y respuesta no cacheable',async()=>{
 const f=fixture(),r=await f.handler(request(create)),value=await r.json();assert.equal(r.status,200);assert.equal(r.headers.get('Cache-Control'),'no-store');assert.match(value.temporary_password,/^[0-9a-f]{48}$/);
 assert.ok(f.calls.findIndex(c=>c.name==='issue')<f.calls.findIndex(c=>c.name==='capo_set_member'));
 assert.equal(f.calls.find(c=>c.name==='create').args.user_metadata.first_name,'Nombre');
 assert.equal(f.calls.find(c=>c.name==='issue').args.fingerprint.length,64);
 assert.ok(!JSON.stringify(f.calls.find(c=>c.name==='issue')).includes(value.temporary_password));
});
test('roles ajenos y cambios propios se rechazan antes de mutar Auth',async()=>{
 for(const role of ['auditor','direction']){const f=fixture(role);for(const action of ['list','create','reset-password','delete'])assert.equal((await f.handler(request({...create,action,target:other}))).status,403);assert.equal(f.calls.length,0);}
 const f=fixture();assert.equal((await f.handler(request({...create,action:'reset-password',target:admin}))).status,403);assert.equal(f.calls.length,0);
});
test('listado devuelve estado y correo, nunca contraseñas o huellas temporales',async()=>{
 const f=fixture(),r=await f.handler(request({action:'list'})),body=await r.json();assert.equal(r.status,200);assert.equal(body.users.length,2);assert.equal(body.users[1].status,'Cambio de contraseña pendiente');assert.ok(!JSON.stringify(body).includes('fingerprint'));assert.ok(!JSON.stringify(body).includes('temporary_password'));
});
test('permisos se validan antes del alta; Dirección nunca recibe can_audit',async()=>{
 const invalid=fixture();assert.equal((await invalid.handler(request({...create,branches:[{...create.branches[0],branch_id:other}]}))).status,400);assert.equal(invalid.calls.length,0);
 const direction=fixture();assert.equal((await direction.handler(request({...create,role:'direction'}))).status,200);assert.equal(direction.calls.find(c=>c.name==='capo_set_member').args.branches[0].can_audit,false);
});
test('rotación bloquea sesiones antes de cambiar contraseña; cambio propio vencido se rechaza',async()=>{
 const f=fixture(),r=await f.handler(request({action:'reset-password',target:other}));assert.equal(r.status,200);assert.ok(f.calls.findIndex(c=>c.name==='issue')<f.calls.findIndex(c=>c.name==='update'));
 const expired=fixture('auditor',true);assert.equal((await expired.handler(request({action:'complete-password',password:'new-synthetic-password'}))).status,403);assert.equal(expired.calls.filter(c=>c.name==='update').length,0);
});

test('cambiar contraseña propia: todos los roles verifican contraseña actual y no pueden cambiar otra cuenta',async()=>{
 for(const role of ['admin','auditor','direction']){
  const f=fixture(role,false,false);
  const r=await f.handler(request({action:'change-password',target:other,current_password:'current-synthetic-password',password:'new-synthetic-password'}));
  assert.equal(r.status,200);assert.equal(f.calls.find(c=>c.name==='update').target,admin);
  assert.equal(f.calls.find(c=>c.name==='proof').args.email,'owner@example.test');
  const bad=fixture(role,false,false);assert.equal((await bad.handler(request({action:'change-password',current_password:'incorrect',password:'new-synthetic-password'}))).status,403);assert.equal(bad.calls.filter(c=>c.name==='update').length,0);
 }
});

test('contraseñas personales: acepta seis caracteres sin composición y rechaza cinco en ambos flujos',async()=>{
 for(const action of ['complete-password','change-password']){
  for(const password of ['abcdef','123456','ABCDEF']){
   const f=fixture('auditor',false,action==='complete-password');
   const r=await f.handler(request({action,password,current_password:'previous-password'}));
   assert.equal(r.status,200);assert.equal(f.calls.find(c=>c.name==='update').args.password,password);
  }
  for(const password of ['', 'abcde','a'.repeat(129)]){
   const f=fixture('auditor',false,action==='complete-password');
   assert.equal((await f.handler(request({action,password,current_password:'previous-password'}))).status,400);
   assert.equal(f.calls.filter(c=>c.name==='update').length,0);
  }
 }
 const temporary=fixture('auditor',false,true);
 assert.equal((await temporary.handler(request({action:'change-password',password:'abcdef',current_password:'previous-password'}))).status,403);
 assert.equal(temporary.calls.filter(c=>c.name==='update').length,0);
});

test('correo existente devuelve conflicto claro sin modificar la identidad o sus permisos',async()=>{
 const f=fixture('admin',false,false,{createError:{code:'email_exists'}});
 const r=await f.handler(request(create)),value=await r.json();assert.equal(r.status,409);assert.equal(value.code,'account_exists');assert.match(value.error,/Restablecer contraseña/);
 assert.equal(f.calls.filter(c=>['issue','update','capo_set_member'].includes(c.name)).length,0);
});

test('restablecer exige cuenta activa y solo rota la credencial sin tocar permisos',async()=>{
 const inactive=fixture('admin',false,false,{inactive:true});
 const denied=await inactive.handler(request({action:'reset-password',target:other}));assert.equal(denied.status,400);assert.match((await denied.json()).error,/Cuenta desactivada/);assert.equal(inactive.calls.length,0);
 const f=fixture(),r=await f.handler(request({action:'reset-password',target:other})),value=await r.json();assert.equal(r.status,200);assert.match(value.temporary_password,/^[0-9a-f]{48}$/);
 assert.equal(f.calls.filter(c=>c.name==='capo_set_member').length,0);assert.equal(f.calls.find(c=>c.name==='update').target,other);
 assert.deepEqual(Object.keys(f.calls.find(c=>c.name==='update').args),['password']);
});

test('estado directo: RPC independiente solo recibe el estado y Auth confirma el bloqueo, sin sobrescribir permisos',async()=>{
 const f=fixture();const r=await f.handler(request({action:'set-active',target:other,active:false}));assert.equal(r.status,200);
 assert.deepEqual(f.calls.find(c=>c.name==='capo_set_member_active').args,{target:other,enabled:false});
 assert.deepEqual(f.calls.find(c=>c.name==='update').args,{ban_duration:'876000h'});
 assert.equal(f.calls.filter(c=>c.name==='capo_set_member').length,0);
 for(const role of ['auditor','direction'])assert.equal((await fixture(role).handler(request({action:'set-active',target:other,active:true}))).status,403);
});

test('eliminación exige Administrador, prohíbe la propia cuenta y conserva Auth e identidad',async()=>{
 const own=fixture();assert.equal((await own.handler(request({action:'delete',target:admin}))).status,403);assert.equal(own.calls.length,0);
 const f=fixture();assert.equal((await f.handler(request({action:'delete',target:other}))).status,200);assert.deepEqual(f.calls.find(c=>c.name==='capo_delete_member').args,{target:other});assert.deepEqual(f.calls.find(c=>c.name==='update').args,{ban_duration:'876000h'});assert.equal(f.calls.filter(c=>['create','capo_set_member'].includes(c.name)).length,0);
 for(const action of ['update','reset-password','set-active']){const deleted=fixture('admin',false,false,{deleted:true});assert.equal((await deleted.handler(request({...create,action,target:other}))).status,409);assert.equal(deleted.calls.length,0);}
});

test('producción rechaza altas con dominios .test antes de crear credenciales',async()=>{
 const f=fixture();const r=await f.handler(request({...create,email:'capo.ui.123@example.test'}));assert.equal(r.status,400);assert.equal((await r.json()).code,'test_identity_blocked');assert.equal(f.calls.filter(c=>['create','issue','update','capo_set_member'].includes(c.name)).length,0);
});
