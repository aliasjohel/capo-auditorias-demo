import test from "node:test";
import assert from "node:assert/strict";
import { IDBFactory } from "fake-indexeddb";
import { AccountStore } from "../src/multiuser/local.js";
import { SyncEngine } from "../src/multiuser/sync.js";
import {
  cleanData,
  keyOf,
  PROJECT_REF,
  validatePublicConfig,
  migrationPreview,
  applyMigration,
} from "../src/multiuser/model.js";
import { mediaWire, hydrateRecord } from "../src/multiuser/media.js";
import {
  signIn,
  recoverPassword,
  newPassword,
  consumeAuthLink,
  offlineSession,
} from "../src/multiuser/auth.js";
const profile = { active: true, role: "admin", user_id: "admin", branches: [] };
async function device(user = "admin", p = profile) {
  globalThis.indexedDB = new IDBFactory();
  const s = new AccountStore(PROJECT_REF, user, p);
  await s.open();
  return s;
}
function server() {
  const records = new Map(),
    receipts = new Map(),
    files = new Map();
  return {
    records,
    files,
    async profile() {
      return profile;
    },
    async commit(r) {
      if (receipts.has(r.operation_id)) return receipts.get(r.operation_id);
      const before = records.get(keyOf(r));
      if ((before?.revision || 0) !== r.expected_revision)
        return { conflict: true, record: before };
      const record = {
        kind: r.kind,
        id: r.id,
        branch_id: r.branch_id,
        payload: structuredClone(r.payload),
        revision: (before?.revision || 0) + 1,
        deleted: !!r.deleted,
      };
      records.set(keyOf(r), record);
      const result = { conflict: false, record };
      receipts.set(r.operation_id, result);
      return result;
    },
    async upload(path, blob) {
      files.set(path, blob);
    },
    async pull() {
      return Promise.all(
        [...records.values()].map((r) =>
          hydrateRecord(r, (path) => files.get(path)),
        ),
      );
    },
    subscribe() {
      return () => {};
    },
  };
}
const opts = { online: () => true };
test('Realtime durante firma/finalización no equivale a otra ventana y conserva registros recibidos', async () => {
  const store = await device();
  const branch = {kind:'branch',id:crypto.randomUUID(),payload:{id:'branch',name:'Sucursal'},revision:1};
  branch.payload.id=branch.id;
  const audit = {kind:'audit',id:crypto.randomUUID(),branch_id:branch.id,payload:{id:'',branchId:branch.id,status:'draft',items:[],general:'Borrador pendiente'},revision:1};
  audit.payload.id=audit.id;
  await store.reconcile([branch,audit]);
  store.hold=keyOf(audit);
  const editing=await store.read();
  const extra={kind:'sector',id:crypto.randomUUID(),payload:{id:'',name:'Nuevo sector remoto'},revision:1};extra.payload.id=extra.id;
  await store.reconcile([branch,audit,extra]);
  editing.audits[0].managerSignature={data:'data:image/png;base64,c3ludGhldGlj',name:'Encargado de prueba',signedAt:new Date().toISOString()};
  editing.token=await store.write(editing,editing.token);
  assert.equal((await store.read()).sectors.length,1);
  await store.reconcile([branch,audit,extra]);
  editing.audits[0].status='completed';
  await store.write(editing,editing.token);
  const value=await store.get();
  assert.equal(value.data.audits[0].status,'completed');
  assert.ok(value.data.audits[0].managerSignature);
  assert.equal(value.data.sectors[0].id,extra.id);
  assert.equal(value.pending.length,1);
  assert.equal(value.pending[0].expected_revision,1);
  store.lock();
});

