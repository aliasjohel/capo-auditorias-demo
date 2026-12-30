import { APP_NAME } from './branding.js';
import {
  STATES,
  RELATIONS,
  FOLLOWUPS,
  interventionItems,
  linkedAntecedentLabel,
} from "./domain.js";
import { selectedVideos, videoBlob } from "./video.js";
const excelDate = (value) => (value ? new Date(`${value}T00:00:00Z`) : null);
const localDateTime = (value) => {
  if (!value) return null;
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
export async function excelImage(data) {
  const match = data.match(/^data:image\/(png|jpeg);base64,/);
  if (match) return { base64: data, extension: match[1] };
  if (!/^data:image\/webp;base64,/.test(data))
    throw Error("La evidencia no tiene un formato de imagen admitido.");
  if (typeof document === "undefined")
    throw Error("La conversión de evidencias WebP requiere el navegador.");
  const image = new Image();
  image.src = data;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  canvas.getContext("2d").drawImage(image, 0, 0);
  return { base64: canvas.toDataURL("image/png"), extension: "png" };
}
export async function workbook(audits, { data: context } = {}) {
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  wb.creator = APP_NAME;
  wb.title = APP_NAME;
  const ws = wb.addWorksheet("Controles");
  const records = audits.flatMap((a) =>
    interventionItems(a.items).map((i) => ({ a, i })),
  );
  const maxPhotos = Math.max(0, ...records.map(({ i }) => i.photos.length));
  const videoNames = new Map(
    selectedVideos(audits).map((e) => [e.video.id, e.name]),
  );
  const columns = [
    ["Fecha", 16],
    ["Sucursal", 30],
    ["Auditor", 25],
    ["Encargado", 25],
    ["Sector", 22],
    ["Control realizado", 42],
    ["Estado del control", 20],
    ["Observaciones", 55],
    ["Seguimiento de la incidencia", 28],
    ["Resolución", 20],
    ["Evidencias fotográficas", 42],
    ["Observaciones del encargado", 55],
    ["Código de sucursal", 20],
    ["Inicio", 14],
    ["Fin", 14],
    ["Estado de la visita", 24],
    ["Observaciones generales", 55],
    ["Acción realizada", 50],
    ["Antecedente", 55],
    ["Clasificación histórica", 25],
    ["Fecha de resolución", 24],
    ["Historial de resolución", 50],
    ["Aclaración de firma", 28],
    ["Fecha y hora de firma", 25],
    ["Firma del encargado", 38],
    ["Videos adjuntos", 60],
    ...Array.from({ length: maxPhotos }, (_, n) => [`Fotografía ${n + 1}`, 30]),
    ["Firmante del auditor por sector", 28],
    ["Fecha de firma del sector", 25],
    ["Firma del auditor por sector", 38],
  ];
  ws.columns = columns.map(([header, width]) => ({
    header,
    key: header,
    width,
  }));
  ws.views = [{ state: "frozen", ySplit: 1, xSplit: 2, showGridLines: false }];
  ws.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: Math.max(1, records.length + 1), column: columns.length },
  };
  const imageIds = new Map();
  async function addImage(data, column, row) {
    if (!imageIds.has(data)) {
      const image = await excelImage(data);
      let width = 190,
        height = 100;
      if (typeof Image !== "undefined") {
        const img = new Image();
        img.src = image.base64;
        await img.decode();
        width = img.naturalWidth;
        height = img.naturalHeight;
      } else if (image.extension === "png") {
        const raw = atob(image.base64.split(",")[1].slice(0, 64)),
          bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0)),
          view = new DataView(bytes.buffer);
        width = view.getUint32(16);
        height = view.getUint32(20);
      }
      const scale = Math.min(190 / width, 100 / height);
      imageIds.set(data, {
        id: wb.addImage(image),
        extent: { width: width * scale, height: height * scale },
      });
    }
    ws.addImage(imageIds.get(data).id, {
      tl: { col: column - 1 + 0.04, row: row - 1 + 0.38 },
      ext: imageIds.get(data).extent,
      editAs: "oneCell",
    });
  }
  for (const { a, i } of records) {
    const sectorSignature=a.sectorSignatures?.find(s=>s.sectorId===i.sectorId);
    const linked = i.previousId
      ? i.linkedLabel ||
        linkedAntecedentLabel(
          context || { audits, controls: [], controlLinks: [] },
          a,
          i,
          { sectorId: a.reportSectorId || undefined },
        )
      : "";
    const row = ws.addRow({
      Fecha: excelDate(a.date),
      Sucursal: a.branch.name,
      Auditor: a.auditor,
      Encargado: a.responsible || "",
      Sector: i.sectorName,
      "Control realizado": i.name,
      "Estado del control": STATES[i.status],
      Observaciones: i.observation,
      "Seguimiento de la incidencia": FOLLOWUPS[i.followup] || "",
      Resolución:
        i.status === "observed" ||
        i.resolution === "solved" ||
        i.resolutionEvents?.length ||
        i.resolutionUpdatedAt ||
        i.resolvedAt
          ? i.resolution === "solved"
            ? "Solucionada"
            : "Pendiente"
          : "",
      "Evidencias fotográficas": i.photos.length
        ? i.photos
            .map((p, n) => `${n + 1}. ${p.description || "Evidencia adjunta"}`)
            .join("\n")
        : "Sin fotografías",
      "Observaciones del encargado": a.managerFeedback || "",
      "Código de sucursal": a.branch.code || "",
      Inicio: a.startTime,
      Fin: a.endTime || "",
      "Estado de la visita":
        a.status === "completed" ? "Finalizada" : "BORRADOR · Provisional",
      "Observaciones generales": a.general || "",
      "Acción realizada": i.claim || "",
      Antecedente: linked,
      "Clasificación histórica":
        i.relation && i.relation !== "new" ? RELATIONS[i.relation] || "" : "",
      "Fecha de resolución": localDateTime(
        i.resolvedAt || i.resolutionUpdatedAt,
      ),
      "Historial de resolución": (i.resolutionEvents || [])
        .map(
          (e) =>
            `${new Date(e.at).toLocaleString("es-AR", { hour12: false })}: ${e.to === "solved" ? "Solucionada" : "Pendiente"}`,
        )
        .join("\n"),
      "Aclaración de firma": a.managerSignature?.name || "",
      "Firmante del auditor por sector": sectorSignature?.name || "",
      "Fecha de firma del sector": localDateTime(sectorSignature?.signedAt),
      "Firma del auditor por sector": sectorSignature ? `Firma de ${sectorSignature.sectorName}` : "",
      "Fecha y hora de firma": localDateTime(a.managerSignature?.signedAt),
      "Firma del encargado": a.managerSignature
        ? "Firma del encargado"
        : "Sin firma registrada · disponible en papel",
      "Videos adjuntos": (i.videos || [])
        .map(
          (v) =>
            `${videoNames.get(v.id)} · ${v.duration.toFixed(1)} s · ${(v.size / 1024 / 1024).toFixed(2)} MB${v.description ? " · " + v.description : ""}`,
        )
        .join("\n"),
      ...Object.fromEntries(
        i.photos.map((p, n) => [
          `Fotografía ${n + 1}`,
          p.description || `Evidencia ${n + 1}`,
        ]),
      ),
    });
    row.alignment = { vertical: "top", wrapText: true };
    let lines = 1;
    row.eachCell((cell) => {
      if (typeof cell.value === "string")
        lines = Math.max(
          lines,
          ...cell.value
            .split("\n")
            .map((line) =>
              Math.ceil(
                line.length / Math.max(12, ws.getColumn(cell.col).width - 2),
              ),
            ),
        );
    });
    row.height = Math.min(
      409,
      Math.max(
        i.photos.length || a.managerSignature || sectorSignature ? 150 : 30,
        lines * 15 + 12,
      ),
    );
    const colors = {
      observed: "FFFBE5E8",
      ok: "FFE5F3EA",
      pending: "FFFFF4D8",
      na: "FFF1F1F1",
    };
    row.getCell(7).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: colors[i.status] },
    };
    if (a.managerSignature)
      await addImage(a.managerSignature.data, 25, row.number);
    if(sectorSignature)await addImage(sectorSignature.data,columns.length,row.number);
    for (let n = 0; n < i.photos.length; n++)
      await addImage(i.photos[n].data, 27 + n, row.number);
  }
  // A signed sector without interventions still needs its signature in the
  // individual report. This labelled footer does not create an audit control.
  for(const a of audits)for(const sig of a.sectorSignatures||[]){
    if(records.some(r=>r.a.id===a.id && r.i.sectorId===sig.sectorId))continue;
    const row=ws.addRow({Fecha:excelDate(a.date),Sucursal:a.branch.name,Auditor:a.auditor,Sector:sig.sectorName,"Control realizado":"Firma de sector · sin controles con intervención","Firmante del auditor por sector":sig.name,"Fecha de firma del sector":localDateTime(sig.signedAt),"Firma del auditor por sector":`Firma de ${sig.sectorName}`});
    row.height=150;
    await addImage(sig.data,columns.length,row.number);
  }
  // A visit with no intervention rows still has its own manager signature.
  for(const a of audits){
    if(!a.managerSignature || records.some(r=>r.a.id===a.id))continue;
    const sig=a.managerSignature;
    const row=ws.addRow({Fecha:excelDate(a.date),Sucursal:a.branch.name,Auditor:a.auditor,"Control realizado":"Firma del encargado · sin controles con intervención","Aclaración de firma":sig.name,"Fecha y hora de firma":localDateTime(sig.signedAt),"Firma del encargado":"Firma del encargado"});
    row.height=150;
    await addImage(sig.data,25,row.number);
  }
  ws.columns.forEach(
    (c, n) =>
      (c.numFmt =
        n === 0
          ? "dd/mm/yyyy"
          : ([20, 23].includes(n) || n===columns.length-2)
            ? "dd/mm/yyyy hh:mm"
            : "@"),
  );
  ws.getRow(1).height = 42;
  ws.getRow(1).alignment = { vertical: "middle", wrapText: true };
  ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  ws.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFB51D30" },
  };
  ws.pageSetup = {
    orientation: "landscape",
    paperSize: 9,
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    printTitlesRow: "1:1",
  };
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
    name = `${APP_NAME} - ${new Date().toISOString().slice(0, 10)}.xlsx`,
    file = new File([blob], name, { type: blob.type });
  return shareFiles(
    [
      file,
      ...selectedVideos(audits).map(
        (e) => new File([videoBlob(e.video)], e.name, { type: e.video.type }),
      ),
    ],
    share,
  );
}
export async function shareFiles(files, share = true) {
  if (share && navigator.canShare?.({ files })) {
    try {
      await navigator.share({ files, title: APP_NAME });
      return "shared";
    } catch (e) {
      if (e.name === "AbortError") throw e;
    }
  }
  if (files.length === 1) {
    download(files[0], files[0].name);
    return "downloaded";
  }
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  for (const file of files) zip.file(file.name, await file.arrayBuffer());
  zip.file(
    "LEER.txt",
    `${APP_NAME} · Informe y videos originales adjuntos.\nLos nombres de video coinciden con las referencias del informe.\nNo se requieren enlaces locales ni conexión para abrir los archivos.\n\n` +
      files.map((f) => f.name).join("\n"),
  );
  const blob = await zip.generateAsync({
    type: "blob",
    compression: "DEFLATE",
  });
  download(blob, `${APP_NAME} - Informe y videos.zip`);
  return "zip";
}
export async function exportVideos(audits, share = false) {
  const files = selectedVideos(audits).map(
    (e) => new File([videoBlob(e.video)], e.name, { type: e.video.type }),
  );
  if (!files.length) throw Error("No hay videos en esta selección.");
  return shareFiles(files, share);
}
export async function sharePDF(file, audits) {
  if (file.type !== "application/pdf")
    throw Error("Seleccioná el PDF guardado de este informe.");
  return shareFiles(
    [
      new File([file], `${APP_NAME} - Informe.pdf`, { type: "application/pdf" }),
      ...selectedVideos(audits).map(
        (e) => new File([videoBlob(e.video)], e.name, { type: e.video.type }),
      ),
    ],
    true,
  );
}
