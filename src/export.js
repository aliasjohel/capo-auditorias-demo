import { STATES, RELATIONS, counts } from "./domain.js";
import { OFFICIAL_CATALOG, sectorKey } from "./checklist.js";
import { auditReference } from "./references.js";
import { linkedAntecedentLabel } from "./domain.js";
const excelDate = (value) => (value ? new Date(`${value}T00:00:00Z`) : null);
const excelLocalDateTime = (value) => {
  const d = new Date(value);
  return new Date(
    Date.UTC(
      d.getFullYear(),
      d.getMonth(),
      d.getDate(),
      d.getHours(),
      d.getMinutes(),
      d.getSeconds(),
    ),
  );
};
export async function workbook(audits, { data: context } = {}) {
  const data = context || { audits, controls: [], controlLinks: [] };
  const { default: ExcelJS } = await import("exceljs");
  const summary = audits.map((a) => ({
    Auditoría: auditReference(a),
    Fecha: excelDate(a.date),
    Sucursal: a.branch.name,
    Código: a.branch.code || "",
    Auditor: a.auditor,
    Inicio: a.startTime,
    Fin: a.endTime || "",
    Estado:
      a.status === "completed"
        ? "Finalizada"
        : "BORRADOR · Informe provisional",
    Responsable: a.responsible || "",
    "Observaciones generales": a.general || "",
    "Versión checklist": a.checklistVersion,
    "Observaciones y sugerencias del encargado": a.managerFeedback || "",
    Firmante: a.managerSignature?.name || "",
    "Fecha de firma": a.managerSignature
      ? excelLocalDateTime(a.managerSignature.signedAt)
      : null,
    "Firma del encargado": a.managerSignature
      ? a.reportAudience === "sector"
        ? "Firma de la visita completa"
        : "Firma manuscrita registrada"
      : "Sin firma registrada",
    "Alcance del informe": a.reportScope || "Controles seleccionados",
    "Alcance de controles": a.reportControlScope || "Controles seleccionados",
    "UUID interno": a.id,
  }));
  const rows = audits.flatMap((a) =>
    a.items.map((i) => ({
      Auditoría: auditReference(a),
      Fecha: excelDate(a.date),
      Sucursal: a.branch.name,
      Auditor: a.auditor,
      Sector: i.sectorName,
      Control: i.name,
      Estado: STATES[i.status],
      Observación: i.observation,
      Relación: i.status === "observed" ? RELATIONS[i.relation] : "",
      "Auditoría vinculada": i.previousId
        ? i.linkedLabel ||
          linkedAntecedentLabel(data, a, i, {
            sectorId:
              a.reportAudience === "sector" ? a.items[0]?.sectorId : undefined,
          })
        : "",
      Resolución:
        i.status === "observed"
          ? i.resolution === "solved"
            ? "Solucionada"
            : "Pendiente"
          : "",
      Reclamo: i.claim || "",
      "Cantidad de fotos": i.photos.length,
      "Descripciones de fotos": i.photos.map((p) => p.description).join(" | "),
      "Descripción del control": i.description || "",
      "UUID interno": a.id,
    })),
  );
  const wb = new ExcelJS.Workbook();
  wb.creator = "CAPO Auditorías";
  for (const [name, data] of [
    ["Auditorías", summary],
    ["Controles", rows],
  ]) {
    const ws = wb.addWorksheet(name);
    const keys = Object.keys(data[0] || {});
    ws.columns = keys.map((k) => ({
      header: k,
      key: k,
      width: Math.min(55, Math.max(18, k.length + 2)),
    }));
    ws.addRows(
      data.map((row) =>
        Object.fromEntries(
          Object.entries(row).map(([key, value]) => [
            key,
            value === "" ? null : value,
          ]),
        ),
      ),
    );
    for (const key of keys)
      if (
        ![
          "Fecha",
          "Fecha de firma",
          "Cantidad de fotos",
          "Versión checklist",
        ].includes(key)
      )
        ws.getColumn(key).numFmt = "@";
    ws.views = [{ state: "frozen", ySplit: 1 }];
    if (keys.length) {
      ws.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: 1, column: keys.length },
      };
      ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
      ws.getRow(1).fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFB51D30" },
      };
    }
    const widths =
      name === "Auditorías"
        ? { 1: 38, 3: 30, 5: 28, 10: 65, 12: 65, 15: 42 }
        : { 1: 38, 3: 30, 4: 28, 5: 22, 6: 55, 8: 65, 12: 50, 14: 50, 15: 55 };
    for (const [col, width] of Object.entries(widths))
      ws.getColumn(Number(col)).width = width;
    if (keys.includes("UUID interno"))
      ws.getColumn("UUID interno").hidden = true;
    ws.eachRow((row, n) => {
      row.alignment = { vertical: "top", wrapText: true };
      let lines = 1;
      row.eachCell((cell) => {
        if (ws.getColumn(cell.col).hidden) return;
        if (typeof cell.value === "string")
          lines = Math.max(
            lines,
            ...cell.value
              .split("\n")
              .map((line) =>
                Math.ceil(
                  line.length /
                    Math.max(10, (ws.getColumn(cell.col).width || 18) - 2),
                ),
              ),
          );
      });
      row.height = Math.min(409, Math.max(n === 1 ? 30 : 24, lines * 15 + 8));
      if (name === "Controles" && n > 1) {
        const state = Object.keys(STATES).find(
          (k) => STATES[k] === row.getCell(7).value,
        );
        const colors = {
          ok: "FFE5F3EA",
          observed: "FFFBE5E8",
          pending: "FFEDF0F4",
          na: "FFF1F1F1",
        };
        if (state) {
          row.getCell(7).fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: colors[state] },
          };
          row.getCell(7).font = { bold: true };
        }
      }
    });
    if (data.length) {
      ws.getColumn("B").numFmt = "dd/mm/yyyy";
    }
    ws.pageSetup = {
      orientation: "landscape",
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      printTitlesRow: "1:1",
    };
  }
  const summarySheet = wb.getWorksheet("Auditorías");
  summarySheet.getColumn(12).width = 65;
  summarySheet.getColumn(15).width = 42;
  summarySheet.getColumn(14).numFmt = "dd/mm/yyyy hh:mm";
  audits.forEach((a, index) => {
    if (a.managerSignature) {
      summarySheet.getRow(index + 2).height = Math.max(
        90,
        summarySheet.getRow(index + 2).height || 0,
      );
      const image = wb.addImage({
        base64: a.managerSignature.data,
        extension: "png",
      });
      summarySheet.addImage(image, {
        tl: { col: 14.03, row: index + 1.22 },
        ext: { width: 230, height: 75 },
      });
    }
  });
  const schedule = wb.addWorksheet("Cronograma");
  const headerRows = structuredClone(OFFICIAL_CATALOG.cronogramaHeaders);
  headerRows[1][1] = "Código";
  const columnSectors = headerRows[0].slice(3).map((s) => sectorKey(s));
  // Los sectores manuales adicionales se anexan, sin alterar A:H de la referencia.
  for (const a of audits)
    for (const i of a.items)
      if (!columnSectors.includes(sectorKey(i.sectorName))) {
        columnSectors.push(sectorKey(i.sectorName));
        headerRows[0].push(i.sectorName);
        headerRows[1].push("observaciones");
      }
  schedule.addRows(headerRows);
  schedule.getColumn(1).width = 15;
  schedule.getColumn(2).width = 16;
  schedule.getColumn(3).width = 32;
  for (let col = 4; col <= 3 + columnSectors.length; col++)
    schedule.getColumn(col).width = 65;
  for (const a of audits) {
    const values = columnSectors.map((sector) => {
      const items = a.items.filter((i) => sectorKey(i.sectorName) === sector);
      if (!items.length) return null;
      const observations = items
        .filter((i) => i.observation)
        .map((i) => `${i.name}: ${i.observation}`);
      if (observations.length) return observations.join("\n");
      return Object.entries(counts({ items }))
        .filter(([, n]) => n)
        .map(([state, n]) => `${n} ${STATES[state]}`)
        .join(" · ");
    });
    const row = schedule.addRow([
      excelDate(a.date),
      a.branch.code || null,
      a.branch.name + (a.status === "completed" ? "" : " · BORRADOR"),
      ...values,
    ]);
    row.height = Math.min(
      300,
      Math.max(
        45,
        ...values.map(
          (s) =>
            (s || "")
              .split("\n")
              .reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 65)), 0) *
              15 +
            12,
        ),
      ),
    );
  }
  schedule.getColumn(1).numFmt = "dd/mm/yyyy";
  for (let col = 2; col <= 3 + columnSectors.length; col++)
    schedule.getColumn(col).numFmt = "@";
  schedule.views = [
    { state: "frozen", xSplit: 3, ySplit: 2, showGridLines: false },
  ];
  schedule.eachRow((row, n) => {
    row.alignment = { vertical: "top", wrapText: true };
    if (n <= 2) {
      row.height = 24;
      row.font = { bold: true, color: { argb: "FFFFFFFF" } };
      row.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFB51D30" },
      };
    } else if (audits[n - 3]?.status !== "completed") {
      row.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFFFF4D8" },
      };
    }
  });
  schedule.autoFilter = {
    from: { row: 2, column: 1 },
    to: { row: 2, column: 3 + columnSectors.length },
  };
  schedule.pageSetup = {
    orientation: "landscape",
    paperSize: 9,
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    printTitlesRow: "1:2",
  };
  const photos = audits.flatMap((a) =>
    a.items.flatMap((i) => i.photos.map((p) => ({ a, i, p }))),
  );
  if (photos.length) {
    const sheet = wb.addWorksheet("Evidencias");
    sheet.columns = [
      { header: "Auditoría", key: "audit", width: 38 },
      { header: "Sucursal", key: "branch", width: 28 },
      { header: "Sector", key: "sector", width: 22 },
      { header: "Control", key: "control", width: 45 },
      { header: "Descripción", key: "description", width: 50 },
      { header: "Fotografía", key: "photo", width: 55 },
    ];
    for (const { a, i, p } of photos) {
      const row = sheet.addRow({
        audit: auditReference(a),
        branch: a.branch.name,
        sector: i.sectorName,
        control: i.name,
        description: p.description || null,
      });
      row.height = 150;
      row.alignment = { vertical: "top", wrapText: true };
      const mime = p.data.match(/^data:image\/(jpeg|png);base64,/);
      if (mime) {
        const image = wb.addImage({ base64: p.data, extension: mime[1] });
        sheet.addImage(image, {
          tl: { col: 5, row: row.number - 1 },
          ext: { width: 260, height: 180 },
        });
      } else
        row.getCell(6).value =
          "Evidencia disponible en el informe imprimible y respaldo.";
    }
    sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    sheet.getRow(1).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFB51D30" },
    };
    sheet.views = [{ state: "frozen", ySplit: 1 }];
  }
  return wb;
}
export async function excelBlob(audits, options) {
  const wb = await workbook(audits, options);
  return new Blob([await wb.xlsx.writeBuffer()], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}
export function download(blob, name) {
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export async function exportExcel(audits, share = false, data) {
  const blob = await excelBlob(audits, { data }),
    name = `CAPO-auditorias-${new Date().toISOString().slice(0, 10)}.xlsx`,
    file = new File([blob], name, { type: blob.type });
  if (share && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: "Informe CAPO" });
  } else download(blob, name);
}
