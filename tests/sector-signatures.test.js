import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { initialData, createAudit, validateBackup } from "../src/domain.js";
import {
  setSectorSignature,
  invalidateChangedSectorSignatures,
} from "../src/sector-signatures.js";
import { selectReport, reportHTML } from "../src/reports.js";
import { workbook } from "../src/export.js";
import { pdfDefinition } from "../src/pdf.js";
import {
  mediaWire,
  hydrateRecord,
  withoutMedia,
} from "../src/multiuser/media.js";
const png =
  "data:image/png;base64," +
  (await readFile("public/icon-192.png")).toString("base64");
function fixture() {
  const d = initialData();
  d.branches = [
    {
      id: crypto.randomUUID(),
      name: "ACEPTACIÓN · Firma",
      active: true,
      code: "TEST",
    },
  ];
  d.sectors = ["Caja", "Salón"].map((name, order) => ({
    id: crypto.randomUUID(),
    name,
    order,
    active: true,
  }));
  d.controls = d.sectors.map((s) => ({
    id: crypto.randomUUID(),
    name: s.name === "Caja" ? "Control de Caja" : "Libro de actas",
    sectorId: s.id,
    active: true,
    order: 0,
    branchIds: [],
  }));
  const a = createAudit(d, {
    branchId: d.branches[0].id,
    date: "2026-12-13",
    startTime: "10:00",
    auditor: "Auditor sintético",
    responsible: "Encargado",
    general: "",
  });
  a.status = "completed";
  a.items.forEach((i) => {
    i.status = "observed";
    i.observation = "Revisión sintética";
  });
  d.audits = [a];
  return {
    d,
    a,
    sign: (n, name) =>
      setSectorSignature(a, d.sectors[n].id, {
        name,
        signedAt: new Date().toISOString(),
        data: png,
      }),
  };
}
test("firmas: dos sectores y dos auditorías conservan sus identidades y solo se invalida el sector editado", () => {
  const { d, a, sign } = fixture(),
    other = structuredClone(a);
  other.id = crypto.randomUUID();
  a.managerSignature = {
    name: "Encargado anterior",
    signedAt: new Date().toISOString(),
    data: png,
  };
  sign(0, "Auditor Caja");
  sign(1, "Auditor Salón");
  setSectorSignature(other, d.sectors[0].id, {
    name: "Otro usuario",
    signedAt: new Date().toISOString(),
    data: png,
  });
  sign(0, "Caja corregida");
  assert.equal(a.sectorSignatures.length, 2);
  assert.equal(
    a.sectorSignatures.find((s) => s.sectorName === "Salón").name,
    "Auditor Salón",
  );
  assert.equal(other.sectorSignatures[0].name, "Otro usuario");
  assert.equal(a.managerSignature.name, "Encargado anterior");
  a.items[0].observation = "Cambio de Caja";
  assert.equal(invalidateChangedSectorSignatures(a), true);
  assert.deepEqual(
    a.sectorSignatures.map((s) => s.sectorName),
    ["Salón"],
  );
  a.general = "Nota general";
  assert.equal(invalidateChangedSectorSignatures(a), false);
});
test("respaldo: conserva firmas anteriores y nuevas y rechaza duplicados, sectores ajenos y SVG", () => {
  const { d, a, sign } = fixture(),
    check = () =>
      validateBackup({ format: "capo-backup", version: 1, data: d });
  assert.doesNotThrow(check);
  sign(0, "Auditor");
  assert.doesNotThrow(check);
  const valid = structuredClone(a.sectorSignatures);
  a.sectorSignatures.push(valid[0]);
  assert.throws(check, /Firma/);
  a.sectorSignatures = structuredClone(valid);
  a.sectorSignatures[0].sectorId = crypto.randomUUID();
  assert.throws(check, /Firma/);
  a.sectorSignatures = structuredClone(valid);
  a.sectorSignatures[0].data = "data:image/svg+xml;base64,PHN2Zz4=";
  assert.throws(check, /Firma/);
});
test("informes individuales y generales conservan dos firmas; extractos no filtran otra firma de sector", async () => {
  const { d, a, sign } = fixture();
  sign(0, "Auditor Caja");
  sign(1, "Auditor Salón");
  a.managerSignature={name:'Encargado sintético',signedAt:'2026-12-14T12:00:00Z',data:png};
  const original=JSON.stringify(d);
  const all = selectReport(d, {}, { auditId: a.id });
  assert.equal(all[0].sectorSignatures.length, 2);
  assert.equal(
    (reportHTML(all).match(/class="sector-auditor-signature"/g) || []).length,
    2,
  );
  const sector = selectReport(
    d,
    {},
    { auditId: a.id, audience: "sector", sectorId: d.sectors[0].id },
  );
  assert.equal(sector[0].sectorSignatures.length, 1);
  assert.ok(!reportHTML(sector).includes("Auditor Salón"));
  assert.ok(!/manuscrita|certificada/i.test(reportHTML(all)));
  assert.ok(reportHTML(all).includes('alt="Firma del encargado"'));
  const wb = await workbook(all);
  assert.equal(wb.creator,"CAPO Auditorías");
  assert.equal(wb.title,"CAPO Auditorías");
  assert.ok(!/>[^<>]*CAPO[^<>]*DEMO/i.test(reportHTML(all)));
  assert.ok(reportHTML(all).includes('class="eyebrow">CAPO Auditorías</span>'));
  assert.equal(wb.worksheets.length, 1);
  assert.equal(wb.worksheets[0].rowCount, 3);
  assert.equal(wb.worksheets[0].getImages().length, 4);
  assert.equal(wb.worksheets[0].getRow(2).getCell('Firma del encargado').value,'Firma del encargado');
  for(const image of wb.worksheets[0].getImages())assert.equal(wb.getImage(image.imageId).base64,png);
  const pdf = JSON.stringify(await pdfDefinition(all));
  assert.ok(pdf.includes("Auditor Caja"));
  assert.ok(pdf.includes("Auditor Salón"));
  assert.ok(pdf.includes('Firma del auditor · Caja'));
  assert.ok(pdf.includes('Firma del encargado'));
  assert.ok(!/manuscrita|certificada/i.test(pdf));
  assert.ok(
    !JSON.stringify(await pdfDefinition(sector)).includes("Auditor Salón"),
  );
  const empty = structuredClone(a);
  empty.items = [];
  const emptyWb = await workbook([empty]);
  assert.equal(emptyWb.worksheets[0].getImages().length, 2);
  assert.equal(JSON.stringify(d),original,'HTML, Excel y PDF no modifican firmas ni datos originales');
});
test("resolución se muestra en el propio control sin copiar nombres o crear registros", () => {
  const { d, a } = fixture();
  const report = reportHTML(selectReport(d, {}, { auditId: a.id }), {
    resolution: () => "<button>Marcar solucionada</button>",
  });
  assert.equal((report.match(/Libro de actas/g) || []).length, 1);
  assert.equal((report.match(/Marcar solucionada/g) || []).length, 2);
  assert.equal(d.audits.length, 1);
  assert.equal(a.items.length, 2);
});
test("sincronización conserva cada firma y recuperar sin medios no deja firmas inválidas", async () => {
  const { a, sign } = fixture();
  sign(0, "Caja");
  sign(1, "Salón");
  const record = { id: a.id, kind: "audit", payload: a };
  const wire = await mediaWire(record),
    hydrated = await hydrateRecord(wire.record, async (p) => wire.files.get(p));
  assert.deepEqual(hydrated.payload.sectorSignatures, a.sectorSignatures);
  assert.equal(withoutMedia(hydrated).payload.sectorSignatures, undefined);
});
