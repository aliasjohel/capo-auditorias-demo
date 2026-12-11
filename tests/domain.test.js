import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";
import ExcelJS from "exceljs";
import {
  initialData,
  uid,
  createAudit,
  history,
  filtered,
  metrics,
  validateAudit,
  validateBackup,
  progress,
  linkWarnings,
} from "../src/domain.js";
import { readData, writeData } from "../src/db.js";
import { excelBlob } from "../src/export.js";
import { readFile } from "node:fs/promises";
function fixture() {
  const d = initialData();
  const b = {
    id: uid(),
    name: "DEMO · Centro",
    code: "DEMO-01",
    address: "Dirección ficticia",
    active: true,
  };
  d.branches.push(b, {
    ...b,
    id: uid(),
    name: "DEMO · Norte",
    code: "DEMO-02",
  });
  d.controls.push(
    {
      id: uid(),
      sectorId: d.sectors[0].id,
      name: "DEMO · Control de prueba",
      description: "Dato ficticio",
      active: true,
      branchIds: [],
      order: 0,
    },
    {
      id: uid(),
      sectorId: d.sectors[1].id,
      name: "DEMO · Segundo control",
      description: "",
      active: true,
      branchIds: [],
      order: 1,
    },
  );
  const a = createAudit(d, {
    branchId: b.id,
    date: "2026-12-01",
    startTime: "09:00",
    auditor: "Auditor ficticio",
    general: "",
    responsible: "",
  });
  d.audits.push(a);
  return { d, a };
}
test("checklist y sucursal se conservan como copias históricas", () => {
  const { d, a } = fixture();
  d.controls[0].name = "Cambió";
  d.branches[0].name = "Renombrada";
  d.sectors[0].name = "Otro";
  assert.equal(a.items[0].name, "DEMO · Control de prueba");
  assert.equal(a.branch.name, "DEMO · Centro");
  assert.equal(a.items[0].sectorName, "Caja");
  d.branches[0].active = false;
  assert.equal(d.audits.length, 1);
});
test("alcance por sucursal, controles y sectores desactivados", () => {
  const { d } = fixture();
  d.controls[0].branchIds = [d.branches[1].id];
  let a = createAudit(d, { branchId: d.branches[0].id });
  assert.equal(a.items.length, 1);
  d.sectors[1].active = false;
  a = createAudit(d, { branchId: d.branches[0].id });
  assert.equal(a.items.length, 0);
});
test("se exige descripción y vinculación válida para reincidencias", () => {
  const { d, a } = fixture();
  a.items[0].status = "observed";
  assert.equal(validateAudit(a, d).length, 1);
  a.items[0].observation = "Diferencia ficticia";
  a.items[0].relation = "recurrence";
  assert.equal(validateAudit(a, d).length, 1);
  const old = structuredClone(a);
  old.id = uid();
  old.status = "completed";
  old.date = "2026-11-01";
  d.audits.push(old);
  a.items[0].previousId = old.id;
  assert.deepEqual(validateAudit(a, d), []);
  old.branchId = d.branches[1].id;
  assert.equal(validateAudit(a, d).length, 1);
});
test("historial exacto por sucursal y control, excluyendo borradores", () => {
  const { d, a } = fixture();
  a.status = "completed";
  const other = structuredClone(a);
  other.id = uid();
  other.branchId = d.branches[1].id;
  d.audits.push(other);
  assert.equal(history(d, a.branchId, a.items[0].id).length, 1);
  assert.equal(history(d, a.branchId, uid()).length, 0);
  assert.equal(history(d, a.branchId, a.items[0].id, a.id).length, 0);
});
test("filtros combinados recortan sectores y controles de cada auditoría", () => {
  const { d, a } = fixture();
  a.status = "completed";
  a.items[0].status = "observed";
  a.items[0].observation = "Importe ficticio";
  a.items[0].relation = "recurrence";
  const f = {
    branch: a.branchId,
    sector: a.items[0].sectorId,
    control: a.items[0].id,
    from: "2026-12-01",
    to: "2026-12-02",
    auditor: "FICTICIO",
    search: "importe",
    status: "completed",
    pending: true,
    recurrence: true,
  };
  assert.equal(filtered(d, f).length, 1);
  assert.equal(filtered(d, f)[0].items.length, 1);
  assert.equal(filtered(d, { ...f, branch: d.branches[1].id }).length, 0);
  assert.equal(filtered(d, { ...f, search: "inexistente" }).length, 0);
  assert.equal(a.items.length, 2);
});
test("indicadores usan solo auditorías finalizadas y relación explícita", () => {
  const { d, a } = fixture();
  a.items[0].status = "observed";
  assert.equal(metrics(d).completed, 0);
  a.status = "completed";
  assert.deepEqual(metrics(d), {
    completed: 1,
    branches: 1,
    observed: 1,
    pending: 1,
    recurrence: 0,
  });
  a.items[0].relation = "recurrence";
  a.items[0].resolution = "solved";
  assert.equal(metrics(d).pending, 0);
  assert.equal(metrics(d).recurrence, 1);
  assert.equal(progress(a), 50);
});
test("respaldo valida esquema, duplicados, estados y evidencias", () => {
  const { d, a } = fixture();
  let b = { format: "capo-backup", version: 1, data: d };
  assert.deepEqual(validateBackup(b), d);
  assert.throws(() => validateBackup({ ...b, version: 2 }));
  d.branches.push(d.branches[0]);
  assert.throws(() => validateBackup(b));
  d.branches.pop();
  a.items[0].photos.push({
    id: uid(),
    description: "x",
    data: "javascript:alert(1)",
  });
  assert.throws(() => validateBackup(b));
});
test("IndexedDB persiste estado y fotografías y rechaza escrituras obsoletas", async () => {
  const { d, a } = fixture();
  a.items[0].photos.push({
    id: uid(),
    description: "DEMO",
    data: "data:image/jpeg;base64,/9j/",
  });
  const token = await writeData(d, null);
  const read = await readData();
  assert.deepEqual(read.audits, d.audits);
  await assert.rejects(() => writeData(d, null), /Otro tab/);
  const next = await writeData({ ...read, checklistVersion: 9 }, token);
  assert.notEqual(next, token);
  assert.equal((await readData()).checklistVersion, 9);
});
test("Excel válido conserva caracteres, filtros y cadenas sin ejecutar fórmulas", async () => {
  const { d, a } = fixture();
  a.items[0].observation = "=1+1";
  const rows = filtered(d, { sector: a.items[0].sectorId });
  const blob = await excelBlob(rows);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await blob.arrayBuffer());
  assert.equal(wb.worksheets.length, 3);
  assert.equal(wb.getWorksheet("Cronograma").getCell("D1").value, "caja");
  assert.equal(wb.getWorksheet("Controles").rowCount, 2);
  assert.equal(wb.getWorksheet("Controles").getCell("H2").value, "=1+1");
  assert.equal(
    wb.getWorksheet("Auditorías").getCell("C2").value,
    "DEMO · Centro",
  );
});
test("importación rechaza identificadores inyectados y conserva vínculos históricos inconsistentes con advertencia", () => {
  const { d, a } = fixture();
  const b = { format: "capo-backup", version: 1, data: d };
  a.items[0].id = '\" onmouseover=\"alert(1)';
  assert.throws(() => validateBackup(b), /Punto/);
  a.items[0].id = d.controls[0].id;
  a.status = "completed";
  a.items[0].status = "observed";
  a.items[0].observation = "DEMO";
  a.items[0].relation = "recurrence";
  a.items[0].previousId = uid();
  assert.doesNotThrow(() => validateBackup(b));
  assert.equal(linkWarnings(d, a).length, 1);
  assert.equal(a.items[0].previousId, b.data.audits[0].items[0].previousId);
});
test("respaldo de demostración es válido y solo contiene datos identificados como DEMO", async () => {
  const { d: generated } = fixture();
  generated.audits[0].auditor = "DEMO · Auditor ficticio";
  for (let i=1;i<4;i++) {
    const clone = {...structuredClone(generated.audits[0]),id:uid()};
    delete clone.reference;
    generated.audits.push(clone);
  }
  const b = {format:"capo-backup",version:1,data:generated};
  const d = validateBackup(b);
  assert.equal(d.audits.length, 4);
  assert.ok(d.branches.every((b) => b.name.startsWith("DEMO")));
  assert.ok(d.controls.every((c) => c.name.startsWith("DEMO")));
  assert.ok(d.audits.every((a) => a.auditor.startsWith("DEMO")));
});
