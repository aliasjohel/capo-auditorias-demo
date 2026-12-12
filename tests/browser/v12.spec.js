import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import path from "node:path";
import http from "node:http";
import ExcelJS from "exceljs/dist/exceljs.min.js";
import { initialData, createAudit, uid } from "../../src/domain.js";
import { migrateOfficialChecklist } from "../../src/checklist.js";
import { linkControls } from "../../src/equivalence.js";
import { auditReference } from "../../src/references.js";
const photo =
  "data:image/png;base64," +
  (await readFile("public/icon-192.png")).toString("base64");
function fixture() {
  const d = migrateOfficialChecklist(initialData()).data;
  d.controls = [d.controls[0], d.controls[1], d.controls[16]];
  d.controls.forEach((c, i) => (c.order = i));
  d.branches = [
    { id: uid(), name: "DEMO · V1.2", code: "0001", active: true },
    { id: uid(), name: "DEMO · Otra", code: "0002", active: true },
  ];
  return d;
}
function audit(d, date = "2026-12-04", time = "10:00", status = "draft") {
  const a = createAudit(d, {
    branchId: d.branches[0].id,
    date,
    startTime: time,
    auditor: "DEMO · Auditor",
    responsible: "DEMO · Encargado",
    general: "DEMO · Nota general reservada",
  });
  a.status = status;
  d.audits.push(a);
  return a;
}
function observed(a, index = 0, text = "DEMO · Irregularidad") {
  const i = a.items[index];
  i.status = "observed";
  i.observation = text;
  return i;
}
async function getData(p) {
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
async function seed(p, d, url = "/") {
  await p.goto(url);
  await expect(p.locator("h1")).toBeVisible();
  await p.evaluate(
    (d) =>
      new Promise((resolve, reject) => {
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
          tx.onerror = () => reject(tx.error);
        };
      }),
    d,
  );
  await p.reload();
  await expect(p.locator("h1")).toBeVisible();
}
async function nav(p, name) {
  if (
    (await p.getByRole("button", { name: "Abrir menú" }).isVisible()) &&
    !(await p
      .locator("#sidebar")
      .evaluate((el) => el.classList.contains("open")))
  )
    await p.getByRole("button", { name: "Abrir menú" }).click();
  await p.getByRole("button", { name, exact: true }).first().click();
}
async function resume(p) {
  await nav(p, "Auditorías en curso");
  await p.getByRole("button", { name: "Continuar auditoría" }).click();
}
async function finish(p) {
  await p.getByRole("button", { name: "Revisar y finalizar" }).click();
  if (await p.locator("#confirm-pending").isVisible())
    await p.locator("#confirm-pending").check();
  await p.getByRole("button", { name: "Confirmar finalización" }).click();
  await expect(p.locator("h1")).toHaveText("Cronograma e historial");
}
async function reports(
  p,
  { scope = "all", audience = "direction", sector = "", drafts = false } = {},
) {
  await p.getByLabel('Alcance de controles').selectOption(scope);
  await p.getByLabel('Tipo de informe').selectOption(audience);
  await p.getByLabel('Sector',{exact:true}).selectOption(sector);
  await p.getByLabel('Incluir auditorías en curso como informes provisionales').setChecked(drafts);
  await p.getByLabel('Incluir observaciones generales y del encargado en el extracto por sector').setChecked(audience!=='sector');
  await p.getByRole('button',{name:'Generar informe',exact:true}).click();
}
test("anotación pendiente sugiere revisar sin cambiar el estado; advertencia permite acceso directo y confirmación expresa", async ({
  page: p,
}) => {
  const d = fixture(),
    a = audit(d);
  await seed(p, d);
  await resume(p);
  const card = p.locator("[data-control]").first();
  await card
    .getByLabel("Observaciones", { exact: true })
    .fill("DEMO · Comentario neutral");
  await expect(card).toContainText("Revisá el estado");
  await expect(card.getByLabel("Pendiente", { exact: true })).toBeChecked();
  await p.getByRole("button", { name: "Revisar y finalizar" }).click();
  await expect(p.getByRole("dialog")).toContainText("1 contienen anotaciones");
  await expect(
    p.getByRole("button", { name: "Confirmar finalización" }),
  ).toBeDisabled();
  await p
    .getByRole("dialog")
    .getByRole("button", { name: "cajas · DEMO · Ejercicio 01", exact: true })
    .click();
  await expect(p.getByRole("dialog")).not.toBeVisible();
  await expect(card.getByLabel("Observaciones", { exact: true })).toHaveValue(
    "DEMO · Comentario neutral",
  );
  await card.getByRole("button", { name: "Marcar como Observado" }).click();
  await expect(
    p
      .locator("[data-control]")
      .first()
      .getByLabel("Observado", { exact: true }),
  ).toBeChecked();
  await finish(p);
  const saved = (await getData(p)).audits.find((v) => v.id === a.id);
  expect(saved.items[0].status).toBe("observed");
  expect(saved.pendingAcknowledgement.controlIds.length).toBe(2);
});
test("fotografías y texto pendientes pueden conservarse con confirmación sin inventar irregularidades", async ({
  page: p,
}) => {
  const d = fixture(),
    a = audit(d);
  await seed(p, d);
  await resume(p);
  const card = p.locator("[data-control]").first();
  await card
    .getByLabel("Observaciones", { exact: true })
    .fill("DEMO · Nota sin clasificar");
  await card
    .locator("input[type=file]")
    .first()
    .setInputFiles("public/icon-192.png");
  await expect(card.locator(".photo img")).toHaveCount(1);
  await finish(p);
  const saved = (await getData(p)).audits.find((x) => x.id === a.id);
  expect(saved.items[0].status).toBe("pending");
  expect(saved.pendingAcknowledgement.withEvidenceIds).toContain(a.items[0].id);
  await nav(p, "Inicio");
  await expect(p.locator(".stat").nth(2).locator("strong")).toHaveText("0");
});
test("dictado confirmado en un pendiente conserva estado y muestra la sugerencia", async ({
  page: p,
}) => {
  await p.addInitScript(() => {
    window.SpeechRecognition = class {
      start() {
        this.onresult?.({
          resultIndex: 0,
          results: [
            Object.assign([{ transcript: "DEMO · Nota dictada 001" }], {
              isFinal: true,
            }),
          ],
        });
      }
      stop() {}
    };
  });
  const d = fixture();
  audit(d);
  await seed(p, d);
  await resume(p);
  await p
    .locator("[data-control]")
    .first()
    .getByRole("button", { name: "Dictar", exact: true })
    .click();
  await p.getByRole("button", { name: "Confirmar texto" }).click();
  await expect(p.locator("[data-control]").first()).toContainText(
    "Revisá el estado",
  );
  await expect(
    p
      .locator("[data-control]")
      .first()
      .getByLabel("Pendiente", { exact: true }),
  ).toBeChecked();
  await expect(p.locator("#save-state")).toHaveText(
    "Guardado en este dispositivo",
  );
  await p.reload();
  await resume(p);
  await expect(
    p
      .locator("[data-control]")
      .first()
      .getByLabel("Observaciones", { exact: true }),
  ).toHaveValue("DEMO · Nota dictada 001");
});
test("equivalencias reúnen historia sin copiar observaciones ni fotos y conservan estadísticas", async ({
  page: p,
}) => {
  const d = fixture(),
    main = d.controls[0],
    manual = { ...structuredClone(main), id: uid(), name: "Arqueo", order: 3 };
  d.controls.push(manual);
  const a = audit(d, "2026-12-01", "09:00", "completed");
  observed(
    a,
    a.items.findIndex((i) => i.id === manual.id),
    "DEMO · Arqueo manual anterior",
  ).photos = [{ id: uid(), description: "DEMO · Foto original", data: photo }];
  const b = audit(d, "2026-12-02", "09:00", "completed");
  observed(b, 0, "DEMO · Oficial anterior");
  const before = JSON.stringify(d.audits);
  await seed(p, d);
  await nav(p, "Configuración");
  await p
    .getByRole("button", { name: "Puntos de control", exact: true })
    .click();
  await p
    .getByRole("button", { name: "Vincular controles", exact: true })
    .click();
  await p
    .getByLabel("Control redundante", { exact: true })
    .selectOption(manual.id);
  await p
    .getByLabel("Control principal para futuras auditorías", { exact: true })
    .selectOption(main.id);
  await p
    .getByLabel("Confirmo manualmente que estos controles son equivalentes")
    .check();
  await p.getByRole("button", { name: "Confirmar vinculación" }).click();
  const saved = await getData(p);
  expect(JSON.stringify(saved.audits)).toBe(before);
  expect(saved.controls.find((c) => c.id === manual.id).active).toBe(false);
  await nav(p, "Iniciar control");
  await p
    .getByLabel("Sucursal *", { exact: true })
    .selectOption(d.branches[0].id);
  await p.getByLabel("Fecha *", { exact: true }).fill("2026-12-04");
  await p.getByLabel("Hora de inicio *", { exact: true }).fill("10:00");
  await p.getByLabel("Nombre del auditor *").fill("DEMO · Nuevo");
  await p.getByRole("button", { name: "Comenzar auditoría" }).click();
  expect((await getData(p)).audits.at(-1).items.length).toBe(3);
  await p
    .locator("[data-control]")
    .first()
    .getByRole("button", { name: "Ver historial", exact: true })
    .click();
  await expect(p.getByRole("dialog")).toContainText(
    "2 irregularidades registradas",
  );
  await expect(p.getByRole("dialog")).toContainText("Arqueo manual anterior");
  await expect(p.getByRole("dialog").locator("img")).toHaveCount(1);
  await p
    .getByRole("button", { name: "Marcar solucionada", exact: true })
    .last()
    .click();
  await expect(p.getByRole("dialog")).toContainText("Última resolución:");
  const after = await getData(p);
  expect(
    after.audits[0].items.find((i) => i.id === manual.id).observation,
  ).toBe("DEMO · Arqueo manual anterior");
  expect(
    after.audits[0].items.find((i) => i.id === manual.id).resolvedAt,
  ).toBeTruthy();
  await p.getByRole("button", { name: "Cerrar", exact: true }).click();
  await nav(p, "Inicio");
  await expect(p.locator(".stat").nth(2).locator("strong")).toHaveText("2");
});
test("importación muestra candidatos y exige confirmación de equivalencias", async ({
  page: p,
}) => {
  const d = fixture();
  d.controls = [{ ...d.controls[0], name: "DEMO · Ejercicio" }];
  await seed(p, d);
  await nav(p, "Configuración");
  await p
    .getByRole("button", { name: "Puntos de control", exact: true })
    .click();
  const wb = new ExcelJS.Workbook();
  wb.addWorksheet("Checklist").addRows([
    ["Sector", "Control"],
    ["cajas", "DEMO · Ejercicio 01"],
  ]);
  await p.locator("#checklist-file").setInputFiles({
    name: "DEMO-equivalencia.xlsx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: Buffer.from(await wb.xlsx.writeBuffer()),
  });
  await p.getByRole("dialog").locator("summary").click();
  await p
    .getByLabel("Control candidato de la fila 1")
    .selectOption(d.controls[0].id);
  await p
    .getByRole("button", { name: "Confirmar importación", exact: true })
    .click();
  await expect(p.locator("#toast")).toContainText("Confirmá manualmente");
  expect((await getData(p)).controls.length).toBe(1);
  await p
    .getByLabel(
      "Confirmo que son equivalentes y deseo desactivar el redundante",
    )
    .check();
  await p
    .getByRole("button", { name: "Confirmar importación", exact: true })
    .click();
  const saved = await getData(p);
  expect(saved.controlLinks.length).toBe(1);
  expect(saved.controls.filter((c) => c.active).length).toBe(1);
  expect(saved.audits.length).toBe(0);
});
test("antecedentes futuros e idénticos se ven pero no se ofrecen como vínculos; la finalización revalida", async ({
  page: p,
}) => {
  const d = fixture(),
    earlier = audit(d, "2026-12-04", "09:00", "completed");
  observed(earlier);
  const equal = audit(d, "2026-12-04", "10:00", "completed");
  observed(equal);
  const future = audit(d, "2026-12-05", "09:00", "completed");
  observed(future);
  const current = audit(d);
  const item = observed(current);
  item.relation = "recurrence";
  item.previousId = future.id;
  item.previousControlId = future.items[0].id;
  await seed(p, d);
  await resume(p);
  const field = p.getByLabel("Observación anterior vinculada *", {
    exact: true,
  });
  await expect(field.locator("option")).toHaveCount(2);
  await expect(field).not.toContainText("05/12/2026");
  await p.getByRole("button", { name: "Revisar y finalizar" }).click();
  await expect(p.getByRole("dialog")).toContainText("fecha y hora");
  await expect(
    p.getByRole("button", { name: "Confirmar finalización" }),
  ).toHaveCount(0);
  await p.getByRole("button", { name: "Volver al checklist" }).click();
  await p
    .locator("[data-control]")
    .first()
    .getByRole("button", { name: "Ver historial", exact: true })
    .click();
  await expect(p.getByRole("dialog")).toContainText("05/12/2026");
  await expect(
    p
      .getByRole("dialog")
      .getByRole("button", { name: "Vincular como reincidencia" }),
  ).toHaveCount(1);
  await p.getByRole("button", { name: "Vincular como reincidencia" }).click();
  await finish(p);
  expect(
    (await getData(p)).audits.find((a) => a.id === current.id).items[0]
      .previousId,
  ).toBe(earlier.id);
});
test("restaurar un vínculo histórico inconsistente lo conserva y lo advierte", async ({
  page: p,
}) => {
  const d = fixture(),
    base = structuredClone(d),
    future = audit(d, "2026-12-05", "09:00", "completed");
  observed(future);
  const past = audit(d, "2026-12-04", "09:00", "completed");
  const item = observed(past);
  item.relation = "recurrence";
  item.previousId = future.id;
  item.previousControlId = future.items[0].id;
  await seed(p, base);
  await nav(p, "Copias de seguridad");
  await p.locator("#backup-file").setInputFiles({
    name: "DEMO-historia.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({ format: "capo-backup", version: 1, data: d }),
    ),
  });
  await p.getByRole("button", { name: "Confirmar restauración" }).click();
  await nav(p, "Cronograma e historial");
  await expect(p.locator("#main")).toContainText("vínculos para revisar");
  const row = p
    .locator("#main tbody tr")
    .filter({ hasText: '04/12/2026' });
  await row.getByRole("button", { name: "Ver detalle" }).click();
  await expect(p.getByRole("dialog")).toContainText(
    "Vínculo histórico a revisar",
  );
  expect(
    (await getData(p)).audits.find((a) => a.id === past.id).items[0].previousId,
  ).toBe(future.id);
});
test("filtros combinados diferencian auditorías y controles; informes de irregularidades y por sector son exclusivos", async ({
  page: p,
}) => {
  const d = fixture(),
    a = audit(d, "2026-12-02", "09:00", "completed");
  observed(a, 0, '=HYPERLINK("DEMO")');
  a.items[0].photos = [{ id: uid(), description: "DEMO · Caja", data: photo }];
  a.items[1].status = "ok";
  observed(a, 2, "DEMO · Secreto salón").resolution = "solved";
  a.managerFeedback = "DEMO · Encargado reservado";
  const b = audit(d, "2026-12-03", "09:00", "completed");
  const repeated = observed(b);
  repeated.relation = "recurrence";
  repeated.previousId = a.id;
  repeated.previousControlId = a.items[0].id;
  audit(d).items[0].observation='DEMO · Borrador con intervención';
  await seed(p, d);
  await nav(p, "Informes");
  await p
    .getByLabel("Estado de la auditoría", { exact: true })
    .selectOption("completed");
  await p
    .getByLabel("Estado del control", { exact: true })
    .selectOption("observed");
  await p
    .getByLabel("Estado de resolución", { exact: true })
    .selectOption("pending");
  await p.getByLabel("Sector", { exact: true }).selectOption(d.sectors[0].id);
  await p.getByRole("button", { name: "Aplicar filtros" }).click();
  await expect(p.locator(".results .section-head h2")).toHaveText(
    "2 auditorías",
  );
  await expect(p.locator(".results .section-head")).toContainText(
    "2 controles coincidentes",
  );
  await p.getByLabel("Incidencias reincidentes", { exact: true }).check();
  await p.getByRole("button", { name: "Aplicar filtros" }).click();
  await expect(p.locator("#main tbody tr")).toHaveCount(1);
  await p.getByRole("button", { name: "Limpiar filtros" }).click();
  await reports(p, {
    scope: "unresolved",
    audience: "sector",
    sector: d.sectors[0].id,
  });
  await expect(p.getByRole("dialog").locator(".detail-control")).toHaveCount(2);
  await expect(p.getByRole("dialog")).not.toContainText("Secreto salón");
  await expect(p.getByRole("dialog")).not.toContainText("Encargado reservado");
  await expect(p.getByRole("dialog")).not.toContainText(
    "Nota general reservada",
  );
  const dl = p.waitForEvent("download");
  await p.getByRole("button", { name: "Descargar informe Excel" }).click();
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(await readFile(await (await dl).path()));
  expect(book.getWorksheet("Controles").rowCount).toBe(3);
  expect(book.getWorksheet("Cronograma")).toBeUndefined();
  expect(book.getWorksheet("Controles").getCell("H2").formula).toBeUndefined();
  expect(JSON.stringify(book.getWorksheet("Controles").getSheetValues())).not.toContain("CA-");
  expect(book.getWorksheet("Controles").getCell("S3").value).toContain(
    "02/12/2026",
  );
  await p.getByRole("button", { name: "Cerrar", exact: true }).click();
  await reports(p);
  await expect(p.getByRole("dialog").locator(".report-audit")).toHaveCount(2);
  await p.getByRole("button", { name: "Cerrar", exact: true }).click();
  await reports(p, { drafts: true });
  await expect(p.getByRole("dialog").locator(".report-audit")).toHaveCount(3);
  await expect(p.getByRole("dialog")).toContainText("INFORME PROVISIONAL");
});
test("navegación móvil busca en todos los sectores, pliega y accede al siguiente pendiente sin marcar OK automáticamente", async ({
  page: p,
}, info) => {
  await p.setViewportSize({ width: 390, height: 844 });
  const d = fixture();
  audit(d);
  await seed(p, d);
  await resume(p);
  await p
    .getByLabel("Buscar puntos de control", { exact: true })
    .fill("Ejercicio 17");
  await expect(p.locator("[data-control]")).toHaveCount(1);
  await p.getByLabel("OK", { exact: true }).check();
  await p.getByLabel("Mostrar solo controles pendientes").check();
  await expect(p.locator("[data-control]")).toHaveCount(0);
  await p.getByRole("button", { name: "Siguiente control pendiente" }).click();
  await expect(p.locator("[data-control]")).toHaveCount(2);
  await p
    .getByRole("button", { name: "Plegar controles", exact: true })
    .click();
  const card = p.locator("[data-control]").first();
  await expect(
    card.getByLabel("Observaciones", { exact: true }),
  ).not.toBeVisible();
  await expect(
    card.getByRole("button", { name: "Dictar", exact: true }),
  ).toBeVisible();
  await expect(
    card.getByRole("button", { name: "Ver historial", exact: true }),
  ).toBeVisible();
  await p
    .getByRole("button", { name: "Desplegar DEMO · Ejercicio 01", exact: true })
    .click();
  await expect(card.getByLabel("Pendiente", { exact: true })).toBeChecked();
  expect(
    (await getData(p)).audits[0].items.filter((i) => i.status === "ok").length,
  ).toBe(1);
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
  await p.screenshot({
    path: info.outputPath("v12-movil.png"),
    fullPage: true,
  });
});
test("conexión declara red no verificada y almacenamiento local sin servicios externos", async ({
  page: p,
  context,
}) => {
  const external = [];
  p.on("request", (r) => {
    if (!new URL(r.url()).hostname.match(/^(127\.0\.0\.1|localhost)$/))
      external.push(r.url());
  });
  const d = fixture();
  audit(d);
  await seed(p, d);
  await expect(p.locator(".connection")).toContainText(
    "internet no verificado",
  );
  await expect(p.locator("footer")).toContainText("Sin sincronización remota");
  await context.setOffline(true);
  await expect(p.locator(".connection")).toContainText("Sin red detectada");
  await resume(p);
  await expect(p.getByRole("heading", { name: "DEMO · V1.2" })).toBeVisible();
  expect(external).toEqual([]);
  await context.setOffline(false);
});
test("impresión profesional incluye fotos y referencias y respeta el sector seleccionado", async ({
  page: p,
}, info) => {
  const d = fixture(),
    a = audit(d, "2026-12-03", "09:00", "completed");
  const i = observed(a);
  i.observation = "DEMO · Observación detallada de prueba. ".repeat(15);
  i.photos = [
    { id: uid(), description: "DEMO · Evidencia uno", data: photo },
    { id: uid(), description: "DEMO · Evidencia dos", data: photo },
  ];
  a.items[2].observation = "DEMO · NO DEBE FIGURAR EN PDF";
  await seed(p, d);
  await nav(p, "Informes");
  await reports(p, { audience: "sector", sector: d.sectors[0].id });
  await p.pdf({
    path: info.outputPath("DEMO-informe-v12.pdf"),
    format: "A4",
    printBackground: true,
    preferCSSPageSize: true,
    displayHeaderFooter: false,
  });
  await p.emulateMedia({ media: "print" });
  await expect(p.locator("#app")).not.toBeVisible();
  await expect(p.getByRole("dialog")).not.toContainText("NO DEBE FIGURAR");
  await expect(p.getByRole("dialog")).not.toContainText("CA-");
  await p
    .getByRole("dialog")
    .screenshot({ path: info.outputPath("v12-impresion.png") });
});
test("actualización real del service worker conserva el borrador e IndexedDB", async ({
  page: p,
}) => {
  let revision = 1, incomplete = false;
  const root = path.resolve("dist");
  const server = http.createServer(async (req, res) => {
    try {
      const pathname = new URL(req.url, "http://localhost").pathname.replace(/^\/capo-auditorias-demo/, ''),
        filename = path.join(
          root,
          pathname === "/" ? "index.html" : pathname.slice(1),
        );
      let bytes = await readFile(filename);
      if (incomplete && pathname === '/index.html') bytes=Buffer.from(bytes.toString()+'<!-- incomplete rollout -->');
      if (pathname === "/sw.js")
        bytes = Buffer.from(
          bytes
            .toString()
            .replace(/capo-shell-([a-f0-9]+)/, `capo-shell-$1-test${revision}`),
        );
      const mime = filename.endsWith(".js")
        ? "text/javascript"
        : filename.endsWith(".css")
          ? "text/css"
          : filename.endsWith(".png")
            ? "image/png"
            : filename.endsWith(".svg")
              ? "image/svg+xml"
              : filename.endsWith(".webmanifest")
                ? "application/manifest+json"
                : "text/html";
      res.writeHead(200, { "Content-Type": mime, "Cache-Control": "no-store" });
      res.end(bytes);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const url = `http://127.0.0.1:${server.address().port}/capo-auditorias-demo/`,
      d = fixture(),
      a = audit(d);
    a.items[0].observation = "DEMO · Borrador previo a actualización";
    a.items[0].photos = [{id:uid(),data:photo,description:'DEMO · Evidencia persistente'}];
    const videoBytes=await readFile('tests/fixtures/demo-video.webm');
    a.items[0].videos=[{id:uid(),name:'demo-video.webm',type:'video/webm',duration:2,size:videoBytes.length,data:'data:video/webm;base64,'+videoBytes.toString('base64'),createdAt:new Date().toISOString(),description:'DEMO · Video conservado al actualizar'}];
    a.managerSignature = {name:'DEMO · Firmante',data:photo,signedAt:new Date().toISOString()};
    await seed(p, d, url);
    await p.evaluate(() => navigator.serviceWorker.ready);
    await p.reload();
    await expect
      .poll(() => p.evaluate(() => !!navigator.serviceWorker.controller))
      .toBe(true);
    const before = JSON.stringify(await getData(p));
    await p.evaluate(async () => (await caches.open('otro-proyecto-no-tocar')).put('/test',new Response('conservar')));
    revision = 2;
    incomplete = true;
    await p.evaluate(async()=>{
      const registration=await navigator.serviceWorker.getRegistration();
      window.__installOutcome='pending';
      registration.addEventListener('updatefound',()=>{
        const worker=registration.installing;
        worker.addEventListener('statechange',()=>{window.__installOutcome=worker.state});
      });
    });
    await p.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect.poll(()=>p.evaluate(()=>window.__installOutcome)).toBe('redundant');
    await expect(p.locator('#update-banner')).toBeHidden();
    expect(JSON.stringify(await getData(p))).toBe(before);
    incomplete = false;
    await p.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect(p.locator("#update-banner")).toContainText(
      "Actualización disponible",
    );
    await p.getByRole('button',{name:'Más tarde',exact:true}).click();
    await expect(p.locator('#update-banner')).toBeHidden();
    expect(await p.evaluate(async () => !!(await navigator.serviceWorker.getRegistration()).waiting)).toBe(true);
    await p.context().setOffline(true);
    await p.reload();
    expect(JSON.stringify(await getData(p))).toBe(before);
    await p.context().setOffline(false);
    await expect(p.locator('#update-banner')).toBeVisible();
    await Promise.all([p.waitForEvent('load'),p.getByRole("button", { name: "Actualizar ahora" }).click()]);
    await expect(p.locator("h1")).toHaveText("Cada control cuenta.");
    expect(JSON.stringify(await getData(p))).toBe(before);
    expect(await p.evaluate(() => caches.has('otro-proyecto-no-tocar'))).toBe(true);
    await resume(p);
    await expect(
      p
        .locator("[data-control]")
        .first()
        .getByLabel("Observaciones", { exact: true }),
    ).toHaveValue("DEMO · Borrador previo a actualización");
    await p.evaluate(() => {
      const original=IDBDatabase.prototype.transaction;
      IDBDatabase.prototype.transaction=function(stores,mode,...rest){
        if(mode==='readwrite') throw new Error('DEMO · Fallo de guardado simulado');
        return original.call(this,stores,mode,...rest);
      };
      window.__updateMustNotReload=true;
    });
    await p.locator('[data-control]').first().getByLabel('Observaciones',{exact:true}).fill('DEMO · Cambio sin guardar');
    await expect(p.locator('#save-state')).toContainText('Error al guardar');
    revision=3;
    await p.evaluate(()=>window.dispatchEvent(new Event('online')));
    await expect(p.locator('#update-banner')).toBeVisible();
    await p.getByRole('button',{name:'Actualizar ahora',exact:true}).click();
    await expect(p.locator('#toast')).toContainText('Fallo de guardado simulado');
    expect(await p.evaluate(()=>window.__updateMustNotReload)).toBe(true);
    expect(await p.evaluate(async()=>!!(await navigator.serviceWorker.getRegistration()).waiting)).toBe(true);
    expect(JSON.stringify(await getData(p))).toBe(before);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});
