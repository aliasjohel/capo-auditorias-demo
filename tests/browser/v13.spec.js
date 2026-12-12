import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import ExcelJS from "exceljs/dist/exceljs.min.js";
import JSZip from "jszip";
import { initialData, createAudit, uid } from "../../src/domain.js";
import { migrateOfficialChecklist } from "../../src/checklist.js";
const bytes = await readFile("tests/fixtures/demo-video.webm");
const photo =
  "data:image/png;base64," +
  (await readFile("public/icon-192.png")).toString("base64");
function fixture(status = "draft") {
  const d = migrateOfficialChecklist(initialData()).data;
  d.branches = [
    {
      id: uid(),
      name: "DEMO · Actualización Alejandro",
      code: "001",
      active: true,
    },
  ];
  d.controls = [
    d.controls[0],
    d.controls[1],
    d.controls[2],
    d.controls[16],
    d.controls[17],
    d.controls[18],
  ];
  const a = createAudit(d, {
    branchId: d.branches[0].id,
    date: "2026-12-11",
    startTime: "10:00",
    auditor: "DEMO · Auditor",
    responsible: "DEMO · Encargado",
    general: "",
  });
  a.status = status;
  d.audits = [a];
  return { d, a };
}
async function state(p) {
  return p.evaluate(
    () =>
      new Promise((resolve) => {
        const r = indexedDB.open("capo-auditorias-demo", 1);
        r.onsuccess = () => {
          const db = r.result,
            q = db.transaction("state").objectStore("state").get("main");
          q.onsuccess = () => {
            resolve(q.result);
            db.close();
          };
        };
      }),
  );
}
async function seed(p, d) {
  await p.goto("/");
  await expect(p.locator("h1")).toBeVisible();
  await p.evaluate(
    (d) =>
      new Promise((resolve) => {
        const r = indexedDB.open("capo-auditorias-demo", 1);
        r.onsuccess = () => {
          const db = r.result,
            tx = db.transaction("state", "readwrite");
          tx.objectStore("state").put(
            { ...d, token: crypto.randomUUID() },
            "main",
          );
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
        };
      }),
    d,
  );
  await p.reload();
  await expect(p.locator("h1")).toBeVisible();
}
async function nav(p, label) {
  if (
    (await p.getByRole("button", { name: "Abrir menú" }).isVisible()) &&
    !(await p
      .locator("#sidebar")
      .evaluate((el) => el.classList.contains("open")))
  )
    await p.getByRole("button", { name: "Abrir menú" }).click();
  await p.getByRole("button", { name: label, exact: true }).click();
}
async function resume(p) {
  await nav(p, "Auditorías en curso");
  await p
    .getByRole("button", { name: "Continuar auditoría", exact: true })
    .click();
}
async function downloaded(p, action) {
  const pending = p.waitForEvent("download");
  await action();
  return await pending;
}
test("un único acceso de inicio, seguimiento nuevo, resolución intacta y persistencia móvil", async ({
  page: p,
}, info) => {
  await p.setViewportSize({ width: 390, height: 844 });
  const { d, a } = fixture();
  await seed(p, d);
  for (const route of ["Inicio", "Auditorías en curso", "Informes"]) {
    await nav(p, route);
    expect(await p.locator("[data-action=nav][data-page=new]").count()).toBe(1);
    await expect(p.locator("#main")).not.toContainText("Nueva auditoría");
  }
  await resume(p);
  const card = p.locator("[data-control]").first();
  await card.getByLabel("Observado", { exact: true }).check();
  await card
    .getByLabel("Observaciones *", { exact: true })
    .fill("DEMO · Revisión requerida");
  expect(
    await card
      .getByLabel("Seguimiento de la incidencia")
      .locator("option")
      .allTextContents(),
  ).toEqual([
    "Sin seguimiento registrado",
    "Informado",
    "Pendiente de gestión",
    "Pendiente de autorización",
  ]);
  expect(
    await card
      .getByLabel("Resolución", { exact: true })
      .locator("option")
      .allTextContents(),
  ).toEqual(["Pendiente", "Solucionada"]);
  for (const value of [
    "informed",
    "pending_management",
    "pending_authorization",
  ]) {
    await card.getByLabel("Seguimiento de la incidencia").selectOption(value);
    await expect
      .poll(async () => (await state(p)).audits[0].items[0].followup)
      .toBe(value);
  }
  expect((await state(p)).audits[0].items[0].relation).toBe("new");
  await p.reload();
  await resume(p);
  await expect(
    p
      .locator("[data-control]")
      .first()
      .getByLabel("Seguimiento de la incidencia"),
  ).toHaveValue("pending_authorization");
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
  await p.screenshot({
    path: info.outputPath("v13-control-movil.png"),
    fullPage: true,
  });
});
test("videos reales: valida límites, reproduce offline, descarga intacta, persiste, respalda y restaura", async ({
  page: p,
  context,
}, info) => {
  const { d } = fixture();
  await seed(p, d);
  await resume(p);
  const upload = p.locator("[data-video-upload]").first();
  await upload.setInputFiles("tests/fixtures/demo-video-largo.webm");
  await expect(p.locator("#toast")).toContainText("30 segundos");
  expect((await state(p)).audits[0].items[0].videos).toBeUndefined();
  await p.evaluate(()=>{window.__estimate=navigator.storage.estimate.bind(navigator.storage);Object.defineProperty(navigator.storage,'estimate',{configurable:true,value:async()=>({usage:900,quota:1000})})});
  await upload.setInputFiles('tests/fixtures/demo-video.webm');await expect(p.locator('#toast')).toContainText('espacio local suficiente');
  expect((await state(p)).audits[0].items[0].videos).toBeUndefined();
  await p.evaluate(()=>Object.defineProperty(navigator.storage,'estimate',{configurable:true,value:window.__estimate}));
  await upload.setInputFiles("tests/fixtures/demo-video.webm");
  await expect(p.locator("video")).toHaveCount(1);
  await p
    .getByLabel("Descripción del video")
    .fill("DEMO · Evidencia de movimiento");
  await expect(p.locator("#save-state")).toHaveText(
    "Guardado en este dispositivo",
  );
  let v = (await state(p)).audits[0].items[0].videos[0];
  expect(v.duration).toBeCloseTo(2, 0);
  expect(v.size).toBe(bytes.length);
  expect(v.checksum).toBe(createHash("sha256").update(bytes).digest("hex"));
  const file = await downloaded(p, () =>
    p
      .getByRole("button", { name: "Descargar video original", exact: true })
      .click(),
  );
  expect(await readFile(await file.path())).toEqual(bytes);
  await p.getByRole("button", { name: "Eliminar video", exact: true }).click();
  await expect(p.locator("video")).toHaveCount(0);
  await p
    .locator("[data-video-upload]")
    .first()
    .setInputFiles("tests/fixtures/demo-video.webm");
  await expect(p.locator("video")).toHaveCount(1);
  expect(
    await p
      .locator("[data-video-upload][capture=environment]")
      .first()
      .getAttribute("accept"),
  ).toBe("video/*");
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload();
  await context.setOffline(true);
  await p.reload();
  await resume(p);
  await p.locator("video").evaluate(async (el) => {
    el.muted = true;
    await el.play();
  });
  await expect
    .poll(() => p.locator("video").evaluate((el) => el.currentTime))
    .toBeGreaterThan(0.1);
  await nav(p, "Copias de seguridad");
  const backup = await downloaded(p, () =>
    p
      .getByRole("button", { name: "Descargar respaldo JSON", exact: true })
      .click(),
  );
  const backupBytes = await readFile(await backup.path());
  const before = JSON.parse(backupBytes);
  expect(before.data.audits[0].items[0].videos[0].size).toBe(bytes.length);
  await p
    .locator("#backup-file")
    .setInputFiles({
      name: "DEMO-video-respaldo.json",
      mimeType: "application/json",
      buffer: backupBytes,
    });
  await p
    .getByRole("button", { name: "Confirmar restauración", exact: true })
    .click();
  await expect(p.getByRole("dialog")).not.toBeVisible();
  expect((await state(p)).audits[0].items[0].videos).toEqual(
    before.data.audits[0].items[0].videos,
  );
  await p.getByLabel("Duración máxima (segundos)").fill("60");
  await p.getByLabel("Tamaño máximo (MB)").fill("1");
  await p.getByRole("button", { name: "Guardar límites de video" }).click();
  await resume(p);
  await p
    .locator("[data-video-upload]")
    .first()
    .setInputFiles({
      name: "grande.webm",
      mimeType: "video/webm",
      buffer: Buffer.alloc(2 * 1024 * 1024),
    });
  await expect(p.locator("#toast")).toContainText("1 MB");
  expect((await state(p)).audits[0].items[0].videos).toHaveLength(1);
  await context.setOffline(false);
});
test("historial, Excel, PDF y compartir usan los mismos controles y adjuntan videos originales sin códigos", async ({
  page: p,
}, info) => {
  const { d, a } = fixture("completed");
  a.items[0].status = "observed";
  a.items[0].observation = "DEMO · Observado";
  a.items[0].followup = "pending_authorization";
  a.items[0].photos = [{ id: uid(), data: photo, description: "DEMO foto" }];
  a.items[1].status = "ok";
  a.items[1].observation = "DEMO · OK con información";
  a.items[2].status = "na";
  a.items[3].videos = [
    {
      id: uid(),
      name: "demo-video.webm",
      type: "video/webm",
      size: bytes.length,
      duration: 2,
      data: "data:video/webm;base64," + bytes.toString("base64"),
      checksum: createHash("sha256").update(bytes).digest("hex"),
      description: "DEMO · Video solo",
      createdAt: new Date().toISOString(),
    },
  ];
  a.items[4].resolution = "solved";
  a.items[4].resolutionEvents = [
    { at: new Date().toISOString(), from: "pending", to: "solved" },
  ];
  a.managerFeedback = "DEMO · Nota del encargado";
  a.managerSignature = {
    data: photo,
    name: "DEMO · Firma",
    signedAt: new Date().toISOString(),
  };
  await seed(p, d);
  const before = JSON.stringify((await state(p)).audits);
  await nav(p, "Cronograma e historial");
  await p.getByRole("button", { name: "Ver detalle", exact: true }).click();
  await expect(p.getByRole("dialog").locator(".detail-control")).toHaveCount(4);
  await expect(p.getByRole("dialog")).not.toContainText("CA-");
  await expect(p.getByRole("dialog")).not.toContainText(a.items[2].name);
  await expect(p.getByRole("dialog")).not.toContainText(a.items[5].name);
  await expect(p.getByRole("dialog").locator(".signature-image")).toHaveCount(
    1,
  );
  await p.getByRole("button", { name: "Cerrar", exact: true }).click();
  await nav(p, "Informes");
  await p
    .getByLabel("Sector", { exact: true })
    .selectOption(a.items[3].sectorId);
  await p.getByRole("button", { name: "Aplicar filtros", exact: true }).click();
  await p.getByRole("button", { name: "Generar informe", exact: true }).click();
  await expect(p.getByRole("dialog").locator("select")).toHaveCount(0);
  await expect(p.getByRole("dialog").locator(".detail-control")).toHaveCount(2);
  const zipDownload = await downloaded(p, () =>
    p
      .getByRole("button", { name: "Descargar informe Excel", exact: true })
      .click(),
  );
  const zip = await JSZip.loadAsync(await readFile(await zipDownload.path()));
  const names = Object.keys(zip.files);
  expect(names.filter((n) => n.endsWith(".webm"))).toHaveLength(1);
  expect(
    await zip.file(names.find((n) => n.endsWith(".webm"))).async("nodebuffer"),
  ).toEqual(bytes);
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(
    await zip.file(names.find((n) => n.endsWith(".xlsx"))).async("nodebuffer"),
  );
  expect(book.worksheets.map((s) => s.name)).toEqual(["Controles"]);
  const sheet = book.worksheets[0];
  expect(sheet.rowCount).toBe(3);
  expect(sheet.autoFilter).toBeTruthy();
  expect(sheet.views[0].ySplit).toBe(1);
  expect(JSON.stringify(sheet.getSheetValues())).not.toContain("CA-");
  expect(JSON.stringify(sheet.getSheetValues())).not.toContain(
    a.items[0].observation,
  );
  expect(sheet.getImages().length).toBe(2);
  await p.evaluate(() => {
    Object.defineProperty(navigator, "canShare", {
      configurable: true,
      value: () => true,
    });
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async ({ files }) => {
        window.__shared = await Promise.all(
          files.map(async (f) => ({
            name: f.name,
            type: f.type,
            size: f.size,
            hash: [
              ...new Uint8Array(
                await crypto.subtle.digest("SHA-256", await f.arrayBuffer()),
              ),
            ]
              .map((b) => b.toString(16).padStart(2, "0"))
              .join(""),
          })),
        );
      },
    });
  });
  await p
    .getByRole("button", { name: "Compartir informe", exact: true })
    .click();
  await expect.poll(() => p.evaluate(() => window.__shared?.length)).toBe(2);
  expect(
    (await p.evaluate(() => window.__shared)).find(
      (f) => f.type === "video/webm",
    ).hash,
  ).toBe(createHash("sha256").update(bytes).digest("hex"));
  const pdf = info.outputPath("DEMO-v13-informe.pdf");
  await p.pdf({
    path: pdf,
    format: "A4",
    printBackground: true,
    preferCSSPageSize: true,
    displayHeaderFooter: false,
  });
  await p.getByRole('button',{name:'Compartir PDF y videos',exact:true}).click();
  await expect
    .poll(() => p.evaluate(() => window.__shared?.[0]?.type))
    .toBe("application/pdf");
  expect((await p.evaluate(() => window.__shared)).length).toBe(2);
  await p.getByRole("button", { name: "Cerrar", exact: true }).click();
  await expect(p.getByLabel("Sector", { exact: true })).toHaveValue(
    a.items[3].sectorId,
  );
  expect(JSON.stringify((await state(p)).audits)).toBe(before);
});
test("sin controles intervenidos: informe breve, Excel vacío válido y filtros persistentes sin duplicación", async ({
  page: p,
}) => {
  const { d, a } = fixture("completed");
  a.items.forEach((i, n) => (i.status = n % 2 ? "ok" : "na"));
  await seed(p, d);
  await nav(p, "Informes");
  await p.getByRole("button", { name: "Generar informe", exact: true }).click();
  await expect(p.getByRole("dialog")).toContainText(
    "Sin controles con intervención",
  );
  await expect(p.locator(".detail-control")).toHaveCount(0);
  const dl = await downloaded(p, () =>
    p.getByRole("button", { name: "Descargar informe Excel" }).click(),
  );
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await readFile(await dl.path()));
  expect(wb.worksheets).toHaveLength(1);
  expect(wb.worksheets[0].rowCount).toBe(1);
});