test('dos ventanas con edición real del mismo registro siguen rechazando la versión obsoleta', async () => {
  const first=await device();
  let data=await first.read();data.branches=[{id:crypto.randomUUID(),name:'Inicial'}];await first.write(data,data.token);
  const second=new AccountStore(PROJECT_REF,'admin',profile);
  const a=await first.read(),b=await second.read();
  a.branches[0].name='Edición de primera ventana';await first.write(a,a.token);
  b.branches[0].name='No sobrescribir';
  await assert.rejects(second.write(b,b.token),/Otra ventana/);
  assert.equal((await first.read()).branches[0].name,a.branches[0].name);
  assert.equal((await first.get()).pending.length,1);
  first.lock();second.lock();
});
test("cambios retenidos por permisos no bloquean otros controles autorizados", async () => {
  const remote = server(),
    store = await device();
  let d = await store.read();
  const allowed = crypto.randomUUID(),
    revoked = crypto.randomUUID();
  d.branches = [
    { id: allowed, name: "Autorizada" },
    { id: revoked, name: "Revocada" },
  ];
  await store.write(d, d.token);
  const engine = new SyncEngine(store, remote, opts);
  await engine.run();
  d = await store.read();
  const first = crypto.randomUUID(),
    second = crypto.randomUUID();
  d.audits = [
    { id: first, branchId: allowed, status: "draft", items: [] },
    { id: second, branchId: revoked, status: "draft", items: [] },
  ];
  await store.write(d, d.token);
  remote.profile = async () => ({
    ...profile,
    role: "auditor",
    branches: [{ branch_id: allowed, can_audit: true, can_report: true }],
  });
  const pull = remote.pull.bind(remote);
  remote.pull = async () =>
    (await pull()).filter((r) =>
      r.kind === "branch"
        ? r.id === allowed
        : r.kind === "audit"
          ? r.branch_id === allowed
          : true,
    );
  let status;
  engine.onStatus = (s) => (status = s);
  await engine.run();
  assert.ok(remote.records.has("audit:" + first));
  assert.ok(!remote.records.has("audit:" + second));
  assert.equal((await store.get()).pending.length, 1);
  assert.match(status.error, /retenido/);
  assert.equal((await store.read()).audits.length, 1);
  await engine.stop();
  store.lock();
});
test("el conflicto guarda también los originales de la versión remota antes de ofrecer su recuperación", async () => {
  const remote = server(),
    store = await device();
  const id = crypto.randomUUID();
  let d = await store.read();
  d.branches = [{ id, name: "Local" }];
  await store.write(d, d.token);
  remote.records.set("branch:" + id, {
    kind: "branch",
    id,
    branch_id: null,
    payload: { id, name: "Remota" },
    revision: 3,
  });
  let hydrated = false;
  remote.hydrate = async (record) => {
    hydrated = true;
    return {
      ...record,
      payload: { ...record.payload, originalVerified: true },
    };
  };
  const engine = new SyncEngine(store, remote, opts);
  await engine.run();
  assert.equal(hydrated, true);
  assert.equal(
    (await store.get()).conflicts[0].remote.payload.originalVerified,
    true,
  );
  await engine.stop();
  store.lock();
});
test("cuenta aislada, instalación vacía, CAS entre ventanas y cierre sin borrar pendientes", async () => {
  const a = await device();
  assert.deepEqual(await a.read(), cleanData());
  let d = await a.read();
  d.branches.push({ id: crypto.randomUUID(), name: "Sintética" });
  await a.write(d, d.token);
  const before = await a.get();
  assert.equal(before.pending.length, 1);
  a.lock();
  await assert.rejects(a.read());
  const reopened = new AccountStore(PROJECT_REF, "admin", profile);
  assert.equal((await reopened.get()).pending.length, 1);
  const b = new AccountStore(PROJECT_REF, "other", profile);
  assert.deepEqual(await b.read(), cleanData());
  const stale = await reopened.read(),
    fresh = structuredClone(stale);
  fresh.branches[0].name = "Cambio A";
  await reopened.write(fresh, stale.token);
  await assert.rejects(reopened.write(stale, stale.token));
  reopened.lock();
  b.lock();
});
test("Dirección no escribe ni escala permisos locales", async () => {
  const store = await device("direction", {
    active: true,
    role: "direction",
    branches: [],
  });
  const d = await store.read();
  d.branches.push({ id: crypto.randomUUID(), name: "Intento" });
  await assert.rejects(store.write(d, d.token));
  assert.equal((await store.get()).pending.length, 0);
  store.lock();
});
test("dos dispositivos: recuperación, cambios simultáneos, sin duplicados y conflicto explícito", async () => {
  const remote = server(),
    a = await device(),
    b = await device();
  let da = await a.read();
  const id = crypto.randomUUID();
  da.branches.push({ id, name: "Inicial" });
  await a.write(da, da.token);
  const ea = new SyncEngine(a, remote, opts),
    eb = new SyncEngine(b, remote, opts);
  await ea.run();
  await eb.run();
  assert.equal((await b.read()).branches[0].name, "Inicial");
  da = await a.read();
  da.branches[0].name = "Dispositivo A";
  await a.write(da, da.token);
  const db = await b.read();
  db.branches[0].name = "Dispositivo B";
  await b.write(db, db.token);
  await ea.run();
  await eb.run();
  const v = await b.get();
  assert.equal(v.conflicts.length, 1);
  assert.equal(v.data.branches[0].name, "Dispositivo B");
  assert.equal(remote.records.size, 1);
  await b.resolve(v.conflicts[0].operation.operation_id, "local");
  await eb.run();
  await ea.run();
  assert.equal((await a.read()).branches[0].name, "Dispositivo B");
  assert.equal((await b.get()).pending.length, 0);
  assert.equal((await b.get()).resolutions.length, 1);
  await Promise.all([ea.stop(), eb.stop()]);
  a.lock();
  b.lock();
});
test("corte de red y respuesta perdida: reintento idempotente conserva fotos, video y firma originales", async () => {
  const remote = server(),
    store = await device();
  let connected = false;
  const engine = new SyncEngine(store, remote, { online: () => connected });
  let d = await store.read();
  const branch = crypto.randomUUID(),
    id = crypto.randomUUID();
  d.branches.push({ id: branch, name: "A" });
  await store.write(d, d.token);
  await engine.run();
  assert.equal((await store.get()).pending.length, 1);
  connected = true;
  await engine.run();
  d = await store.read();
  const data = "data:video/webm;base64,AQIDBA==";
  d.audits.push({
    id,
    branchId: branch,
    status: "draft",
    items: [
      {
        photos: [{ data: "data:image/png;base64,AQID" }],
        videos: [{ data, duration: 2 }],
      },
    ],
    managerSignature: { data: "data:image/png;base64,AQID" },
  });
  await store.write(d, d.token);
  const commit = remote.commit;
  let lost = true;
  remote.commit = async (r) => {
    const result = await commit(r);
    if (
      lost &&
      r.kind === "audit" &&
      r.payload.status === "draft" &&
      !r.payload.mediaPending
    ) {
      lost = false;
      throw Error("Respuesta perdida");
    }
    return result;
  };
  await engine.run();
  assert.equal((await store.get()).pending.length, 1);
  await engine.run();
  assert.equal((await store.get()).pending.length, 0);
  assert.equal((await store.read()).audits[0].items[0].videos[0].data, data);
  assert.equal(remote.files.size, 2);
  assert.equal(remote.records.get("audit:" + id).revision, 2);
  await engine.stop();
  store.lock();
});
test("evidencia alterada se rechaza; importación seleccionada previene duplicados y no toma DEMO automáticamente", async () => {
  const id = crypto.randomUUID(),
    r = {
      kind: "audit",
      id,
      payload: {
        items: [{ videos: [{ data: "data:video/webm;base64,AQID" }] }],
      },
    };
  const wire = await mediaWire(r);
  await assert.rejects(
    hydrateRecord(wire.record, () => new Blob(["incorrecto"])),
  );
  const target = cleanData(),
    source = cleanData();
  source.branches = [
    { id: crypto.randomUUID(), name: "Elegir explícitamente" },
  ];
  const preview = migrationPreview(source, target);
  assert.ok(preview.every((r) => !r.selected));
  await assert.rejects(async () => applyMigration(target, preview, [], false));
  const next = applyMigration(target, preview, [keyOf(preview[0])], true);
  assert.equal(
    applyMigration(next, preview, [keyOf(preview[0])], true).branches.length,
    1,
  );
  assert.throws(() =>
    validatePublicConfig({
      projectRef: "otro",
      url: "https://otro.supabase.co",
      publishableKey: "sb_publishable_test",
    }),
  );
  assert.throws(() =>
    validatePublicConfig({
      projectRef: PROJECT_REF,
      url: `https://${PROJECT_REF}.supabase.co`,
      publishableKey: "sb_secret_no",
    }),
  );
});
test('Auth: mensajes diferenciados sin consultar identidades públicas ni revelar errores internos',async()=>{
 for(const [error,expected] of [[{code:'user_banned'},/Cuenta desactivada/],[{status:429},/Demasiados intentos/],[{code:'invalid_credentials'},/última contraseña temporal/],[{code:'email_not_confirmed'},/no está confirmado/]]){
  await assert.rejects(signIn({auth:{signInWithPassword:async()=>({error})}},'persona@example.test','synthetic'),expected);
 }
});

