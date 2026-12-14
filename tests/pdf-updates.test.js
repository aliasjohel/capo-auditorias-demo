import test from "node:test";
import assert from "node:assert/strict";
import { pdfDefinition } from "../src/pdf.js";
import { validateManifest, PWA_ID } from "../src/updates.js";
import { initialData, createAudit, uid } from "../src/domain.js";
import { readFile } from "node:fs/promises";
test("PDF sin origen de aplicación, enlaces ni IDs; conserva texto y usa metadatos propios", async () => {
  const d = initialData();
  d.branches = [{ id: uid(), name: "DEMO · Centro", active: true }];
  d.controls = [
    {
      id: uid(),
      name: "DEMO · Control",
      sectorId: d.sectors[0].id,
      order: 0,
      active: true,
      branchIds: [],
    },
  ];
  const a = createAudit(d, {
    branchId: d.branches[0].id,
    date: "2026-12-11",
    startTime: "10:00",
    auditor: "DEMO · Auditor",
    responsible: "DEMO · Encargado",
  });
  a.items[0].observation = "Revisión de caja: ñ, á, € y $.";
  const before = JSON.stringify(a),
    def = await pdfDefinition([a]);
  assert.match(JSON.stringify(def.content), /Revisión de caja/);
  assert.match(JSON.stringify(def.content), /ñ/);
  assert.ok(!JSON.stringify(def).includes(a.id));
  for (const forbidden of [
    "github",
    "aliasjohel",
    "localhost",
    "127.0.0.1",
    "CA-",
    "blob:",
  ])
    assert.ok(!JSON.stringify(def).includes(forbidden));
  assert.equal(def.info.author, "CAPO Auditorías");
  assert.equal(def.info.title, "CAPO Auditorías");
  assert.equal(def.info.creator, "CAPO Auditorías");
  assert.doesNotMatch(JSON.stringify(def.content)+def.footer(1,3).text,/CAPO[^"\n]*DEMO/i);
  assert.match(def.footer(1, 3).text, /Página 1 de 3/);
  assert.equal(JSON.stringify(a), before);
  assert.match(
    JSON.stringify((await pdfDefinition([])).content),
    /Sin controles/,
  );
});
test("manifiesto estable e iconos nuevos con los mismos bytes del icono definitivo", async () => {
  const manifest = JSON.parse(
    await readFile("public/manifest.webmanifest", "utf8"),
  );
  assert.equal(manifest.id, PWA_ID);
  assert.equal(
    validateManifest(
      manifest,
      "https://example.test/capo-auditorias-demo/manifest.webmanifest",
    ),
    manifest,
  );
  for (const size of [192, 512]) {
    const icon = manifest.icons.find((i) => i.sizes === `${size}x${size}`);
    assert.match(icon.src, /demo4-4d0f2e06/);
    assert.deepEqual(
      await readFile("public/" + icon.src),
      await readFile(`public/capo-icon-${size}-v13.png`),
    );
  }
  assert.throws(
    () =>
      validateManifest(
        { ...manifest, id: "/otra-app/" },
        "https://example.test/capo-auditorias-demo/manifest.webmanifest",
      ),
    /identidad/,
  );
  assert.throws(
    () =>
      validateManifest(
        {
          ...manifest,
          icons: [
            {
              src: "https://otro.test/icon.png",
              type: "image/png",
              sizes: "192x192",
            },
            manifest.icons[1],
          ],
        },
        "https://example.test/capo-auditorias-demo/manifest.webmanifest",
      ),
    /no pertenece/,
  );
});
