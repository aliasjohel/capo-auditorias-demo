import test from "node:test";
import assert from "node:assert/strict";
import { IDBFactory } from "fake-indexeddb";
import { readFile } from "node:fs/promises";
import { AccountStore } from "../src/multiuser/local.js";
import { createRecovery } from "../src/multiuser/recovery.js";
import { createAudit } from "../src/domain.js";
import {
  cleanData,
  PROJECT_REF,
  PROJECT_URL,
  keyOf,
  validatePublicConfig,
} from "../src/multiuser/model.js";
import {
  accountDatabaseName,
  authStorageKey,
} from "../supabase/functions/_shared/capo-project.js";
import { sha256 } from "../src/multiuser/media.js";
const user = "10000000-0000-4000-8000-000000000001";
const profile = {
  user_id: user,
  display_name: "Usuario sintético",
  active: true,
  role: "admin",
  branches: [],
};
const png =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aZxkAAAAASUVORK5CYII=";
async function device(p = profile) {
  globalThis.indexedDB = new IDBFactory();
  const store = new AccountStore(PROJECT_REF, user, p);
  await store.open();
  return store;
}
async function fixture() {
  const d = cleanData(),
    branch = crypto.randomUUID(),
    sector = crypto.randomUUID();
  d.branches = [{ id: branch, name: "Sucursal sintética", active: true }];
  d.sectors = [
    { id: sector, name: "Sector sintético", active: true, order: 0 },
  ];
  d.controls = [
    {
      id: crypto.randomUUID(),
      name: "Control sintético",
      active: true,
      order: 0,
      sectorId: sector,
      branchIds: [],
    },
  ];
  const a = createAudit(d, {
    branchId: branch,
    date: "2026-12-12",
    startTime: "09:00",
    auditor: "Auditor sintético",
    responsible: "Encargado",
    general: "",
  });
  a.items[0].observation = "Pendiente de envío";
  a.items[0].photos = [
    { id: crypto.randomUUID(), data: png, description: "Foto" },
  ];
  const clip = await readFile("tests/fixtures/demo-video.webm");
  a.items[0].videos = [
    {
      id: crypto.randomUUID(),
      name: "sintetico.webm",
      type: "video/webm",
      duration: 2,
      size: clip.length,
      data: "data:video/webm;base64," + clip.toString("base64"),
      description: "Video",
      createdAt: new Date().toISOString(),
      checksum: await sha256(clip),
    },
  ];
  a.managerSignature = {
    name: "Firmante sintético",
    signedAt: new Date().toISOString(),
    data: png,
  };
  d.audits = [a];
  return d;
}
test("recuperación conserva originales, operaciones, dependencias y conflictos sin exportar roles o sesiones", async () => {
  const a = await device(),
    d = await fixture();
  await a.write(d, null);
  const original = (await a.get()).pending.find((p) => p.kind === "audit");
  await a.claim(original.operation_id);
  let current = await a.read();
  current.audits[0].items[0].observation = "Cambio posterior";
  await a.write(current, current.token);
  await a.conflict(original, {
    ...original,
    revision: 7,
    payload: { ...original.payload, general: "Otra computadora" },
  });
  await a.mutate((v) => {
    v.lastAuthorizedAt = 1;
    v.secretToken = "no-exportar";
    v.resolutions = [{ note: "Archivo sintético de resolución" }];
  });
  const archive = await a.recovery();
  assert.equal(archive.workspace.profile, undefined);
  assert.equal(archive.workspace.lastAuthorizedAt, undefined);
  assert.ok(!JSON.stringify(archive).includes("no-exportar"));
  const b = await device();
  await b.mutate((v) => (v.lastAuthorizedAt = 123456));
  await b.restoreRecovery(archive);
  let value = await b.get();
  assert.deepEqual(value.pending, archive.workspace.pending);
  assert.deepEqual(value.conflicts, archive.workspace.conflicts);
  assert.equal(value.lastAuthorizedAt, 123456);
  assert.deepEqual(value.profile, profile);
  assert.equal(value.data.audits[0].items[0].observation, "Cambio posterior");
  assert.equal(
    value.data.audits[0].items[0].videos[0].data,
    d.audits[0].items[0].videos[0].data,
  );
  assert.equal(value.data.audits[0].managerSignature.data, png);
  await b.restoreRecovery(archive);
  value = await b.get();
  assert.equal(value.pending.length, archive.workspace.pending.length);
  assert.equal(value.conflicts.length, 1);
  assert.equal(value.resolutions.length, 1);
  a.lock();
  b.lock();
});
test("otra cuenta, otro proyecto o una copia alterada no modifica los datos locales", async () => {
  const a = await device();
  await a.write(await fixture(), null);
  const archive = await a.recovery(),
    b = await device(),
    before = JSON.stringify(await b.get());
  for (const bad of [
    { ...archive, userId: "otra" },
    { ...archive, projectRef: "otro" },
    JSON.parse(JSON.stringify(archive)),
  ]) {
    if (bad.userId === user && bad.projectRef === PROJECT_REF)
      bad.workspace.pending[0].payload.name = "Alterado";
    await assert.rejects(b.restoreRecovery(bad));
    assert.equal(JSON.stringify(await b.get()), before);
  }
  a.lock();
  b.lock();
});
test("cola de recuperación inválida y diferencias pendientes requieren revisión sin sobrescritura", async () => {
  const a = await device();
  await a.write(await fixture(), null);
  const archive = await a.recovery(),
    b = await device();
  const data = structuredClone(archive.workspace.data);
  data.branches[0].name = "Cambio actual";
  await b.write(data, null);
  const before = JSON.stringify(await b.get());
  await assert.rejects(b.restoreRecovery(archive), /pendientes/);
  assert.equal(JSON.stringify(await b.get()), before);
  const w = structuredClone(archive.workspace);
  w.pending[0].after = w.pending[0].operation_id;
  const invalid = await createRecovery(PROJECT_REF, user, w),
    empty = await device();
  await assert.rejects(empty.restoreRecovery(invalid), /Dependencias/);
  assert.equal((await empty.get()).pending.length, 0);
  a.lock();
  b.lock();
  empty.lock();
});
test("restaurar con permisos actuales no recupera privilegios antiguos ni muestra sucursales revocadas", async () => {
  const a = await device();
  await a.write(await fixture(), null);
  const archive = await a.recovery();
  const limited = { ...profile, role: "auditor", branches: [] };
  const b = await device(limited);
  await b.restoreRecovery(archive);
  const value = await b.get();
  assert.equal(value.profile.role, "auditor");
  assert.equal(value.data.branches.length, 0);
  assert.equal(value.data.audits.length, 0);
  assert.equal(value.pending.length, archive.workspace.pending.length);
  a.lock();
  b.lock();
});
test("traspasar la organización del mismo proyecto conserva identidad, sesión y cola de la cuenta", async () => {
  const config = {
    projectRef: PROJECT_REF,
    url: PROJECT_URL,
    publishableKey: "sb_publishable_synthetic",
  };
  const before = validatePublicConfig({
      ...config,
      organizationId: "organizacion-alejandro",
    }),
    after = validatePublicConfig({
      ...config,
      organizationId: "organizacion-empresa",
    });
  assert.equal(before.url, after.url);
  assert.equal(
    accountDatabaseName(before.projectRef, user),
    accountDatabaseName(after.projectRef, user),
  );
  assert.equal(authStorageKey(), `capo-v2-auth-${PROJECT_REF}`);
  const a = await device();
  await a.write(await fixture(), null);
  const pending = (await a.get()).pending;
  a.lock();
  const reopened = new AccountStore(after.projectRef, user, profile);
  assert.deepEqual((await reopened.get()).pending, pending);
  reopened.lock();
  assert.throws(() =>
    validatePublicConfig({ ...config, url: "https://otro.supabase.co" }),
  );
});
