import {expect} from "@playwright/test";
export const user="10000000-0000-4000-8000-000000000001";
export async function mock(context, role = "admin", accountId=user, accountEmail="synthetic@example.test",shared=null) {
  const user=accountId;
  const outbound = [];
  const records = shared?.records||[];
  const branchAccess = shared?.branchAccess||[];
  const files = shared?.files||new Map();
  const profile={ user_id:user,display_name:'Cuenta sintética',role,active:true };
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
      if(req.method()==='POST') {
        let body=req.postDataBuffer(),contentType=req.headers()['content-type'];
        if(contentType.startsWith('multipart/form-data')){
          const form=await new Response(body,{headers:{'content-type':contentType}}).formData();
          const file=[...form.values()].find(v=>typeof v!=='string');
          body=Buffer.from(await file.arrayBuffer());contentType=file.type;
        }
        files.set(url.pathname,{body,contentType});return route.fulfill({status:200,json:{Key:url.pathname}});
      }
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
        profile,
      ];
    else if (url.pathname === "/rest/v1/capo_branch_access") value = branchAccess;
    else if (url.pathname === "/rest/v1/capo_records") value = records.filter(r=>['kind','id'].every(k=>!url.searchParams.has(k)||url.searchParams.get(k)==='eq.'+r[k]));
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
  return { outbound, records, branchAccess, managed, profile, files };
}export async function login(page,workspace=true) {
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