test("Auth: credenciales y recuperación vía proveedor; sin registrar cuentas ni almacenar contraseñas", async () => {
  const calls = [];
  const client = {
    auth: {
      async signInWithPassword(input) {
        calls.push(input);
        return { data: { session: { user: { id: "u" } } } };
      },
      async resetPasswordForEmail(email, options) {
        calls.push({ email, options });
        return {};
      },
      async updateUser(value) {
        calls.push(value);
        return {};
      },
    },
  };
  assert.equal(
    (await signIn(client, " a@example.test ", "secret")).user.id,
    "u",
  );
  await recoverPassword(client, " a@example.test ", "https://example.test/");
  await assert.rejects(newPassword(client, "corta"));
  await newPassword(client, "abcdef");
  assert.equal(calls.length, 3);
  assert.equal(calls[0].email, "a@example.test");
  await assert.rejects(
    signIn(
      {
        auth: {
          signInWithPassword: async () => ({
            error: { message: "detalle técnico" },
          }),
        },
      },
      "a",
      "b",
    ),
    /credenciales/,
  );
});

test("ráfagas offline se compactan, pero una operación reclamada permanece inmutable", async () => {
  const store = await device();
  let d = await store.read();
  const id = crypto.randomUUID();
  d.branches.push({ id, name: "0" });
  await store.write(d, d.token);
  for (let n = 1; n <= 30; n++) {
    d = await store.read();
    d.branches[0].name = String(n);
    await store.write(d, d.token);
  }
  let v = await store.get();
  assert.equal(v.pending.length, 1);
  const op = await store.claim(v.pending[0].operation_id);
  assert.equal(op.payload.name, "30");
  d = await store.read();
  d.branches[0].name = "31";
  await store.write(d, d.token);
  v = await store.get();
  assert.equal(v.pending.length, 2);
  assert.equal(v.pending[0].payload.name, "30");
  assert.equal(v.pending[1].after, op.operation_id);
  store.lock();
});
test("auditoría abierta retiene su revisión hasta detectar el conflicto; revocar la sucursal oculta los datos y conserva pendientes", async () => {
  const s = await device(),
    id = crypto.randomUUID(),
    branch = crypto.randomUUID();
  const r = {
    kind: "audit",
    id,
    branch_id: branch,
    payload: {
      id,
      branchId: branch,
      status: "draft",
      items: [],
      general: "original",
    },
    revision: 1,
    created_by: "admin",
  };
  await s.reconcile([r]);
  s.hold = keyOf(r);
  await s.reconcile([
    {
      ...r,
      revision: 2,
      payload: { ...r.payload, general: "otra computadora" },
    },
  ]);
  assert.equal((await s.read()).audits[0].general, "original");
  let d = await s.read();
  d.audits[0].general = "celular";
  await s.write(d, d.token);
  assert.equal((await s.get()).pending[0].expected_revision, 1);
  s.profile = { active: true, role: "auditor", branches: [] };
  await s.reconcile([]);
  assert.equal((await s.read()).audits.length, 0);
  assert.equal((await s.get()).pending.length, 1);
  s.lock();
});
test("ventana offline vencida exige nueva autorización y no elimina la cola", async () => {
  const s = await device();
  await s.mutate((v) => (v.lastAuthorizedAt = Date.now() - 9 * 60 * 60 * 1000));
  let status;
  const engine = new SyncEngine(s, server(), {
    online: () => false,
    onStatus: (s) => (status = s),
  });
  await engine.run();
  assert.equal(status.code, "CAPO_UNAUTHORIZED");
  assert.deepEqual(await s.read(), cleanData());
  await engine.stop();
  s.lock();
});
test("enlaces de invitación y recuperación validan el token con Auth; tipos ajenos y enlaces vencidos fallan", async () => {
  const calls = [],
    client = {
      auth: {
        verifyOtp: async (input) => {
          calls.push(input);
          return {};
        },
      },
    };
  assert.equal(
    await consumeAuthLink(
      client,
      "https://example.test/?type=invite&token_hash=synthetic",
    ),
    true,
  );
  assert.equal(calls[0].type, "invite");
  await assert.rejects(
    consumeAuthLink(
      client,
      "https://example.test/?type=signup&token_hash=synthetic",
    ),
  );
  assert.equal(calls.length, 1);
  await assert.rejects(
    consumeAuthLink(
      { auth: { verifyOtp: async () => ({ error: {} }) } },
      "https://example.test/?type=recovery&token_hash=expired",
    ),
  );
});

