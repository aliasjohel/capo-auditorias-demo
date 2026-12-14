import {historyView} from './archive-visibility.js';
import {
  counts,
  STATES,
  RELATIONS,
  filtered,
  linkedAntecedentLabel,
  linkWarnings,
  pendingWithEvidence,
  FOLLOWUPS,
  interventionItems,
} from "./domain.js";
import { formatDate } from "./references.js";
import { selectedVideos } from "./video.js";
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export const REPORT_SCOPES = {
  all: "Controles con intervención",
  observed: "Solo controles observados",
  unresolved: "Solo controles observados pendientes de resolución",
  recurrence: "Solo incidencias reincidentes",
  filtered: "Controles coincidentes con los filtros aplicados",
};
export function selectReport(
  data,
  filters = {},
  {
    audience = "direction",
    sectorId = "",
    includeVisitNotes = false,
    auditId,
    scope = "all",
    includeDrafts = false,
  } = {},
) {
  if (
    !["direction", "sector"].includes(audience) ||
    !Object.hasOwn(REPORT_SCOPES, scope)
  )
    throw Error("Elegí un tipo y alcance de informe válidos.");
  if (audience === "sector" && !sectorId)
    throw Error("Seleccioná el sector del informe.");
  data=historyView(data,{includeArchived:!!filters.includeArchived});
  const restrictedSector =
    audience === "sector" ? sectorId : filters.sector || "";
  const projections = filtered(data, filters),
    ids = new Set(projections.map((a) => a.id));
  const matches = data.audits.filter(
    (a) =>
      ids.has(a.id) &&
      (!auditId || a.id === auditId) &&
      (a.status === "completed" || includeDrafts || filters.status === "draft"),
  );
  const reports = matches.map((a) => {
    const copy = structuredClone(a),
      matchingIds = new Set(
        projections.find((p) => p.id === a.id)?.items.map((i) => i.id) || [],
      );
    copy.items = interventionItems(copy.items).filter(
      (i) =>
        (audience !== "sector" || i.sectorId === sectorId) &&
        matchingIds.has(i.id) &&
        (scope !== "observed" || i.status === "observed") &&
        (scope !== "unresolved" ||
          (i.status === "observed" && i.resolution !== "solved")) &&
        (scope !== "recurrence" ||
          (i.status === "observed" && i.relation === "recurrence")),
    );
    if(copy.sectorSignatures && restrictedSector)copy.sectorSignatures=copy.sectorSignatures.filter(s=>s.sectorId===restrictedSector);
    if (restrictedSector && !includeVisitNotes) {
      copy.general = "";
      copy.managerFeedback = "";
      copy.visitNotesOmitted = true;
    }
    copy.items.forEach((i) => {
      if (i.previousId)
        i.linkedLabel = linkedAntecedentLabel(data, a, i, {
          sectorId: restrictedSector || undefined,
        });
    });
    const includedIds = new Set(copy.items.map((i) => i.id));
    copy.historicalWarnings = linkWarnings(data, a)
      .filter((w) => includedIds.has(w.control.id))
      .map((w) => ({ controlName: w.control.name, reason: w.reason }));
    copy.reportAudience = audience;
    copy.reportSectorId = restrictedSector || "";
    copy.reportScope =
      audience === "direction"
        ? scope === "all"
          ? "Dirección · controles con intervención"
          : "Dirección · controles seleccionados"
        : `Sector · ${copy.items[0]?.sectorName || ""}`;
    copy.reportControlScope = REPORT_SCOPES[scope];
    copy.provisional = a.status !== "completed";
    return copy;
  });
  return auditId ? reports : reports.filter((a) => a.items.length);
}
export function signatureHTML(a) {
  const sig = a.managerSignature;
  return `<section class="manager-conformity"><h3>Firma del encargado</h3><p class="muted">Firma electrónica manuscrita, opcional; no es una firma digital certificada.</p>${sig ? `<img class="signature-image" src="${sig.data}" alt="Firma manuscrita del encargado"><p>${esc(sig.name)} · ${esc(new Date(sig.signedAt).toLocaleString("es-AR", { hour12: false }))}</p>${a.reportAudience === "sector" || a.reportSectorId ? '<p class="muted">Firma registrada para la visita completa. Este informe es un extracto por sector.</p>' : ""}` : `<div class="paper-signature">Firma: __________________________<br>Aclaración: ${esc(a.responsible) || "__________________________"}</div><p class="muted">Sin firma registrada. Espacio disponible para firma en papel.</p>`}</section>`;
}
export function managerHTML(a) {
  return `${a.visitNotesOmitted ? '<p class="muted">Las observaciones comunes a toda la visita se omitieron de este extracto.</p>' : `<section class="manager-feedback"><h3>Observaciones y sugerencias del encargado</h3><p>${esc(a.managerFeedback) || "Sin observaciones registradas"}</p></section>`}${signatureHTML(a)}`;
}
export function controlActivityHTML(i) {
  return `${i.followup ? `<p>Seguimiento: ${esc(FOLLOWUPS[i.followup] || i.followup)}</p>` : ""}
    ${i.relation && i.relation !== "new" ? `<p>Clasificación histórica: ${esc(RELATIONS[i.relation] || "")}</p>` : ""}
    ${i.status === "observed" || i.resolution === "solved" || i.resolutionEvents?.length || i.resolutionUpdatedAt || i.resolvedAt ? `<p>Resolución: ${i.resolution === "solved" ? "Solucionada" : "Pendiente"}</p>` : ""}
    ${i.claim ? `<p>Acción realizada: ${esc(i.claim)}</p>` : ""}
    ${i.resolvedAt ? `<p>Fecha de resolución: ${esc(new Date(i.resolvedAt).toLocaleString("es-AR", { hour12: false }))}</p>` : ""}
    ${(i.resolutionEvents || []).map((e) => `<p>Resolución · ${esc(new Date(e.at).toLocaleString("es-AR", { hour12: false }))}: ${e.to === "solved" ? "Solucionada" : "Pendiente"}</p>`).join("")}
    ${i.previousId ? `<p>Antecedente: ${esc(i.linkedLabel || "Referencia histórica no disponible")}</p>` : ""}`;
}
export function videoEvidenceHTML(a, i, { editable = false, names } = {}) {
  return (i.videos || [])
    .map(
      (
        v,
      ) => `<section class="video-evidence"><p><strong>Video: ${esc(names?.get(v.id) || v.name)}</strong> · ${v.duration.toFixed(1)} s · ${(v.size / 1024 / 1024).toFixed(2)} MB</p>
    ${editable ? `<label>Descripción del video<input data-video-desc="${v.id}" data-item="${i.id}" value="${esc(v.description)}"></label>` : `<p>${esc(v.description)}</p>`}
    <video controls playsinline preload="metadata" src="${esc(v.data)}" aria-label="${esc(v.name)}"></video>
    <p class="video-print-note">Archivo original adjunto al compartir el informe. El PDF identifica el video; no contiene un enlace temporal.</p>
    <div class="video-tools"><button type="button" class="secondary" data-action="video-download" data-audit="${a.id}" data-item="${i.id}" data-id="${v.id}">Descargar video original</button><button type="button" class="secondary" data-action="video-share" data-audit="${a.id}" data-item="${i.id}" data-id="${v.id}">Compartir video</button>${editable ? `<button type="button" class="text-button" data-action="video-remove" data-item="${i.id}" data-id="${v.id}">Eliminar video</button>` : ""}</div></section>`,
    )
    .join("");
}
export function sectorSignatureHTML(sig) {
  return `<section class="sector-auditor-signature" data-signature-sector="${esc(sig.sectorId)}"><h3>Firma del auditor · ${esc(sig.sectorName)}</h3><img class="signature-image" src="${esc(sig.data)}" alt="Firma del auditor de ${esc(sig.sectorName)}"><p>${esc(sig.name)} · ${esc(new Date(sig.signedAt).toLocaleString('es-AR',{hour12:false}))}</p><p class="muted">Firma manuscrita de este sector y esta visita. No es una firma digital certificada.</p></section>`;
}
export function reportHTML(audits,{resolution=()=>''}={}) {
  if (!audits.length)
    return '<div class="notice"><p>Sin controles con intervención para los filtros seleccionados.</p></div>';
  const videoNames = new Map(
    selectedVideos(audits).map((e) => [e.video.id, e.name]),
  );
  return audits
    .map((source) => {
      const a = { ...source, items: interventionItems(source.items) };
      return `<article class="report-audit">
      <div class="report-title"><img class="report-logo" src="./capo-icon-192-demo4-4d0f2e06.png" alt="CAPO"><span class="eyebrow">CAPO AUDITORÍAS · DEMO</span>
      <h2>${esc(a.reportScope || "Dirección · controles con intervención")}</h2>
      ${a.status !== "completed" ? '<strong class="provisional-label">BORRADOR · INFORME PROVISIONAL</strong>' : ""}
      <h3>${esc(a.branch.name)}</h3></div>
      <div class="detail-meta"><p>Fecha: ${formatDate(a.date)} · Inicio: ${esc(a.startTime)} · Fin: ${esc(a.endTime || (a.status === "completed" ? "No registrado" : "En curso"))}</p>
      <p>Auditor: ${esc(a.auditor)}<br>Encargado: ${esc(a.responsible || "Sin especificar")}</p>
      ${a.general ? `<h3>Observaciones generales</h3><p>${esc(a.general)}</p>` : ""}</div>
      <p>${a.items.length} controles con intervención incluidos</p>
      ${!a.items.length ? '<p class="no-interventions">Sin controles con intervención para informar con esta selección.</p>' : ""}
      ${pendingWithEvidence(a).length ? `<p class="report-warning">${pendingWithEvidence(a).length} controles pendientes contienen anotaciones o evidencias; no están contabilizados como irregularidades.</p>` : ""}
      ${(a.historicalWarnings || []).map((w) => `<p class="report-warning">Vínculo histórico a revisar · ${esc(w.controlName)}: ${esc(w.reason)}</p>`).join("")}
      ${[...new Set(a.items.map((i) => i.sectorId))]
        .map(
          (
            s,
          ) => `<section class="report-sector"><h3 class="report-sector-title">${esc(a.items.find((i) => i.sectorId === s).sectorName)}</h3>
      ${a.items
        .filter((i) => i.sectorId === s)
        .map(
          (
            i,
          ) => `<section class="detail-control"><h4>${esc(i.name)} <span class="badge ${i.status}">${STATES[i.status]}</span></h4>
      ${i.observation ? `<p>${esc(i.observation)}</p>` : ""}${controlActivityHTML(i)}${resolution(a,i)}
      ${videoEvidenceHTML(a, i, { names: videoNames })}<div class="detail-photos">${i.photos.map((p) => `<figure><img src="${esc(p.data)}" alt="${esc(p.description || "Evidencia")}" loading="eager"><figcaption>${esc(p.description)}</figcaption></figure>`).join("")}</div></section>`,
        )
        .join("")}</section>`,
        )
        .join("")}
      ${(a.sectorSignatures||[]).map(sectorSignatureHTML).join('')}${managerHTML(a)}${a.sectorSignatures?.length ? '' : `<section class="auditor-signature"><p>Firma del auditor: __________________________</p><p>Aclaración: ${esc(a.auditor)}</p></section>`}
    </article>`;
    })
    .join("");
}
