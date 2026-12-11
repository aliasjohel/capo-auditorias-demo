import test from "node:test";
import assert from "node:assert/strict";
import {
  initialData,
  uid,
  createAudit,
  history,
  metrics,
  filtered,
  pendingWithEvidence,
  chronologicalPredecessor,
  antecedentValidation,
  validAntecedents,
  validateAudit,
  validateBackup,
  linkWarnings,
  linkedAntecedentLabel,
} from "../src/domain.js";
import {
  linkControls,
  controlCandidates,
  validateControlLinks,
} from "../src/equivalence.js";
import {
  previewChecklist,
  applyChecklistImport,
  migrateOfficialChecklist,
} from "../src/checklist.js";
import { auditReference, formatDate } from "../src/references.js";
import { selectReport, reportHTML } from "../src/reports.js";
import { workbook, excelBlob } from "../src/export.js";
import ExcelJS from "exceljs";
function fixture() {
  const d = initialData();
  d.branches = [
    { id: uid(), name: "DEMO · Uno", code: "0001", active: true },
    { id: uid(), name: "DEMO · Dos", code: "0002", active: true },
  ];
  d.controls = [
    {
      id: uid(),
      sectorId: d.sectors[0].id,
      name: "DEMO · Ejercicio 01",
      description: "",
      active: true,
      branchIds: [],
      order: 0,
    },
    {
      id: uid(),
      sectorId: d.sectors[0].id,
      name: "DEMO · Ejercicio",
      description: "DEMO · Manual",
      active: true,
      branchIds: [],
      order: 1,
    },
    {
      id: uid(),
      sectorId: d.sectors[1].id,
      name: "DEMO · Depósito",
      description: "",
      active: true,
      branchIds: [],
      order: 2,
    },
  ];
  return d;
}
function visit(d, date = "2026-12-04", time = "10:00") {
  const a = createAudit(d, {
    branchId: d.branches[0].id,
    date,
    startTime: time,
    auditor: "DEMO · Auditor",
    general: "DEMO · General privada",
  });
  d.audits.push(a);
  return a;
}
function observed(a, index = 0) {
  const i = a.items[index];
  i.status = "observed";
  i.observation = "DEMO · Hallazgo";
  return i;
}
test("pendientes con texto o fotos se identifican sin alterar estados ni métricas", () => {
  const d = fixture(),
    a = visit(d);
  a.items[0].observation = "DEMO · Nota neutral";
  a.items[1].photos = [
    { id: uid(), description: "DEMO", data: "data:image/png;base64,AA==" },
  ];
  a.items[2].observation = "   ";
  assert.equal(pendingWithEvidence(a).length, 2);
  a.status = "completed";
  assert.equal(metrics(d).observed, 0);
  assert.deepEqual(
    a.items.map((i) => i.status),
    ["pending", "pending", "pending"],
  );
});
test("equivalencia explícita mantiene históricos y métricas; futuras visitas solo incluyen el principal", () => {
  const d = fixture(),
    a = visit(d, "2026-12-01");
  observed(a, 1);
  a.status = "completed";
  const b = visit(d, "2026-12-02");
  observed(b);
  b.status = "completed";
  const old = JSON.stringify(d.audits),
    before = metrics(d);
  assert.throws(
    () => linkControls(d, d.controls[1].id, d.controls[0].id),
    /Confirmá/,
  );
  const linked = linkControls(d, d.controls[1].id, d.controls[0].id, {
    confirmed: true,
  });
  assert.equal(JSON.stringify(linked.audits), old);
  assert.deepEqual(metrics(linked), before);
  assert.equal(linked.controls[1].active, false);
  assert.equal(
    createAudit(linked, { branchId: d.branches[0].id }).items.length,
    2,
  );
  const h = history(linked, d.branches[0].id, d.controls[0].id);
  assert.equal(h.filter((r) => r.item.status === "observed").length, 2);
  assert.equal(
    new Set(h.map((r) => `${r.audit.id}|${r.item.id}`)).size,
    h.length,
  );
  linked.controls[0].name = "DEMO · Arqueo renombrado";
  assert.equal(
    history(linked, d.branches[0].id, d.controls[0].id).length,
    h.length,
  );
});
test("la elección del principal conserva el alcance de sucursales de ambos controles", () => {
  const d = fixture();
  d.controls[0].branchIds = [d.branches[0].id];
  d.controls[1].branchIds = [d.branches[1].id];
  const result = linkControls(d, d.controls[1].id, d.controls[0].id, {
    confirmed: true,
    deactivateSecondary: false,
  });
  assert.equal(result.controls[1].active, true);
  assert.deepEqual(
    new Set(result.controls[0].branchIds),
    new Set(d.branches.map((b) => b.id)),
  );
  assert.equal(
    createAudit(result, { branchId: d.branches[1].id }).items.filter(
      (i) => i.id === d.controls[0].id,
    ).length,
    1,
  );
  assert.equal(
    createAudit(result, { branchId: d.branches[1].id }).items.some(
      (i) => i.id === d.controls[1].id,
    ),
    false,
  );
});
test("equivalencias rechazan ciclos, autorreferencias, principales inactivos y dobles referencias", () => {
  const d = fixture();
  const linked = linkControls(d, d.controls[1].id, d.controls[0].id, {
    confirmed: true,
  });
  assert.throws(
    () =>
      linkControls(linked, d.controls[0].id, d.controls[1].id, {
        confirmed: true,
      }),
    /circular/,
  );
  assert.throws(
    () =>
      linkControls(d, d.controls[0].id, d.controls[0].id, { confirmed: true }),
    /diferentes/,
  );
  d.controls[0].active = false;
  assert.throws(
    () =>
      linkControls(d, d.controls[1].id, d.controls[0].id, { confirmed: true }),
    /Activá/,
  );
  const bad = structuredClone(linked);
  bad.controlLinks.push({
    id: uid(),
    secondaryId: d.controls[0].id,
    primaryId: d.controls[1].id,
    confirmed: true,
    createdAt: new Date().toISOString(),
  });
  assert.throws(() => validateControlLinks(bad), /circular/);
  assert.throws(
    () => validateBackup({ format: "capo-backup", version: 1, data: bad }),
    /circular/,
  );
});
test("importación sugiere Arqueo pero solo vincula con confirmación manual, sin duplicar históricos", () => {
  const d = fixture();
  d.controls = d.controls.slice(1, 2);
  const a = visit(d, "2026-12-01");
  observed(a);
  a.status = "completed";
  const rows = [
    {
      sector: "Caja",
      name: "DEMO · Ejercicio 01",
      description: "",
      sourceRow: 2,
    },
  ];
  const p = previewChecklist(d, rows);
  assert.equal(p[0].status, "new");
  assert.equal(p[0].candidates[0].id, d.controls[0].id);
  assert.equal(
    controlCandidates(d, "Depósito", "DEMO · Ejercicio 01").length,
    0,
  );
  const independent = applyChecklistImport(d, rows).data;
  assert.equal(independent.controlLinks, undefined);
  assert.equal(independent.controls.filter((c) => c.active).length, 2);
  assert.throws(
    () =>
      applyChecklistImport(d, rows, {
        equivalences: [
          { rowIndex: 0, candidateId: d.controls[0].id, principal: "imported" },
        ],
      }),
    /confirm/i,
  );
  const linked = applyChecklistImport(d, rows, {
    equivalences: [
      {
        rowIndex: 0,
        candidateId: d.controls[0].id,
        principal: "imported",
        confirmed: true,
      },
    ],
  }).data;
  assert.equal(linked.controlLinks.length, 1);
  assert.equal(linked.controls.filter((c) => c.active).length, 1);
  assert.deepEqual(linked.audits, d.audits);
});
test("cronología usa fecha y horario estrictos; empates o tiempos ausentes del mismo día no son anteriores", () => {
  const current = { date: "2026-12-04", startTime: "10:00" };
  assert.equal(chronologicalPredecessor({ date: "2026-12-03" }, current), true);
  for (const previous of [
    { date: "2026-12-05", startTime: "09:00" },
    { date: "2026-12-04", startTime: "10:00" },
    { date: "2026-12-04", startTime: "11:00" },
    { date: "2026-12-04" },
    { date: "2026-02-30", startTime: "09:00" },
  ])
    assert.equal(chronologicalPredecessor(previous, current), false);
  assert.equal(
    chronologicalPredecessor(
      { date: "2026-12-04", startTime: "09:59" },
      current,
    ),
    true,
  );
});
test("antecedentes validan sucursal, equivalencia confirmada, estado, fecha y exclusión de la visita actual", () => {
  const d = fixture(),
    previous = visit(d, "2026-12-03");
  const old = observed(previous, 1);
  previous.status = "completed";
  const current = visit(d),
    item = observed(current);
  assert.equal(
    antecedentValidation(d, current, item, previous.id, old.id).valid,
    false,
  );
  const linked = linkControls(d, d.controls[1].id, d.controls[0].id, {
    confirmed: true,
  });
  assert.equal(
    antecedentValidation(linked, current, item, previous.id, old.id).valid,
    true,
  );
  assert.equal(validAntecedents(linked, current, item).length, 1);
  assert.equal(
    antecedentValidation(linked, current, item, current.id, item.id).valid,
    false,
  );
  previous.branchId = d.branches[1].id;
  assert.equal(
    antecedentValidation(d, current, item, previous.id, old.id).valid,
    false,
  );
  linked.audits[0].items[1].status = "ok";
  assert.equal(
    antecedentValidation(linked, current, item, previous.id, old.id).valid,
    false,
  );
});
test("finalización revalida vínculos; los inválidos históricos se restauran intactos y se advierten", () => {
  const d = fixture(),
    future = visit(d, "2026-12-05");
  observed(future);
  future.status = "completed";
  const current = visit(d);
  const i = observed(current);
  i.relation = "recurrence";
  i.previousId = future.id;
  i.previousControlId = future.items[0].id;
  assert.equal(validateAudit(current, d).length, 1);
  current.status = "completed";
  const before = JSON.stringify(current);
  const restored = validateBackup({
    format: "capo-backup",
    version: 1,
    data: d,
  });
  assert.equal(JSON.stringify(restored.audits[1]), before);
  assert.equal(linkWarnings(restored, restored.audits[1]).length, 1);
  assert.match(
    linkedAntecedentLabel(
      restored,
      restored.audits[1],
      restored.audits[1].items[0],
    ),
    /05\/12\/2026.*CA-.*revisar/,
  );
});
test("filtros de auditoría, control y resolución combinan sin contar pendientes como irregularidades", () => {
  const d = fixture(),
    a = visit(d);
  a.status = "completed";
  observed(a);
  observed(a, 1).resolution = "solved";
  a.items[2].observation = "DEMO · Neutral";
  const f = {
    status: "completed",
    branch: a.branchId,
    controlStatus: "observed",
    resolution: "pending",
    search: "hallazgo",
    from: a.date,
    to: a.date,
    auditor: "DEMO",
  };
  assert.equal(filtered(d, f)[0].items.length, 1);
  assert.equal(filtered(d, { ...f, controlStatus: "pending" }).length, 0);
  assert.equal(filtered(d, { controlStatus: "pending" })[0].items.length, 1);
  assert.equal(filtered(d, { resolution: "solved" })[0].items.length, 1);
  assert.equal(a.items.length, 3);
});
test("informes aplican cinco alcances, excluyen borradores por defecto y aíslan el sector", () => {
  const d = fixture(),
    a = visit(d, "2026-12-02");
  a.status = "completed";
  observed(a);
  const i = observed(a, 1);
  i.relation = "recurrence";
  i.resolution = "solved";
  a.items[2].status = "ok";
  a.managerFeedback = "DEMO · Encargado privado";
  visit(d);
  assert.equal(selectReport(d).length, 1);
  assert.equal(selectReport(d, {}, { includeDrafts: true }).length, 2);
  for (const [scope, count] of [
    ["all", 3],
    ["observed", 2],
    ["unresolved", 1],
    ["recurrence", 1],
  ])
    assert.equal(selectReport(d, {}, { scope })[0].items.length, count);
  assert.equal(
    selectReport(d, { controlStatus: "ok" }, { scope: "filtered" })[0].items
      .length,
    1,
  );
  const reports = selectReport(
    d,
    {},
    { audience: "sector", sectorId: d.sectors[0].id, scope: "observed" },
  );
  assert.equal(reports[0].items.length, 2);
  assert.equal(reports[0].general, "");
  assert.equal(reports[0].managerFeedback, "");
  assert.ok(!reportHTML(reports).includes("Depósito"));
  assert.match(
    reportHTML(selectReport(d, {}, { includeDrafts: true })),
    /INFORME PROVISIONAL/,
  );
});
test("referencias visibles son estables, más cortas y conservan todos los bits del UUID", () => {
  const d = fixture(),
    a = visit(d);
  assert.equal(a.reference, auditReference(a));
  assert.equal(auditReference(a), auditReference(structuredClone(a)));
  assert.ok(a.reference.length < a.id.length);
  const values = Array.from({ length: 2000 }, () => auditReference(uid()));
  assert.equal(new Set(values).size, values.length);
  const id = "00000000-0000-0000-0000-000000000001";
  assert.notEqual(auditReference(id), auditReference(id.slice(0, -1) + "2"));
  assert.equal(formatDate("2026-12-04"), "04/12/2026");
});
test("Excel exporta referencias, formato argentino, código, estado y texto sin fórmulas", async () => {
  const d = fixture(),
    a = visit(d, "2026-12-02");
  a.status = "completed";
  const i = observed(a);
  i.observation = '=HYPERLINK("https://example.invalid","DEMO")';
  const blob = await excelBlob([a], { data: d }),
    wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await blob.arrayBuffer());
  assert.equal(
    wb.getWorksheet("Auditorías").getCell("A2").value,
    auditReference(a),
  );
  assert.equal(wb.getWorksheet("Controles").getCell("H2").value, i.observation);
  assert.equal(wb.getWorksheet("Controles").getCell("H2").formula, undefined);
  assert.equal(wb.getWorksheet("Cronograma").getCell("B2").value, "Código");
  assert.equal(wb.getWorksheet("Cronograma").getCell("B3").value, "0001");
  assert.equal(
    wb.getWorksheet("Cronograma").getCell("A3").numFmt,
    "dd/mm/yyyy",
  );
  assert.equal(
    wb
      .getWorksheet("Auditorías")
      .getColumn(
        wb.getWorksheet("Auditorías").getRow(1).values.indexOf("UUID interno"),
      ).hidden,
    true,
  );
  assert.equal(
    wb.getWorksheet("Controles").getCell("G2").fill.fgColor.argb,
    "FFFBE5E8",
  );
});
test("respaldo conserva equivalencias e IDs sin multiplicar datos al restaurar", () => {
  const d = fixture(),
    a = visit(d, "2026-12-02");
  observed(a);
  a.status = "completed";
  const linked = linkControls(d, d.controls[1].id, d.controls[0].id, {
      confirmed: true,
    }),
    backup = { format: "capo-backup", version: 1, data: linked };
  const restored = validateBackup(JSON.parse(JSON.stringify(backup)));
  assert.deepEqual(restored.controlLinks, linked.controlLinks);
  assert.deepEqual(metrics(restored), metrics(d));
  assert.equal(restored.audits[0].id, a.id);
});
test("configuración de instalación limpia no hereda sucursales ni auditorías del equipo de pruebas", () => {
  const dirty = fixture();
  visit(dirty);
  const clean = migrateOfficialChecklist(initialData()).data;
  assert.equal(clean.controls.length, 51);
  assert.equal(clean.sectors.length, 5);
  assert.equal(clean.branches.length, 0);
  assert.equal(clean.audits.length, 0);
  assert.equal(dirty.audits.length, 1);
});
