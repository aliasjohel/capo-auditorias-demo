import { test, expect } from "@playwright/test";
import ExcelJS from "exceljs/dist/exceljs.min.js";
import { readFile } from "node:fs/promises";
async function nav(p, name) {
  const b = p.getByRole("button", { name, exact: true }).first();
  if (
    (await p.getByRole("button", { name: "Abrir menú" }).isVisible()) &&
    !(await p
      .locator("#sidebar")
      .evaluate((el) => el.classList.contains("open")))
  )
    await p.getByRole("button", { name: "Abrir menú" }).click();
  await b.click();
}
async function setup(p) {
  await p.goto("/");
  await expect(p.locator("h1")).toBeVisible();
  // Configuración mínima de un usuario anterior, en un perfil temporal aislado.
  // La instalación/migración de los 51 oficiales se prueba por separado.
  await p.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const r = indexedDB.open("capo-auditorias-demo", 1);
        r.onsuccess = () => {
          const db = r.result,
            tx = db.transaction("state", "readwrite"),
            s = tx.objectStore("state"),
            get = s.get("main");
          get.onsuccess = () => {
            const d = get.result;
            d.controls = [];
            const names = [
              "Caja",
              "Salón y vidrieras",
              "Depósito",
              "Mantenimiento",
              "Sistema",
            ];
            d.sectors.forEach((sector, i) => (sector.name = names[i]));
            d.token = crypto.randomUUID();
            s.put(d, "main");
          };
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
  );
  await p.reload();
  await nav(p, "Configuración");
  await p.getByRole("button", { name: "Agregar", exact: true }).click();
  await p.getByLabel("Nombre *", { exact: true }).fill("DEMO · Centro");
  await p.getByLabel("Código identificador").fill("DEMO-01");
  await p.getByRole("button", { name: "Guardar", exact: true }).click();
  await p
    .getByRole("button", { name: "Puntos de control", exact: true })
    .click();
  await p.getByRole("button", { name: "Agregar", exact: true }).click();
  await p
    .getByLabel("Nombre *", { exact: true })
    .fill("DEMO · Arqueo de prueba");
  await p
    .getByLabel("Sector *", { exact: true })
    .selectOption({ label: "Caja" });
  await p
    .getByLabel("Descripción", { exact: true })
    .fill("Control ficticio para pruebas; no es una planilla oficial.");
  await p.getByRole("button", { name: "Guardar", exact: true }).click();
}
async function start(p) {
  await nav(p, "Iniciar control");
  await p
    .getByLabel("Sucursal *", { exact: true })
    .selectOption({ label: "DEMO-01 · DEMO · Centro" });
  await p.getByLabel("Nombre del auditor *").fill("DEMO · Auditor");
  const index = await p.evaluate(
    () =>
      new Promise((resolve) => {
        const r = indexedDB.open("capo-auditorias-demo", 1);
        r.onsuccess = () => {
          const db = r.result,
            q = db.transaction("state").objectStore("state").get("main");
          q.onsuccess = () => {
            resolve(q.result.audits.length);
            db.close();
          };
        };
      }),
  );
  await p
    .getByLabel("Hora de inicio *", { exact: true })
    .fill(`09:${String(index).padStart(2, "0")}`);
  await p.getByRole("button", { name: "Comenzar auditoría" }).click();
  await expect(p.locator("h1")).toHaveText("DEMO · Centro");
}
async function finish(p) {
  await p.getByRole("button", { name: "Revisar y finalizar" }).click();
  if (await p.locator("#confirm-pending").isVisible())
    await p.locator("#confirm-pending").check();
  await p.getByRole("button", { name: "Confirmar finalización" }).click();
  await expect(p.locator("h1")).toHaveText("Cronograma e historial");
}
test("flujo completo: persistencia, evidencia, validación, historial y Excel", async ({
  page: p,
}, info) => {
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await setup(p);
  await start(p);
  await p.getByLabel("Observado", { exact: true }).check();
  await p.getByRole("button", { name: "Revisar y finalizar" }).click();
  await expect(p.getByRole("dialog")).toContainText(
    "describí la irregularidad",
  );
  await p.getByRole("button", { name: "Volver al checklist" }).click();
  await p
    .getByLabel("Observaciones *", { exact: true })
    .fill("DEMO · Diferencia de prueba de $100");
  await p
    .locator("input[data-photo-upload]")
    .first()
    .setInputFiles("public/icon-192.png");
  await expect(p.locator(".photo img")).toHaveCount(1);
  await p
    .getByLabel("Descripción de evidencia")
    .fill("DEMO · evidencia ficticia");
  await expect(p.locator("#save-state")).toHaveText(
    "Guardado en este dispositivo",
  );
  await p.reload();
  await nav(p, "Auditorías en curso");
  await p.getByRole("button", { name: "Continuar auditoría" }).click();
  await expect(p.getByLabel("Observaciones *", { exact: true })).toHaveValue(
    "DEMO · Diferencia de prueba de $100",
  );
  await expect(p.locator(".photo img")).toHaveCount(1);
  await finish(p);
  const dl = p.waitForEvent("download");
  await p.getByRole("button", { name: "Exportar Excel", exact: true }).click();
  const file = await dl;
  const path = await file.path();
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await readFile(path));
  expect(wb.getWorksheet("Controles").getCell("H2").value).toContain("$100");
  expect(wb.getWorksheet("Controles").getImages().length).toBe(1);
  await start(p);
  await p.getByRole("button", { name: "Ver historial", exact: true }).click();
  await expect(p.getByRole("dialog")).toContainText("Diferencia de prueba");
  await expect(p.getByRole("dialog").locator("img")).toHaveCount(1);
  await p
    .getByRole("button", { name: "Marcar solucionada", exact: true })
    .click();
  await expect(p.getByRole("dialog")).toContainText("Resolución: Solucionada");
  await p
    .getByRole("button", { name: "Marcar pendiente", exact: true })
    .click();
  await expect(p.getByRole("dialog")).toContainText("Resolución: Pendiente");
  await p.getByRole("button", { name: "Cerrar", exact: true }).click();
  await p.getByLabel("Observado", { exact: true }).check();
  await p
    .getByLabel("Observaciones *", { exact: true })
    .fill("DEMO · Incidencia repetida");
  await p.getByRole("button", { name: "Ver historial", exact: true }).click();
  await p.getByRole("button", { name: "Vincular como reincidencia" }).click();
  await expect(p.getByLabel("Seguimiento de la incidencia")).toHaveValue(
    "",
  );
  await p.getByLabel('Seguimiento de la incidencia').selectOption('informed');
  await finish(p);
  await p.getByLabel("Sector", { exact: true }).selectOption({ label: "Caja" });
  await p.getByLabel("Incidencias reincidentes", { exact: true }).check();
  await p.getByRole("button", { name: "Aplicar filtros" }).click();
  await expect(p.locator("tbody tr")).toHaveCount(1);
  await expect(p.locator("tbody")).toContainText("Incidencia repetida");
  await nav(p, "Inicio");
  await expect(p.locator(".stat").first().locator("strong")).toHaveText("2");
  await p.screenshot({ path: info.outputPath("desktop.png"), fullPage: true });
  expect(errors).toEqual([]);
});
test("offline real con service worker y auditoría preservada", async ({
  page: p,
  context,
}) => {
  await setup(p);
  await start(p);
  await p.getByLabel("OK", { exact: true }).check();
  await expect(p.locator("#save-state")).toHaveText(
    "Guardado en este dispositivo",
  );
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload();
  await expect
    .poll(() => p.evaluate(() => !!navigator.serviceWorker.controller))
    .toBe(true);
  await context.setOffline(true);
  await p.reload();
  await expect(p.getByText("Sin red detectada", { exact: true })).toBeVisible();
  await nav(p, "Auditorías en curso");
  await p.getByRole("button", { name: "Continuar auditoría" }).click();
  await expect(p.getByLabel("OK", { exact: true })).toBeChecked();
  await finish(p);
  const download = p.waitForEvent("download");
  await p.getByRole("button", { name: "Exportar Excel", exact: true }).click();
  expect((await download).suggestedFilename()).toMatch(/\.xlsx$/);
  await context.setOffline(false);
});
test("móvil: sin desbordamiento y navegación táctil", async ({
  page: p,
}, info) => {
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto("/");
  await expect(p.locator("h1")).toHaveText("Cada control cuenta.");
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
  await p.getByRole("button", { name: "Abrir menú" }).click();
  await nav(p, "Iniciar control");
  await expect(p.getByLabel("Sucursal *", { exact: true })).toBeVisible();
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
  await p.screenshot({ path: info.outputPath("mobile.png"), fullPage: true });
});
test("modificar checklist conserva auditoría finalizada; backup valida y no duplica", async ({
  page: p,
}) => {
  await setup(p);
  await start(p);
  await p.getByLabel("OK", { exact: true }).check();
  await p.getByLabel('Observaciones',{exact:true}).fill('DEMO · Nota para conservar el detalle histórico');
  await finish(p);
  await nav(p, "Configuración");
  await p
    .getByRole("button", { name: "Puntos de control", exact: true })
    .click();
  await p.getByRole("button", { name: "Editar", exact: true }).click();
  await p.getByLabel("Nombre *", { exact: true }).fill("DEMO · Nombre nuevo");
  await p.getByRole("button", { name: "Guardar", exact: true }).click();
  await nav(p, "Cronograma e historial");
  await p.getByRole("button", { name: "Ver detalle", exact: true }).click();
  await expect(p.getByRole("dialog")).toContainText("DEMO · Arqueo de prueba");
  await expect(p.getByRole("dialog")).not.toContainText("DEMO · Nombre nuevo");
  await p.getByRole("button", { name: "Cerrar", exact: true }).click();
  await nav(p, "Copias de seguridad");
  const download = p.waitForEvent("download");
  await p.getByRole("button", { name: "Descargar respaldo JSON" }).click();
  const file = await download;
  await p.locator("#backup-file").setInputFiles(await file.path());
  await expect(p.getByRole("dialog")).toContainText("0 registros nuevos");
  await p.getByRole("button", { name: "Confirmar restauración" }).click();
  await expect(p.getByRole("dialog")).not.toBeVisible();
  await nav(p, "Cronograma e historial");
  await expect(p.locator("tbody tr")).toHaveCount(1);
});
test("dictado simulado exige revisar y confirmar antes de guardar", async ({
  page: p,
}) => {
  await p.addInitScript(() => {
    window.SpeechRecognition = class {
      start() {
        window.__speechLang = this.lang;
        this.onstart?.();
        this.onresult?.({
          resultIndex: 0,
          results: [
            Object.assign([{ transcript: "DEMO · código 001, importe 150" }], {
              isFinal: true,
            }),
          ],
        });
      }
      stop() {
        this.onend?.();
      }
    };
  });
  await setup(p);
  await start(p);
  await p.getByLabel("Observaciones", { exact: true }).fill("Texto manual.");
  await p.getByRole("button", { name: "Dictar", exact: true }).click();
  await expect(p.locator("#speech-text")).toHaveValue(
    "DEMO · código 001, importe 150",
  );
  await expect(p.getByLabel("Observaciones", { exact: true })).toHaveValue(
    "Texto manual.",
  );
  expect(await p.evaluate(() => window.__speechLang)).toBe("es-AR");
  await p.getByRole("button", { name: "Detener", exact: true }).click();
  await p.getByRole("button", { name: "Confirmar texto", exact: true }).click();
  await expect(p.getByLabel("Observaciones", { exact: true })).toHaveValue(
    "Texto manual. DEMO · código 001, importe 150",
  );
});
test("checklist y evidencias usables en pantalla móvil", async ({
  page: p,
}, info) => {
  await p.setViewportSize({ width: 390, height: 844 });
  await setup(p);
  await start(p);
  await p.getByLabel("Observado", { exact: true }).check();
  await p
    .getByLabel("Observaciones *", { exact: true })
    .fill("DEMO · Observación desde móvil");
  await p
    .locator("input[data-photo-upload]")
    .first()
    .setInputFiles("public/icon-192.png");
  await expect(p.locator(".photo img")).toHaveCount(1);
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
  await p.screenshot({
    path: info.outputPath("mobile-checklist.png"),
    fullPage: true,
  });
  await p.getByRole("button", { name: "Eliminar foto", exact: true }).click();
  await expect(p.locator(".photo img")).toHaveCount(0);
  await finish(p);
});
test("dos ventanas detectan conflicto sin sobrescribir los datos guardados", async ({
  page: p,
  context,
}) => {
  await setup(p);
  const second = await context.newPage();
  await second.goto("/");
  await nav(second, "Configuración");
  await nav(p, "Configuración");
  await p.getByRole("button", { name: "Sucursales", exact: true }).click();
  await p.getByRole("button", { name: "Agregar", exact: true }).click();
  await p
    .getByLabel("Nombre *", { exact: true })
    .fill("DEMO · Cambio en primera ventana");
  await p.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(p.locator("#save-state")).toHaveText(
    "Guardado en este dispositivo",
  );
  await second.getByRole("button", { name: "Agregar", exact: true }).click();
  await second
    .getByLabel("Nombre *", { exact: true })
    .fill("DEMO · Cambio obsoleto");
  await second.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(second.locator("#toast")).toContainText("Otro tab o ventana");
  const names = await second.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const r = indexedDB.open("capo-auditorias-demo", 1);
        r.onsuccess = () => {
          const req = r.result
            .transaction("state")
            .objectStore("state")
            .get("main");
          req.onsuccess = () => resolve(req.result.branches.map((b) => b.name));
          req.onerror = reject;
        };
      }),
  );
  expect(names).toContain("DEMO · Cambio en primera ventana");
  expect(names).not.toContain("DEMO · Cambio obsoleto");
});
test("cancelar formularios completos no crea registros", async ({
  page: p,
}) => {
  await setup(p);
  await nav(p, "Iniciar control");
  await p
    .getByLabel("Sucursal *", { exact: true })
    .selectOption({ label: "DEMO-01 · DEMO · Centro" });
  await p.getByLabel("Nombre del auditor *").fill("DEMO · Cancelado");
  await p.getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(p.locator("h1")).toHaveText("Cada control cuenta.");
  await nav(p, "Auditorías en curso");
  await expect(p.locator(".draft-card")).toHaveCount(0);
  await nav(p, "Configuración");
  await p.getByRole("button", { name: "Sucursales", exact: true }).click();
  await p.getByRole("button", { name: "Agregar", exact: true }).click();
  await p.getByLabel("Nombre *", { exact: true }).fill("DEMO · No guardar");
  await p.getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(p.getByRole("dialog")).not.toBeVisible();
  await expect(p.locator("tbody tr")).toHaveCount(1);
  await expect(p.locator("tbody")).not.toContainText("No guardar");
});
