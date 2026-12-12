import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  initialData,
  createAudit,
  uid,
  FOLLOWUPS,
  hasIntervention,
  validateBackup,
  filtered,
} from "../src/domain.js";
import { selectReport, reportHTML } from "../src/reports.js";
import { workbook } from "../src/export.js";
import {
  validateVideoFile,
  videoLimits,
  verifyVideoIntegrity,
} from "../src/video.js";
function fixture() {
  const d = initialData();
  d.branches = [
    { id: uid(), name: "DEMO · Centro", active: true, code: "0001" },
  ];
  d.controls = Array.from({ length: 10 }, (_, n) => ({
    id: uid(),
    name: `DEMO · Control ${n}`,
    sectorId: d.sectors[n % 2].id,
    active: true,
    order: n,
    branchIds: [],
  }));
  const a = createAudit(d, {
    branchId: d.branches[0].id,
    date: "2026-12-11",
    startTime: "10:00",
    auditor: "DEMO · Auditor",
    responsible: "DEMO · Encargado",
  });
  a.status = "completed";
  d.audits = [a];
  return { d, a };
}
function video() {
  return {
    id: uid(),
    kind: "video",
    name: "DEMO.webm",
    type: "video/webm",
    size: 3,
    duration: 2,
    data: "data:video/webm;base64,AQID",
    createdAt: new Date().toISOString(),
    description: "DEMO · Video",
  };
}
test("intervención: excluye OK/No aplica/pendientes vacíos y reconoce toda acción, incluidas resoluciones revertidas y videos", () => {
  const { a } = fixture();
  for (const status of ["pending", "ok", "na"])
    assert.equal(hasIntervention({ ...a.items[0], status }), false);
  for (const action of [
    { status: "observed" },
    { observation: "comentario" },
    { photos: [{}] },
    { videos: [video()] },
    { followup: "informed" },
    { claim: "Se informó" },
    { resolution: "solved" },
    { resolutionEvents: [{ to: "pending" }] },
    { resolutionUpdatedAt: "2026-12-11" },
    { previousId: uid() },
  ])
    assert.equal(hasIntervention({ ...a.items[0], ...action }), true);
});
test("filtros y todos los alcances usan la misma intersección sin modificar originales ni mostrar identificadores", () => {
  const { d, a } = fixture();
  a.items[0].status = "observed";
  a.items[0].observation = "DEMO incidencia";
  a.items[0].followup = "pending_authorization";
  a.items[1].observation = "DEMO otro sector";
  a.items[2].videos = [video()];
  a.items[3].status = "ok";
  const before = JSON.stringify(d);
  const f = { sector: a.items[0].sectorId, followup: "pending_authorization" };
  for (const scope of ["all", "filtered", "observed"])
    assert.deepEqual(
      selectReport(d, f, { scope })[0].items.map((i) => i.id),
      [a.items[0].id],
    );
  assert.equal(filtered(d, { followup: "informed" }).length, 0);
  const html = reportHTML(selectReport(d, f));
  assert.ok(html.includes("Pendiente de autorización"));
  assert.ok(!html.includes("CA-"));
  assert.ok(!html.includes(a.id));
  assert.equal(JSON.stringify(d), before);
  assert.equal(selectReport(d, { branch: uid() }, { auditId: a.id }).length, 0);
});
test("sin incidencias informa una selección vacía y genera Excel válido de una hoja con encabezados/filtros", async () => {
  const { d } = fixture();
  const reports = selectReport(d);
  assert.equal(reports.length, 0);
  assert.match(reportHTML(reports), /Sin controles con intervención/);
  const wb = await workbook(reports);
  assert.deepEqual(
    wb.worksheets.map((s) => s.name),
    ["Controles"],
  );
  assert.equal(wb.worksheets[0].rowCount, 1);
  assert.ok(wb.worksheets[0].autoFilter);
  assert.equal(wb.worksheets[0].views[0].ySplit, 1);
});
test("seguimiento nuevo y videos son opcionales en respaldos previos y conservan relaciones históricas exactamente", async () => {
  const { d, a } = fixture();
  a.items[0].status = "observed";
  a.items[0].observation = "DEMO";
  a.items[0].relation = "recurrence";
  a.items[0].previousId = uid();
  const old = structuredClone(d);
  delete old.audits[0].items[0].followup;
  assert.deepEqual(
    validateBackup({ format: "capo-backup", version: 1, data: old }),
    old,
  );
  a.items[0].followup = "pending_management";
  a.items[0].videos = [video()];
  assert.deepEqual(
    validateBackup({ format: "capo-backup", version: 1, data: d }),
    d,
  );
  const invalid = structuredClone(d);
  invalid.audits[0].items[0].followup = "otro";
  assert.throws(() =>
    validateBackup({ format: "capo-backup", version: 1, data: invalid }),
  );
  a.items[0].videos[0].checksum = "0".repeat(64);
  await assert.rejects(() => verifyVideoIntegrity(d), /dañado/);
  a.items[0].videos[0].size = 1;
  assert.throws(
    () => validateBackup({ format: "capo-backup", version: 1, data: d }),
    /video inválida/,
  );
  assert.deepEqual(Object.values(FOLLOWUPS), [
    "Informado",
    "Pendiente de gestión",
    "Pendiente de autorización",
  ]);
});
test("límites iniciales y configurables: rechaza duración/tamaño/tipo inválido sin borrar videos existentes", () => {
  const file = { type: "video/mp4", size: 20 * 1024 * 1024 };
  validateVideoFile(file, 30);
  assert.deepEqual(videoLimits({}), { seconds: 30, megabytes: 20 });
  assert.throws(() => validateVideoFile(file, 31), /30 segundos/);
  assert.throws(
    () => validateVideoFile({ ...file, size: file.size + 1 }, 2),
    /20 MB/,
  );
  assert.throws(() => validateVideoFile(file, Infinity), /duración/);
  assert.throws(
    () => validateVideoFile({ ...file, type: "text/html" }, 2),
    /compatible/,
  );
  validateVideoFile(
    file,
    31,
    videoLimits({ videoLimits: { seconds: 60, megabytes: 25 } }),
  );
});
test("Excel incrusta fotos y firma en la misma hoja y referencia videos originales sin UUID ni vínculos temporales", async () => {
  const { d, a } = fixture(),
    png =
      "data:image/png;base64," +
      (await readFile("public/icon-192.png")).toString("base64");
  a.items[0].photos = [{ id: uid(), data: png, description: "DEMO foto" }];
  a.items[0].videos = [video()];
  a.managerSignature = {
    name: "DEMO firma",
    signedAt: new Date().toISOString(),
    data: png,
  };
  const wb = await workbook(selectReport(d), { data: d }),
    sheet = wb.getWorksheet("Controles");
  assert.equal(sheet.rowCount, 2);
  assert.equal(sheet.getImages().length, 2);
  assert.match(sheet.getCell("Z2").value, /CAPO-video-01-DEMO.webm/);
  assert.ok(!JSON.stringify(sheet.getSheetValues()).includes("blob:"));
  assert.ok(!JSON.stringify(sheet.getSheetValues()).includes(a.id));
  assert.ok(!JSON.stringify(sheet.getSheetValues()).includes("CA-"));
});
