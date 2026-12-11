import {
  counts,
  STATES,
  RELATIONS,
  filtered,
  linkedAntecedentLabel,
  linkWarnings,
  pendingWithEvidence,
} from "./domain.js";
import { auditReference, formatDate } from "./references.js";
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export const REPORT_SCOPES = {
  all: "Todos los controles",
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
  const restrictedSector =
    audience === "sector"
      ? sectorId
      : scope === "filtered"
        ? filters.sector
        : "";
  const projections = filtered(data, filters),
    ids = new Set(projections.map((a) => a.id));
  const matches = data.audits.filter(
    (a) =>
      (auditId ? a.id === auditId : ids.has(a.id)) &&
      (a.status === "completed" || includeDrafts),
  );
  const reports = matches
    .map((a) => {
      const copy = structuredClone(a),
        matchingIds = new Set(
          projections.find((p) => p.id === a.id)?.items.map((i) => i.id) || [],
        );
      copy.items = copy.items.filter(
        (i) =>
          (audience !== "sector" || i.sectorId === sectorId) &&
          (scope !== "filtered" || matchingIds.has(i.id)) &&
          (scope !== "observed" || i.status === "observed") &&
          (scope !== "unresolved" ||
            (i.status === "observed" && i.resolution !== "solved")) &&
          (scope !== "recurrence" ||
            (i.status === "observed" && i.relation === "recurrence")),
      );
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
            ? "Dirección · informe completo"
            : "Dirección · controles seleccionados"
          : `Sector · ${copy.items[0]?.sectorName || ""}`;
      copy.reportControlScope = REPORT_SCOPES[scope];
      copy.provisional = a.status !== "completed";
      return copy;
    })
    .filter((a) => a.items.length);
  if (!reports.length)
    throw Error(
      "No hay controles para el alcance solicitado. Por defecto se incluyen solo auditorías finalizadas; revisá los filtros, el sector o la opción de borradores.",
    );
  return reports;
}
export function signatureHTML(a) {
  const sig = a.managerSignature;
  return `<section class="manager-conformity"><h3>Firma del encargado</h3>${sig ? `<img class="signature-image" src="${sig.data}" alt="Firma manuscrita del encargado"><p>${esc(sig.name)} · ${esc(new Date(sig.signedAt).toLocaleString("es-AR", { hour12: false }))}</p>${a.reportAudience === "sector" || a.reportSectorId ? '<p class="muted">Firma registrada para la visita completa. Este informe es un extracto por sector.</p>' : ""}` : `<div class="paper-signature">Firma: __________________________<br>Aclaración: ${esc(a.responsible) || "__________________________"}</div><p class="muted">Sin firma registrada. Espacio disponible para firma en papel.</p>`}</section>`;
}
export function managerHTML(a) {
  return `${a.visitNotesOmitted ? '<p class="muted">Las observaciones comunes a toda la visita se omitieron de este extracto.</p>' : `<section class="manager-feedback"><h3>Observaciones y sugerencias del encargado</h3><p>${esc(a.managerFeedback) || "Sin observaciones registradas"}</p></section>`}${signatureHTML(a)}`;
}
export function reportHTML(audits) {
  return audits
    .map(
      (a) =>
        `<article class="report-audit"><div class="report-title"><span class="eyebrow">CAPO AUDITORÍAS</span><h2>${esc(a.reportScope || "Dirección · informe completo")}</h2><p class="report-reference">${auditReference(a)}</p>${a.status !== "completed" ? '<strong class="provisional-label">BORRADOR · INFORME PROVISIONAL</strong>' : ""}<h3>${esc(a.branch.name)}</h3><p>${esc(a.reportControlScope || "Controles seleccionados")}</p></div><div class="detail-meta"><p>Fecha: ${formatDate(a.date)} · Inicio: ${esc(a.startTime)} · Fin: ${esc(a.endTime || (a.status === "completed" ? "No registrado" : "En curso"))}</p><p>Auditor: ${esc(a.auditor)}<br>Encargado: ${esc(a.responsible || "Sin especificar")}<br>Estado: ${a.status === "completed" ? "Finalizada" : "Borrador provisional"} · Checklist versión ${a.checklistVersion}</p>${a.general ? `<h3>Observaciones generales</h3><p>${esc(a.general)}</p>` : ""}</div><div class="audit-info">${Object.entries(
          counts(a),
        )
          .map(([k, v]) => `<span class="badge ${k}">${v} ${STATES[k]}</span>`)
          .join(
            "",
          )}<span>${a.items.length} controles incluidos</span></div>${pendingWithEvidence(a).length ? `<p class="report-warning">${pendingWithEvidence(a).length} controles pendientes contienen anotaciones o evidencias; no están contabilizados como irregularidades.</p>` : ""}${(a.historicalWarnings || []).map((w) => `<p class="report-warning">Vínculo histórico a revisar · ${esc(w.controlName)}: ${esc(w.reason)}</p>`).join("")}${[
          ...new Set(a.items.map((i) => i.sectorId)),
        ]
          .map(
            (s) =>
              `<section class="report-sector"><h3 class="report-sector-title">${esc(a.items.find((i) => i.sectorId === s).sectorName)}</h3>${a.items
                .filter((i) => i.sectorId === s)
                .map(
                  (i) =>
                    `<section class="detail-control"><h4>${esc(i.name)} <span class="badge ${i.status}">${STATES[i.status]}</span></h4>${i.description ? `<p>${esc(i.description)}</p>` : ""}<p>${esc(i.observation) || "Sin observaciones"}</p>${i.status === "observed" ? `<p>${RELATIONS[i.relation]} · ${i.resolution === "solved" ? "Solucionada" : "Pendiente de resolución"}</p><p>Reclamo: ${esc(i.claim) || "No registrado"}</p>${i.resolvedAt ? `<p>Fecha de resolución: ${esc(new Date(i.resolvedAt).toLocaleString("es-AR", { hour12: false }))}</p>` : ""}${i.previousId ? `<p>Antecedente: ${esc(i.linkedLabel || "Referencia histórica no disponible")}</p>` : ""}` : ""}<div class="detail-photos">${i.photos.map((p) => `<figure><img src="${p.data}" alt="${esc(p.description || "Evidencia")}" loading="eager"><figcaption>${esc(p.description)}</figcaption></figure>`).join("")}</div></section>`,
                )
                .join("")}</section>`,
          )
          .join(
            "",
          )}${managerHTML(a)}<section class="auditor-signature"><p>Firma del auditor: __________________________</p><p>Aclaración: ${esc(a.auditor)}</p></section></article>`,
    )
    .join("");
}
