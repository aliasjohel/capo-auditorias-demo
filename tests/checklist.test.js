import test from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import {
  initialData,
  createAudit,
  uid,
  validateBackup,
} from "../src/domain.js";
import {
  OFFICIAL_CATALOG as official,
  migrateOfficialChecklist,
  previewChecklist,
  applyChecklistImport,
  parseChecklistWorkbook,
  readChecklistExcel,
} from "../src/checklist.js";
import { selectReport, reportHTML } from "../src/reports.js";
import { workbook } from "../src/export.js";

function officialWorkbook() {
  const wb = new ExcelJS.Workbook();
  const ignored = wb.addWorksheet("puntos a controlar");
  ignored.addRow(["IGNORAR POR COMPLETO"]);
  const sheet = wb.addWorksheet("ckeck list");
  sheet.getCell("A1").value = "suc :";
  for (const sector of official.sectors) {
    const first = official.controls.find((c) => c.sector === sector);
    sheet.getCell(`A${first.sourceRow - 1}`).value = sector;
    sheet.getCell(`C${first.sourceRow - 1}`).value = "observaciones";
  }
  for (const c of official.controls) {
    sheet.getCell(`A${c.sourceRow}`).value = c.name;
    sheet.getCell(`C${c.sourceRow}`).value =
      "DEMO · Esto no es una descripción";
  }
  sheet.getCell("A67").value = "observasiones o sugerencias del encargado:";
  sheet.getCell("A70").value = "horario finalizacion ";
  sheet.getCell("C70").value = "firma de encargado";
  wb.addWorksheet("cronograma").addRows([
    ...official.cronogramaHeaders,
    ["2026-01-01", "DEMO", "NO IMPORTAR HISTÓRICO"],
  ]);
  return wb;
}
function legacy() {
  const d = initialData();
  d.branches.push({
    id: uid(),
    name: "DEMO · Sucursal previa",
    code: "DEMO",
    active: true,
  });
  d.controls.push(
    {
      id: uid(),
      name: "DEMO · Ejercicio 01",
      description: "DEMO · Descripción manual previa",
      active: false,
      sectorId: d.sectors[0].id,
      branchIds: [d.branches[0].id],
      order: 0,
    },
    {
      id: uid(),
      name: "DEMO · Control manual previo",
      description: "",
      active: true,
      sectorId: d.sectors[1].id,
      branchIds: [],
      order: 1,
    },
  );
  const a = createAudit(d, {
    branchId: d.branches[0].id,
    date: "2026-12-01",
    startTime: "09:00",
    auditor: "DEMO · Anterior",
    general: "DEMO · Nota general",
  });
  d.audits.push(a);
  return d;
}
test("los 51 oficiales mantienen sectores, contenido, orden y espacios originales", () => {
  assert.equal(official.controls.length, 51);
  assert.deepEqual(official.sectors, [
    "cajas",
    "salon",
    "deposito",
    "mantenimiento",
    "sistema",
  ]);
  assert.deepEqual(
    official.sectors.map(
      (s) => official.controls.filter((c) => c.sector === s).length,
    ),
    [16, 11, 12, 7, 5],
  );
  assert.equal(official.controls[0].name, "DEMO · Ejercicio 01");
  assert.equal(
    official.controls[50].name,
    "DEMO · Ejercicio 51",
  );
  assert.equal(
    official.controls.find((c) => c.sourceRow === 13).name,
    "DEMO · Ejercicio 10",
  );
  assert.ok(official.controls.every((c) => c.description === ""));
  const d = migrateOfficialChecklist(initialData()).data;
  assert.deepEqual(
    [...d.controls].sort((a, b) => a.order - b.order).map((c) => c.name),
    official.controls.map((c) => c.name),
  );
  assert.equal(d.audits.length, 0);
});
test("migración idempotente conserva UUID, desactivaciones, controles manuales y auditorías byte a byte", () => {
  const d = legacy(),
    old = JSON.stringify(d.audits),
    controlId = d.controls[0].id;
  const next = migrateOfficialChecklist(d).data;
  assert.equal(JSON.stringify(next.audits), old);
  assert.equal(next.controls.length, 52);
  const matched = next.controls.find((c) => c.id === controlId);
  assert.equal(matched.active, false);
  assert.equal(matched.description, "DEMO · Descripción manual previa");
  assert.deepEqual(matched.branchIds, d.controls[0].branchIds);
  assert.equal(next.checklistRevisions[0].controls.length, 2);
  assert.equal(next.checklistRevisions[0].version, d.checklistVersion);
  assert.equal(migrateOfficialChecklist(next).changed, false);
  assert.equal(d.controls.length, 2);
});
test("lector usa solo ckeck list, no interpreta observaciones como descripciones ni cronograma como visitas", async () => {
  const wb = officialWorkbook();
  const parsed = parseChecklistWorkbook(wb);
  assert.equal(parsed.rows.length, 51);
  assert.deepEqual(
    parsed.rows.map((c) => [c.sector, c.name, c.description]),
    official.controls.map((c) => [c.sector, c.name, ""]),
  );
  const binary = await wb.xlsx.writeBuffer();
  assert.equal((await readChecklistExcel(binary)).rows.length, 51);
  const result = applyChecklistImport(initialData(), parsed.rows);
  assert.equal(result.data.audits.length, 0);
  assert.equal(result.data.branches.length, 0);
});
test("duplicados por sector y nombre, incluyendo el archivo y coincidencias ambiguas", () => {
  const d = migrateOfficialChecklist(initialData()).data;
  const rows = [
    { sector: "CAJAS", name: "  DEMO · Ejercicio 01 ", description: "" },
    { sector: "cajas", name: "DEMO · Ejercicio 01", description: "" },
    { sector: "salon", name: "DEMO · Ejercicio 01", description: "" },
  ];
  assert.deepEqual(
    previewChecklist(d, rows).map((r) => r.status),
    ["existing", "file-duplicate", "new"],
  );
  d.controls.push({ ...d.controls[0], id: uid() });
  assert.equal(previewChecklist(d, rows)[0].status, "ambiguous");
});
test("importar y actualizar mantiene historial, IDs, alcance e inactivos; repetir no duplica", () => {
  const d = legacy(),
    rows = [
      {
        sector: "cajas",
        name: "DEMO · Ejercicio 01",
        description: "DEMO · Confirmada",
        descriptionProvided: true,
      },
      {
        sector: "cajas",
        name: "DEMO · Nuevo",
        description: "",
        descriptionProvided: true,
      },
    ];
  const result = applyChecklistImport(d, rows, {
    strategy: "update",
    sourceFile: "DEMO.xlsx",
  });
  assert.equal(result.summary.added, 1);
  assert.equal(result.summary.updated, 1);
  assert.equal(result.data.controls[0].id, d.controls[0].id);
  assert.equal(result.data.controls[0].active, false);
  assert.deepEqual(result.data.audits, d.audits);
  assert.equal(result.data.controls[0].description, "DEMO · Confirmada");
  const repeated = applyChecklistImport(result.data, rows);
  assert.equal(repeated.changed, false);
  assert.equal(repeated.data.controls.length, 3);
  assert.equal(repeated.data.checklistVersion, result.data.checklistVersion);
});
test("rechaza libros sin hoja admitida, filas incompletas, fórmulas y archivos inválidos", async () => {
  const wb = new ExcelJS.Workbook();
  wb.addWorksheet("puntos a controlar").addRows([
    ["Sector", "Control"],
    ["DEMO", "NO USAR"],
  ]);
  assert.throws(() => parseChecklistWorkbook(wb), /No se encontró/);
  const table = wb.addWorksheet("Checklist");
  table.addRow(["Sector", "Control", "Descripción"]);
  table.addRow(["", "DEMO", ""]);
  assert.throws(() => parseChecklistWorkbook(wb), /Fila 2/);
  table.getCell("A2").value = "DEMO";
  table.getCell("B2").value = { formula: "1+1", result: 2 };
  assert.throws(() => parseChecklistWorkbook(wb), /fórmulas/);
  await assert.rejects(
    () => readChecklistExcel(new Uint8Array([1, 2, 3])),
    /xlsx válido/,
  );
});
test("informes de Dirección completos y extractos por sector no modifican ni filtran silenciosamente el original", () => {
  const d = legacy();
  d.controls[0].active = true;
  const a = createAudit(d, {
    branchId: d.branches[0].id,
    date: "2026-12-04",
    startTime: "09:00",
    auditor: "DEMO",
    general: "DEMO · Global privada",
  });
  a.managerFeedback = "DEMO · Nota global del encargado";
  a.status = "completed";
  d.audits = [a];
  const snapshot = JSON.stringify(a);
  const direction = selectReport(d, { sector: a.items[0].sectorId });
  assert.equal(direction[0].items.length, 2);
  assert.equal(direction[0].managerFeedback, a.managerFeedback);
  const sector = selectReport(
    d,
    {},
    { audience: "sector", sectorId: a.items[0].sectorId },
  );
  assert.equal(sector[0].items.length, 1);
  assert.equal(sector[0].managerFeedback, "");
  assert.equal(sector[0].general, "");
  assert.ok(!reportHTML(sector).includes("Global privada"));
  assert.ok(reportHTML(direction).includes("Firma:"));
  assert.equal(JSON.stringify(a), snapshot);
  assert.throws(
    () => selectReport(d, {}, { audience: "sector" }),
    /Seleccioná/,
  );
});
test("Excel conserva A:H de Cronograma, fecha tipada y omite sectores fuera del extracto", async () => {
  const d = migrateOfficialChecklist(initialData()).data;
  d.branches.push({
    id: uid(),
    name: "DEMO · Centro",
    code: "0001",
    active: true,
  });
  const a = createAudit(d, {
    branchId: d.branches[0].id,
    date: "2026-12-04",
    startTime: "09:00",
    auditor: "DEMO",
  });
  a.items[0].observation = "DEMO · Observación caja";
  a.status = "completed";
  a.items.find((i) => i.sectorName === "sistema").observation =
    "DEMO · Solo sistema";
  d.audits = [a];
  const reports = selectReport(
    d,
    {},
    { audience: "sector", sectorId: a.items[0].sectorId },
  );
  const wb = await workbook(reports),
    s = wb.getWorksheet("Cronograma");
  assert.deepEqual(
    [1, 2].map((r) =>
      Array.from(
        { length: 8 },
        (_, c) => s.getRow(r).getCell(c + 1).value ?? null,
      ),
    ),
    official.cronogramaHeaders.map((row, i) =>
      row.map((value, j) => (i === 1 && j === 1 ? "Código" : value)),
    ),
  );
  assert.ok(s.getCell("A3").value instanceof Date);
  assert.equal(s.getCell("B3").value, "0001");
  assert.match(s.getCell("D3").value, /Observación caja/);
  assert.equal(s.getCell("G3").value, null);
  assert.equal(s.getCell("B3").numFmt, "@");
  assert.equal(wb.getWorksheet("Controles").rowCount, 17);
  const full = await workbook([a]);
  assert.match(
    full.getWorksheet("Cronograma").getCell("E3").value,
    /11 Pendiente/,
  );
});
test("respaldo acepta versiones previas y conserva comentarios/firma; rechaza firmas no raster", () => {
  const d = legacy();
  assert.doesNotThrow(() =>
    validateBackup({ format: "capo-backup", version: 1, data: d }),
  );
  d.audits[0].managerFeedback = "DEMO";
  d.audits[0].managerSignature = {
    name: "DEMO · Encargado",
    signedAt: "2026-12-04T12:00:00Z",
    data: "data:image/png;base64,iVBORw0KGgo=",
  };
  assert.equal(
    validateBackup({ format: "capo-backup", version: 1, data: d }).audits[0]
      .managerFeedback,
    "DEMO",
  );
  d.audits[0].managerSignature.data = "data:image/svg+xml;base64,PHN2Zz4=";
  assert.throws(
    () => validateBackup({ format: "capo-backup", version: 1, data: d }),
    /Firma/,
  );
});
