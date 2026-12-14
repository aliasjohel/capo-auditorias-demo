import { test, expect } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
import { initialData, createAudit, uid } from "../../src/domain.js";
import { migrateOfficialChecklist } from "../../src/checklist.js";
const png =
  "data:image/png;base64," +
  (await readFile("public/icon-192.png")).toString("base64");
const clip = await readFile("tests/fixtures/demo-video.webm");
function fixture({ long = false } = {}) {
  const d = migrateOfficialChecklist(initialData()).data;
  d.controls = d.controls.slice(0, 2);
  d.branches = [
    { id: uid(), name: "DEMO · Informe reservado", code: "0001", active: true },
  ];
  const a = createAudit(d, {
    branchId: d.branches[0].id,
    date: "2026-12-11",
    startTime: "09:00",
    auditor: "DEMO · Auditor",
    responsible: "DEMO · Encargado",
    general: "DEMO · Nota general del control",
  });
  a.status = "completed";
  a.items[0].status = "observed";
  a.items[0].observation = long
    ? "DEMO · Observación larga con ñ, acentos y € 125. ".repeat(450)
    : "DEMO · Observación con ñ, á y € 125.";
  a.items[0].followup = "informed";
  a.items[0].claim = "DEMO · Se informó al responsable";
  a.items[0].videos = [
    {
      id: uid(),
      name: "demo-video.webm",
      type: "video/webm",
      size: clip.length,
      duration: 2,
      data: "data:video/webm;base64," + clip.toString("base64"),
      description: "DEMO · Video del control",
      createdAt: new Date().toISOString(),
    },
  ];
  a.items[0].photos = [
    { id: uid(), data: png, description: "DEMO · Evidencia fotográfica" },
  ];
  a.managerFeedback = "DEMO · Comentarios del encargado";
  a.managerSignature = {
    name: "DEMO · Firmante",
    signedAt: "2026-12-11T12:00:00Z",
    data: png,
  };
  d.audits = [a];
  return d;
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
  await p.goto("/?origen=aliasjohel.github.io/ruta-tecnica");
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
  await p.getByRole("button", { name: label, exact: true }).click();
}
async function preview(p) {
  await nav(p, "Informes");
  await p.getByRole("button", { name: "Generar informe", exact: true }).click();
}
test("Imprimir PDF abre el documento generado, sin imprimir el HTML de la aplicación", async ({
  page: p,
}, info) => {
  await seed(p, fixture());
  const before = JSON.stringify(await state(p));
  await preview(p);
  await p.evaluate(() => {
    window.__htmlPrint = 0;
    window.print = () => window.__htmlPrint++;
  });
  const opened = p.waitForEvent("popup");
  await p.getByRole("button", { name: "Imprimir PDF", exact: true }).click();
  const viewer = await opened;
  await expect.poll(() => viewer.url(), { timeout: 15000 }).toMatch(/^blob:/);
  const bytes = await p.evaluate(
    async (url) =>
      Array.from(new Uint8Array(await (await fetch(url)).arrayBuffer())),
    viewer.url(),
  );
  await writeFile(
    info.outputPath("CAPO-PDF-visor-impresion.pdf"),
    Buffer.from(bytes),
  );
  expect(await p.evaluate(() => window.__htmlPrint)).toBe(0);
  expect(JSON.stringify(await state(p))).toBe(before);
  await viewer.close();
});
test("PDF directo con logo, fotos y firma; respaldo de impresión sin URL con encabezados automáticos activados", async ({
  page: p,
  context,
}, info) => {
  await seed(p, fixture());
  const before = JSON.stringify(await state(p));
  await preview(p);
  await expect(
    p.getByRole("button", { name: "Descargar PDF", exact: true }),
  ).toBeVisible();
  await expect(
    p.getByRole("button", { name: "Imprimir / guardar PDF", exact: true }),
  ).toHaveCount(0);
  const download = p.waitForEvent("download");
  await p.getByRole("button", { name: "Descargar PDF", exact: true }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^CAPO Auditorías - Informe - .*\.pdf$/);
  await file.saveAs(info.outputPath("CAPO-PDF-sin-url.pdf"));
  expect((await readFile(await file.path())).subarray(0, 4).toString()).toBe(
    "%PDF",
  );
  await p.pdf({
    path: info.outputPath("CAPO-impresion-HTML-encabezados-activos.pdf"),
    format: "A4",
    preferCSSPageSize: true,
    displayHeaderFooter: true,
    printBackground: true,
  });
  await p.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  const offline = p.waitForEvent("download");
  await p.getByRole("button", { name: "Descargar PDF", exact: true }).click();
  await (await offline).saveAs(info.outputPath("CAPO-PDF-offline.pdf"));
  expect(JSON.stringify(await state(p))).toBe(before);
  await context.setOffline(false);
});
test("PDF largo pagina texto, imágenes y firma; impresión usa PDF y no la página de CAPO", async ({
  page: p,
}, info) => {
  await seed(p, fixture({ long: true }));
  await preview(p);
  const download = p.waitForEvent("download");
  await p.getByRole("button", { name: "Descargar PDF", exact: true }).click();
  await (await download).saveAs(info.outputPath("CAPO-PDF-largo.pdf"));
  await p.evaluate(() => {
    window.__htmlPrint = 0;
    window.print = () => {
      window.__htmlPrint++;
    };
    window.open = () => null;
  });
  const fallback = p.waitForEvent("download");
  await p.keyboard.press("Control+p");
  await (await fallback).saveAs(info.outputPath("CAPO-PDF-impresion.pdf"));
  expect(await p.evaluate(() => window.__htmlPrint)).toBe(0);
});
test("Buscar actualizaciones comprueba manifiesto en red, iconos e identidad sin borrar estado ni cachés ajenos", async ({
  page: p,
  context,
}) => {
  await seed(p, fixture());
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload();
  await expect(p.locator("h1")).toBeVisible();
  const before = JSON.stringify(await state(p));
  await p.evaluate(async () => {
    await (
      await caches.open("otra-app-no-tocar")
    ).put("/reserva", new Response("conservar"));
  });
  await nav(p, "Copias de seguridad");
  await p
    .getByRole("button", { name: "Buscar actualizaciones", exact: true })
    .click();
  await expect(p.locator("#update-status")).toContainText(
    "Manifiesto e icono definitivo verificados",
    { timeout: 20000 },
  );
  const manifest = await p.evaluate(async () => {
    const response = await fetch(
      document.querySelector("link[rel=manifest]").href,
      { cache: "no-store" },
    );
    return {
      manifest: await response.json(),
      source: response.headers.get("X-CAPO-Manifest-Source"),
    };
  });
  expect(manifest.source).toBe("network");
  expect(manifest.manifest.id).toBe("/capo-auditorias-demo/");
  expect(manifest.manifest.name).toBe("CAPO Auditorías");
  expect(manifest.manifest.short_name).toBe("CAPO Auditorías");
  expect(manifest.manifest.icons[0].src).toContain("demo4-4d0f2e06");
  await p.getByText("Actualizar el icono en Android", { exact: true }).click();
  await expect(p.locator(".icon-help")).toContainText(
    "Revisar actualización de la aplicación",
  );
  await context.setOffline(true);
  await p
    .getByRole("button", { name: "Buscar actualizaciones", exact: true })
    .click();
  await expect(p.locator("#update-status")).toContainText(
    /conexión|Sin conexión/,
  );
  const offline = await p.evaluate(async () => {
    const r = await fetch(document.querySelector("link[rel=manifest]").href);
    return {
      source: r.headers.get("X-CAPO-Manifest-Source"),
      m: await r.json(),
    };
  });
  expect(offline.source).toBe("cache");
  expect(offline.m.id).toBe("/capo-auditorias-demo/");
  expect(await p.evaluate(() => caches.has("otra-app-no-tocar"))).toBe(true);
  expect(JSON.stringify(await state(p))).toBe(before);
  await context.setOffline(false);
});
