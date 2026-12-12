import { test, expect } from "@playwright/test";
import ExcelJS from "exceljs/dist/exceljs.min.js";
import { readFile } from "node:fs/promises";
import official from "../../src/data/demo-checklist.json" with { type: "json" };
async function nav(p, name) {
  // IndexedDB startup is asynchronous: wait for the navigation to exist before
  // deciding whether the mobile drawer needs opening.
  await expect(p.getByRole('button',{name,exact:true}).first()).toBeAttached();
  if (
    (await p.getByRole("button", { name: "Abrir menú" }).isVisible()) &&
    !(await p
      .locator("#sidebar")
      .evaluate((el) => el.classList.contains("open")))
  )
    await p.getByRole("button", { name: "Abrir menú" }).click();
  await p.getByRole("button", { name, exact: true }).first().click();
}
async function data(p) {
  return p.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const r = indexedDB.open("capo-auditorias-demo", 1);
        r.onsuccess = () => {
          const db = r.result,
            q = db.transaction("state").objectStore("state").get("main");
          q.onsuccess = () => {
            resolve(q.result);
            db.close();
          };
          q.onerror = reject;
        };
      }),
  );
}
async function controls(p) {
  await nav(p, "Configuración");
  await p
    .getByRole("button", { name: "Puntos de control", exact: true })
    .click();
}
async function upload(p, wb) {
  await p.locator("#checklist-file").setInputFiles({
    name: "DEMO-checklist.xlsx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: Buffer.from(await wb.xlsx.writeBuffer()),
  });
  await expect(p.getByRole("dialog")).toBeVisible();
}
function sourceWorkbook() {
  const wb = new ExcelJS.Workbook();
  wb.addWorksheet("puntos a controlar").addRows([
    ["Sector", "Control"],
    ["NO USAR", "NO IMPORTAR PRIMERA HOJA"],
  ]);
  const s = wb.addWorksheet("ckeck list");
  for (const sector of official.sectors) {
    const first = official.controls.find((c) => c.sector === sector);
    s.getCell(`A${first.sourceRow - 1}`).value = sector;
    s.getCell(`C${first.sourceRow - 1}`).value = "observaciones";
  }
  for (const c of official.controls) {
    s.getCell(`A${c.sourceRow}`).value = c.name;
    s.getCell(`C${c.sourceRow}`).value = "NO IMPORTAR COMO DESCRIPCIÓN";
  }
  s.getCell("A67").value = "observasiones o sugerencias del encargado:";
  s.getCell("A70").value = "horario finalizacion ";
  s.getCell("C70").value = "firma de encargado";
  wb.addWorksheet("cronograma").addRows([
    ...official.cronogramaHeaders,
    ["DEMO", "0001", "NO IMPORTAR HISTÓRICO"],
  ]);
  return wb;
}
async function branch(p) {
  await nav(p, "Configuración");
  await p.getByRole("button", { name: "Sucursales", exact: true }).click();
  await p.getByRole("button", { name: "Agregar", exact: true }).click();
  await p.getByLabel("Nombre *", { exact: true }).fill("DEMO · Oficial");
  await p.getByLabel("Código identificador").fill("0001");
  await p.getByRole("button", { name: "Guardar", exact: true }).click();
}
async function start(p) {
  await nav(p, "Iniciar control");
  await p
    .getByLabel("Sucursal *", { exact: true })
    .selectOption({ label: "0001 · DEMO · Oficial" });
  await p.getByLabel("Nombre del auditor *").fill("DEMO · Auditor de prueba");
  await p.getByRole("button", { name: "Comenzar auditoría" }).click();
  await expect(p.locator("h1")).toHaveText("DEMO · Oficial");
}
async function sign(p) {
  await p
    .getByRole("button", { name: /^(Firma del encargado|Volver a firmar)$/ })
    .click();
  await p
    .getByLabel("Nombre y apellido del encargado *", { exact: true })
    .fill("DEMO · Encargado");
  const box = await p.locator("#signature-pad").boundingBox();
  await p.mouse.move(box.x + 20, box.y + 40);
  await p.mouse.down();
  await p.mouse.move(box.x + 80, box.y + 70, { steps: 6 });
  await p.mouse.move(box.x + 150, box.y + 25, { steps: 6 });
  await p.mouse.up();
  await p.getByRole("button", { name: "Confirmar firma", exact: true }).click();
  await expect(p.locator("#manager-signature-preview img")).toHaveCount(1);
}
test("instalación carga exactamente 51 controles y la importación oficial no crea duplicados ni auditorías", async ({
  page: p,
}, info) => {
  await p.goto("/");
  await controls(p);
  await expect(p.locator("#main tbody tr")).toHaveCount(51);
  const initial = await data(p);
  expect(initial.controls.map((c) => c.name)).toEqual(
    official.controls.map((c) => c.name),
  );
  expect(initial.audits).toEqual([]);
  await upload(p, sourceWorkbook());
  await expect(p.getByRole("dialog")).toContainText("51 filas · 0 nuevas");
  await expect(p.getByRole("dialog")).not.toContainText("NO IMPORTAR PRIMERA");
  await expect(p.getByRole("dialog")).not.toContainText(
    "NO IMPORTAR COMO DESCRIPCIÓN",
  );
  await p.screenshot({
    path: info.outputPath("import-preview.png"),
    fullPage: true,
  });
  await p
    .getByRole("button", { name: "Confirmar importación", exact: true })
    .click();
  expect((await data(p)).controls.length).toBe(51);
  expect((await data(p)).audits.length).toBe(0);
  await p.reload();
  await controls(p);
  await expect(p.locator("#main tbody tr")).toHaveCount(51);
});
test("importación con vista previa, cancelación, duplicados, actualización y edición manual", async ({
  page: p,
}) => {
  await p.goto("/");
  await controls(p);
  const wb = new ExcelJS.Workbook();
  const s = wb.addWorksheet("Checklist");
  s.addRows([
    ["Sector", "Control", "Descripción"],
    ["DEMO sector", "DEMO control", "DEMO · Confirmada"],
    ["DEMO sector", " DEMO CONTROL ", "DEMO · Duplicada"],
    ["cajas", "DEMO · Ejercicio 01", "DEMO · Descripción actualizada"],
    ["salon", "DEMO · Ejercicio 01", "DEMO · Otro sector"],
  ]);
  await upload(p, wb);
  await expect(p.getByRole("dialog")).toContainText("Duplicado en archivo");
  await p.getByRole("button", { name: "Cancelar", exact: true }).click();
  expect((await data(p)).controls.length).toBe(51);
  await upload(p, wb);
  await p
    .getByRole("button", { name: "Confirmar importación", exact: true })
    .click();
  await expect(p.locator("#main tbody tr")).toHaveCount(53);
  const first = p
    .locator("#main tbody tr")
    .filter({ has: p.getByText("DEMO · Ejercicio 01", { exact: true }) })
    .first();
  await first.getByRole("button", { name: "Desactivar", exact: true }).click();
  const original = (await data(p)).controls.find(
    (c) => c.name === "DEMO · Ejercicio 01",
  );
  await upload(p, wb);
  await p.getByLabel("Controles que ya existen").selectOption("update");
  await p
    .getByRole("button", { name: "Confirmar importación", exact: true })
    .click();
  const updated = (await data(p)).controls.find((c) => c.id === original.id);
  expect(updated.active).toBe(false);
  expect(updated.description).toBe("DEMO · Descripción actualizada");
  expect((await data(p)).controls.length).toBe(53);
  const manual = p
    .locator("#main tbody tr")
    .filter({ has: p.getByText("DEMO control", { exact: true }) });
  await manual.getByRole("button", { name: "Editar", exact: true }).click();
  await p.getByLabel("Nombre *", { exact: true }).fill("DEMO control editado");
  await p.getByRole("button", { name: "Guardar", exact: true }).click();
  await p
    .getByRole("button", { name: "Subir DEMO control editado", exact: true })
    .click();
  await p.reload();
  await controls(p);
  await expect(p.locator("#main tbody")).toContainText("DEMO control editado");
  expect(
    (await data(p)).controls.find((c) => c.id === original.id).active,
  ).toBe(false);
});
test("comentarios, firma, invalidación, informes por alcance y exportación con Cronograma", async ({
  page: p,
}, info) => {
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("/");
  await branch(p);
  await start(p);
  await expect(p.locator(".control")).toHaveCount(16);
  const configured=await data(p);
  const sistema=configured.sectors.find(s=>s.name==='sistema').id;
  const cajas=configured.sectors.find(s=>s.name==='cajas').id;
  await p.locator(`[data-action="sector"][data-id="${sistema}"]`).click();
  await p.locator('[data-control]').first().getByLabel('Observaciones',{exact:true}).fill('DEMO · Anotación del sector sistema');
  await p.locator(`[data-action="sector"][data-id="${cajas}"]`).click();
  await p
    .getByLabel("Observaciones y sugerencias del encargado", { exact: true })
    .fill("DEMO · Comentario global del encargado");
  await p
    .getByLabel("Observaciones generales de la visita", { exact: true })
    .fill("DEMO · Información general reservada");
  await p
    .locator("input[data-photo-upload]")
    .first()
    .setInputFiles("public/icon-192.png");
  await expect(p.locator(".photo img")).toHaveCount(1);
  await sign(p);
  await p
    .getByLabel("Observaciones y sugerencias del encargado", { exact: true })
    .fill("DEMO · Comentario global corregido");
  await expect(p.locator("#manager-signature-preview img")).toHaveCount(0);
  await sign(p);
  await expect(p.locator("#save-state")).toHaveText(
    "Guardado en este dispositivo",
  );
  await p.reload();
  await nav(p, "Auditorías en curso");
  await p.getByRole("button", { name: "Continuar auditoría" }).click();
  await expect(
    p.getByLabel("Observaciones y sugerencias del encargado", { exact: true }),
  ).toHaveValue("DEMO · Comentario global corregido");
  await expect(p.locator("#manager-signature-preview img")).toHaveCount(1);
  await p.getByRole("button", { name: "Revisar y finalizar" }).click();
  await expect(p.getByRole("dialog")).toContainText("51 controles pendientes");
  await p.locator("#confirm-pending").check();
  await p.getByRole("button", { name: "Confirmar finalización" }).click();
  await nav(p, "Informes");
  await p.getByRole("button", { name: "Generar informe", exact: true }).click();

  await expect(p.getByRole("dialog").locator(".detail-control")).toHaveCount(
    2,
  );
  await expect(p.getByRole("dialog")).toContainText(
    "Comentario global corregido",
  );
  await expect(p.getByRole("dialog").locator(".signature-image")).toHaveCount(
    1,
  );
  const dl = p.waitForEvent("download");
  await p.getByRole("button", { name: "Descargar informe Excel" }).click();
  const file = await dl;
  await file.saveAs(info.outputPath("DEMO-informe-direccion.xlsx"));
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(await readFile(await file.path()));
  expect(book.worksheets.map(s=>s.name)).toEqual(['Controles']);
  expect(book.getWorksheet('Controles').getCell('M2').value).toBe('0001');
  expect(book.getWorksheet('Controles').getCell('L2').value).toBe('DEMO · Comentario global corregido');
  expect(book.getWorksheet('Controles').getImages().length).toBe(3);
  await p.getByRole("button", { name: "Cerrar", exact: true }).click();
  await p.getByLabel("Tipo de informe").selectOption("sector");
  await p
    .getByLabel("Sector", { exact: true })
    .selectOption({ label: "sistema" });
  await p.getByLabel('Incluir observaciones generales y del encargado en el extracto por sector').uncheck();
  await p.getByRole('button',{name:'Generar informe',exact:true}).click();

  await expect(p.getByRole("dialog").locator(".detail-control")).toHaveCount(1);
  await expect(p.getByRole("dialog")).not.toContainText(
    "Comentario global corregido",
  );
  await expect(p.getByRole("dialog")).not.toContainText(
    "Información general reservada",
  );
  await expect(p.getByRole("dialog")).not.toContainText("DEMO · Ejercicio 01");
  await expect(p.getByRole("dialog")).toContainText(
    "Firma registrada para la visita completa",
  );
  await p
    .getByRole("dialog")
    .screenshot({ path: info.outputPath("sector-report.png") });
  await p
    .getByRole("dialog")
    .locator(".manager-conformity")
    .screenshot({ path: info.outputPath("report-signature.png") });
  const sectorDownload = p.waitForEvent("download");
  await p.getByRole("button", { name: "Descargar informe Excel" }).click();
  const sectorFile = await sectorDownload;
  await sectorFile.saveAs(info.outputPath("DEMO-informe-sector.xlsx"));
  const sectorBook = new ExcelJS.Workbook();
  await sectorBook.xlsx.load(await readFile(await sectorFile.path()));
  expect(sectorBook.worksheets.map(s=>s.name)).toEqual(['Controles']);
  expect(sectorBook.getWorksheet('Controles').rowCount).toBe(2);
  expect(sectorBook.getWorksheet('Controles').getImages()).toHaveLength(1);
  expect(errors).toEqual([]);
});
test("firma manuscrita funciona con eventos táctiles en móvil", async ({
  page: p,
}, info) => {
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto("/");
  await branch(p);
  await start(p);
  await p
    .getByRole("button", { name: "Firma del encargado", exact: true })
    .click();
  await p
    .getByLabel("Nombre y apellido del encargado *", { exact: true })
    .fill("DEMO · Encargado móvil");
  await p.getByRole("button", { name: "Confirmar firma", exact: true }).click();
  await expect(p.locator("#toast")).toContainText("Dibujá la firma");
  const canvas = p.locator("#signature-pad");
  const box = await canvas.boundingBox();
  await canvas.dispatchEvent("pointerdown", {
    pointerId: 1,
    pointerType: "touch",
    clientX: box.x + 20,
    clientY: box.y + 20,
  });
  await canvas.dispatchEvent("pointermove", {
    pointerId: 1,
    pointerType: "touch",
    clientX: box.x + 100,
    clientY: box.y + 40,
  });
  await canvas.dispatchEvent("pointerup", {
    pointerId: 1,
    pointerType: "touch",
    clientX: box.x + 100,
    clientY: box.y + 40,
  });
  await p.getByRole("button", { name: "Confirmar firma", exact: true }).click();
  await expect(p.locator("#manager-signature-preview img")).toHaveCount(1);
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
  await p
    .locator(".general")
    .last()
    .screenshot({ path: info.outputPath("mobile-manager.png") });
});