test("migración revisa diferencias y conserva equivalencias sin duplicar ni modificar el origen", () => {
  const source = cleanData(),
    target = cleanData(),
    sector = crypto.randomUUID(),
    a = crypto.randomUUID(),
    b = crypto.randomUUID();
  source.sectors = [{ id: sector, name: "Sector sintético" }];
  source.controls = [
    { id: a, sectorId: sector, name: "Principal" },
    { id: b, sectorId: sector, name: "Equivalente" },
  ];
  source.controlLinks = [
    {
      id: crypto.randomUUID(),
      secondaryId: b,
      primaryId: a,
      confirmed: true,
      createdAt: new Date().toISOString(),
    },
  ];
  source.appliedCatalogs = ["demo-marker"];
  const before = JSON.stringify(source),
    preview = migrationPreview(source, target),
    next = applyMigration(target, preview, preview.map(keyOf), true);
  assert.deepEqual(next.controlLinks, source.controlLinks);
  assert.equal(next.appliedCatalogs, undefined);
  assert.equal(JSON.stringify(source), before);
  const changed = structuredClone(source);
  changed.controls[0].name = "Nombre corregido";
  const choices = migrationPreview(changed, next);
  assert.equal(choices.find((r) => r.id === a).conflict, true);
  const replaced = applyMigration(next, choices, ["control:" + a], true);
  assert.equal(replaced.controls[0].name, "Nombre corregido");
  assert.equal(next.controls[0].name, "Principal");
  assert.equal(replaced.controls.length, 2);
});
test("sesión offline recupera únicamente el identificador persistido y nunca autoriza por sí misma", () => {
  const value = {
    user: { id: "synthetic" },
    expires_at: 1,
    refresh_token: "synthetic-only",
  };
  assert.deepEqual(
    offlineSession({
      getItem: (key) => {
        assert.equal(key, `capo-v2-auth-${PROJECT_REF}`);
        return JSON.stringify(value);
      },
    }),
    value,
  );
  assert.equal(offlineSession({ getItem: () => "{invalid" }), null);
  assert.equal(
    offlineSession({
      getItem: () => JSON.stringify({ user_metadata: { role: "admin" } }),
    }),
    null,
  );
});
