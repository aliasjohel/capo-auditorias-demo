import {
  STATES,
  RELATIONS,
  FOLLOWUPS,
  interventionItems,
  pendingWithEvidence,
} from "./domain.js";
import { formatDate } from "./references.js";
import { selectedVideos } from "./video.js";
import { excelImage } from "./export.js";

const RED = "#b51d30",
  GOLD = "#ffd459",
  INK = "#202938",
  MUTED = "#606979";
const paragraph = (text, extra = {}) => ({
  text: String(text ?? ""),
  margin: [0, 0, 0, 3],
  ...extra,
});
const dateTime = (value) =>
  new Date(value).toLocaleString("es-AR", { hour12: false });
let engine;
async function pdfEngine() {
  engine ??= Promise.all([
    import("pdfmake/build/pdfmake.js"),
    import("pdfmake/build/vfs_fonts.js"),
  ]).then(([pdf, fonts]) => {
    const instance = pdf.default;
    instance.addVirtualFileSystem(fonts.default);
    // All images and fonts are embedded. Reports must never fetch remote resources.
    instance.setUrlAccessPolicy(() => false);
    return instance;
  });
  return engine;
}
export async function pdfDefinition(audits, { logoData } = {}) {
  const images = {},
    content = [],
    videoNames = new Map(
      selectedVideos(audits).map((v) => [v.video.id, v.name]),
    );
  let imageNumber = 0;
  const addImage = async (data) => {
    const key = "image" + imageNumber++;
    images[key] = (await excelImage(data)).base64;
    return key;
  };
  const logo = logoData ? await addImage(logoData) : null;
  if (!audits.length)
    content.push(
      paragraph(
        "Sin controles con intervención para los filtros seleccionados.",
      ),
    );
  for (const original of audits) {
    const a = { ...original, items: interventionItems(original.items) };
    content.push({
      canvas: [{ type: "rect", x: 0, y: 0, w: 515, h: 6, color: RED }],
      margin: [0, content.length ? 16 : 0, 0, 9],
    });
    content.push({
      columns: [
        {
          width: "*",
          stack: [
            paragraph("CAPO AUDITORÍAS · DEMO", {
              color: RED,
              bold: true,
              fontSize: 11,
            }),
            paragraph(
              a.reportScope || "Dirección · controles con intervención",
              { fontSize: 18, bold: true },
            ),
            paragraph(a.branch.name, { fontSize: 13, bold: true }),
          ],
        },
        ...(logo ? [{ image: logo, fit: [48, 48], width: 52 }] : []),
      ],
    });
    content.push({
      canvas: [{ type: "rect", x: 0, y: 0, w: 515, h: 3, color: GOLD }],
      margin: [0, 2, 0, 10],
    });
    if (a.status !== "completed")
      content.push(
        paragraph("BORRADOR · INFORME PROVISIONAL", { bold: true, color: RED }),
      );
    content.push(
      paragraph(
        `Fecha: ${formatDate(a.date)} · Inicio: ${a.startTime || ""} · Fin: ${a.endTime || (a.status === "completed" ? "No registrado" : "En curso")}`,
      ),
    );
    content.push(
      paragraph(
        `Auditor: ${a.auditor}\nEncargado: ${a.responsible || "Sin especificar"}`,
      ),
    );
    if (a.general) {
      content.push(paragraph("Observaciones generales", { bold: true }));
      content.push(paragraph(a.general));
    }
    content.push(
      paragraph(`${a.items.length} controles con intervención incluidos`, {
        color: MUTED,
        margin: [0, 2, 0, 8],
      }),
    );
    if (!a.items.length)
      content.push(
        paragraph(
          "Sin controles con intervención para informar con esta selección.",
        ),
      );
    const pending = pendingWithEvidence(a).length;
    if (pending)
      content.push(
        paragraph(
          `${pending} controles pendientes contienen anotaciones o evidencias; no están contabilizados como irregularidades.`,
          { color: "#79520b", background: "#fff3cd" },
        ),
      );
    for (const warning of a.historicalWarnings || [])
      content.push(
        paragraph(
          `Vínculo histórico a revisar · ${warning.controlName}: ${warning.reason}`,
          { color: RED },
        ),
      );
    for (const sector of [...new Set(a.items.map((i) => i.sectorId))]) {
      content.push({
        table: {
          widths: ["*"],
          body: [
            [
              {
                text: a.items.find((i) => i.sectorId === sector).sectorName,
                bold: true,
                fillColor: "#f8ecee",
                margin: [5, 5, 5, 5],
              },
            ],
          ],
        },
        layout: "noBorders",
        margin: [0, 7, 0, 7],
      });
      for (const i of a.items.filter((i) => i.sectorId === sector)) {
        content.push(
          paragraph(`${i.name} · ${STATES[i.status]}`, {
            bold: true,
            fontSize: 11,
            margin: [0, 3, 0, 7],
          }),
        );
        if (i.observation) content.push(paragraph(i.observation));
        if (i.followup)
          content.push(
            paragraph(`Seguimiento: ${FOLLOWUPS[i.followup] || i.followup}`),
          );
        if (i.relation && i.relation !== "new")
          content.push(
            paragraph(
              `Clasificación histórica: ${RELATIONS[i.relation] || ""}`,
            ),
          );
        if (
          i.status === "observed" ||
          i.resolution === "solved" ||
          i.resolutionEvents?.length ||
          i.resolutionUpdatedAt ||
          i.resolvedAt
        )
          content.push(
            paragraph(
              `Resolución: ${i.resolution === "solved" ? "Solucionada" : "Pendiente"}`,
            ),
          );
        if (i.claim) content.push(paragraph(`Acción realizada: ${i.claim}`));
        if (i.resolvedAt)
          content.push(
            paragraph(`Fecha de resolución: ${dateTime(i.resolvedAt)}`),
          );
        for (const e of i.resolutionEvents || [])
          content.push(
            paragraph(
              `Resolución · ${dateTime(e.at)}: ${e.to === "solved" ? "Solucionada" : "Pendiente"}`,
            ),
          );
        if (i.previousId)
          content.push(
            paragraph(
              `Antecedente: ${i.linkedLabel || "Referencia histórica no disponible"}`,
            ),
          );
        for (const video of i.videos || []) {
          content.push(
            paragraph(
              `Video: ${videoNames.get(video.id) || video.name} · ${video.duration.toFixed(1)} s · ${(video.size / 1024 / 1024).toFixed(2)} MB`,
              { bold: true },
            ),
          );
          if (video.description) content.push(paragraph(video.description));
          content.push(
            paragraph("El video original se comparte como archivo adjunto.", {
              fontSize: 9,
              color: MUTED,
            }),
          );
        }
        for (let n = 0; n < i.photos.length; n += 2) {
          const columns = [];
          for (const photo of i.photos.slice(n, n + 2))
            columns.push({
              width: "*",
              stack: [
                {
                  image: await addImage(photo.data),
                  fit: [244, 135],
                  alignment: "left",
                  margin: [0, 3, 0, 4],
                },
                paragraph(photo.description, { fontSize: 9, color: MUTED }),
              ],
            });
          if (columns.length === 1) columns.push({ width: "*", text: "" });
          content.push({ columns, columnGap: 12, margin: [0, 2, 0, 8] });
        }
        content.push({
          canvas: [
            {
              type: "line",
              x1: 0,
              y1: 0,
              x2: 515,
              y2: 0,
              lineWidth: 0.5,
              lineColor: "#e0e3e9",
            },
          ],
          margin: [0, 5, 0, 8],
        });
      }
    }
    if (a.visitNotesOmitted)
      content.push(
        paragraph(
          "Las observaciones comunes a toda la visita se omitieron de este extracto.",
          { fontSize: 9, color: MUTED },
        ),
      );
    else {
      content.push(
        paragraph("Observaciones y sugerencias del encargado", {
          bold: true,
          fontSize: 11,
        }),
      );
      content.push(
        paragraph(a.managerFeedback || "Sin observaciones registradas"),
      );
    }
    for(const sectorSignature of a.sectorSignatures||[]){
      content.push({stack:[
        paragraph(`Firma del auditor · ${sectorSignature.sectorName}`,{bold:true,fontSize:11}),
        {image:await addImage(sectorSignature.data),fit:[200,55],margin:[0,2,0,4]},
        paragraph(`${sectorSignature.name} · ${dateTime(sectorSignature.signedAt)}`),
        paragraph('Firma manuscrita de este sector y esta visita. No es una firma digital certificada.',{fontSize:9,color:MUTED})
      ],unbreakable:true,margin:[0,6,0,6]});
    }
    const sig = [
      paragraph("Firma del encargado", { bold: true, fontSize: 11 }),
      paragraph(
        "Firma electrónica manuscrita, opcional; no es una firma digital certificada.",
        { fontSize: 9, color: MUTED },
      ),
    ];
    if (a.managerSignature) {
      sig.push({
        image: await addImage(a.managerSignature.data),
        fit: [200, 55],
        margin: [0, 2, 0, 4],
      });
      sig.push(
        paragraph(
          `${a.managerSignature.name} · ${dateTime(a.managerSignature.signedAt)}`,
        ),
      );
      if (a.reportAudience === "sector" || a.reportSectorId)
        sig.push(
          paragraph(
            "Firma registrada para la visita completa. Este informe es un extracto por sector.",
            { fontSize: 9, color: MUTED },
          ),
        );
    } else
      sig.push(
        paragraph(
          `Firma: __________________________\nAclaración: ${a.responsible || "__________________________"}`,
          { margin: [0, 14, 0, 6] },
        ),
      );
    if(!a.sectorSignatures?.length)sig.push({
      stack: [
        paragraph("Firma del auditor: __________________________"),
        paragraph(`Aclaración: ${a.auditor}`),
      ],
      unbreakable: true,
      margin: [0, 6, 0, 0],
    });
    content.push({ stack: sig, unbreakable: true, margin: [0, 6, 0, 4] });
  }
  return {
    pageSize: "A4",
    pageMargins: [40, 32, 40, 38],
    defaultStyle: {
      font: "Roboto",
      fontSize: 9.5,
      color: INK,
      lineHeight: 1.15,
    },
    info: {
      title: "Informe CAPO Auditorías",
      author: "CAPO",
      subject: "Informe de controles",
      creator: "CAPO Auditorías",
    },
    images,
    content,
    footer: (page, total) => ({
      text: `CAPO Auditorías · DEMO     |     Página ${page} de ${total}`,
      fontSize: 8,
      color: MUTED,
      alignment: "center",
      margin: [40, 10, 40, 0],
    }),
  };
}
async function documentFor(audits, { logoUrl, logoData } = {}) {
  if (!logoData && logoUrl) {
    const response = await fetch(logoUrl);
    if (!response.ok) throw Error("No se pudo cargar el logo de CAPO.");
    const blob = await response.blob();
    logoData = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }
  const pdf = await pdfEngine();
  return pdf.createPdf(await pdfDefinition(audits, { logoData }));
}
export async function reportPdfBlob(audits, options) {
  return (await documentFor(audits, options)).getBlob();
}
export async function printReportPdf(audits, options, win) {
  return (await documentFor(audits, options)).print(win);
}
