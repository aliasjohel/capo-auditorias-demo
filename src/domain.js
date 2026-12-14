import {historyView} from './archive-visibility.js';
import {catalogAvailable} from './catalog.js';
import {
  rootControlId,
  controlsEquivalent,
  validateControlLinks,
} from "./equivalence.js";
import { auditReference, formatDate, brief } from "./references.js";
import { VIDEO_TYPES } from "./video.js";
export { auditReference, formatDate };
export const STATES = {
  pending: "Pendiente",
  ok: "OK",
  observed: "Observado",
  na: "No aplica",
};
export const RELATIONS = {
  new: "Incidencia nueva",
  recurrence: "Reincidencia",
  continues: "Continúa pendiente",
  solved: "Anterior solucionada",
};
export const FOLLOWUPS = {
  informed: "Informado",
  pending_management: "Pendiente de gestión",
  pending_authorization: "Pendiente de autorización",
};
// Los campos nuevos son opcionales: nunca se atribuye una gestión a datos antiguos.
export function hasIntervention(i) {
  return (
    i.status === "observed" ||
    !!i.observation?.trim() ||
    !!i.photos?.length ||
    !!i.videos?.length ||
    !!i.claim?.trim() ||
    !!i.followup ||
    i.resolution === "solved" ||
    !!i.resolvedAt ||
    !!i.resolutionUpdatedAt ||
    !!i.resolutionEvents?.length ||
    !!i.previousId ||
    (!!i.relation && i.relation !== "new")
  );
}
export const interventionItems = (items) => items.filter(hasIntervention);
export const uid = () => crypto.randomUUID();
export const now = () => new Date().toISOString();
export const auditOrder = (a, b) =>
  b.date.localeCompare(a.date) ||
  (b.startTime || "").localeCompare(a.startTime || "") ||
  (b.createdAt || "").localeCompare(a.createdAt || "");
export function localDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function initialData() {
  return {
    schema: 1,
    branches: [],
    sectors: [
      "Caja",
      "Depósito",
      "Salón y vidrieras",
      "Mantenimiento",
      "Sistema",
    ].map((name, i) => ({ id: uid(), name, active: true, order: i })),
    controls: [],
    audits: [],
    checklistVersion: 1,
  };
}
export function createAudit(data, fields) {
  const branch=data.branches.find(b=>b.id===fields.branchId);
  if(branch?.deletedAt||branch?.active===false)throw Error("La sucursal fue desactivada o eliminada. Elegí una sucursal activa.");
  const id = uid();
  const controls = data.controls
    .filter(
      (c) =>
        catalogAvailable(c) &&
        rootControlId(data, c.id) === c.id &&
        data.sectors.some((s) => s.id === c.sectorId && catalogAvailable(s)) &&
        (!c.branchIds?.length || c.branchIds.includes(fields.branchId)),
    )
    .sort(
      (a, b) =>
        data.sectors.find((s) => s.id === a.sectorId).order -
          data.sectors.find((s) => s.id === b.sectorId).order ||
        a.order - b.order,
    );
  return {
    ...fields,
    id,
    reference: auditReference(id),
    branch: structuredClone(
      data.branches.find((b) => b.id === fields.branchId),
    ),
    checklistVersion: data.checklistVersion,
    status: "draft",
    createdAt: now(),
    updatedAt: now(),
    revision: 1,
    managerFeedback: "",
    items: controls.map((c) => ({
      ...structuredClone(c),
      sectorName: data.sectors.find((s) => s.id === c.sectorId).name,
      status: "pending",
      observation: "",
      photos: [],
      relation: "new",
      followup: "",
      previousId: "",
      resolution: "pending",
      claim: "",
    })),
  };
}
export function counts(a) {
  const r = { pending: 0, ok: 0, observed: 0, na: 0 };
  for (const i of a.items) r[i.status]++;
  return r;
}
export function progress(a) {
  return a.items.length
    ? Math.round((100 * (a.items.length - counts(a).pending)) / a.items.length)
    : 0;
}
export function history(data, branchId, controlId, excludeId) {
  data=historyView(data,{includeArchived:true});
  return data.audits
    .filter(
      (a) =>
        a.status === "completed" &&
        a.branchId === branchId &&
        a.id !== excludeId,
    )
    .flatMap((a) =>
      a.items
        .filter((i) => controlsEquivalent(data, i.id, controlId))
        .map((item) => ({ audit: a, item })),
    )
    .sort((a, b) => auditOrder(a.audit, b.audit));
}
export function pendingWithEvidence(a) {
  return a.items.filter(
    (i) =>
      i.status === "pending" &&
      (i.observation.trim() || i.photos.length || i.videos?.length),
  );
}
function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return false;
  const d = new Date(value + "T00:00:00Z");
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value;
}
const validTime = (value) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value || "");
export function chronologicalPredecessor(previous, current) {
  if (!validDate(previous.date) || !validDate(current.date)) return false;
  if (
    (previous.startTime && !validTime(previous.startTime)) ||
    (current.startTime && !validTime(current.startTime))
  )
    return false;
  if (previous.date !== current.date) return previous.date < current.date;
  return (
    validTime(previous.startTime) &&
    validTime(current.startTime) &&
    previous.startTime < current.startTime
  );
}
export function antecedentValidation(
  data,
  current,
  item,
  previousId,
  previousControlId,
) {
  const previous = data.audits.find((a) => a.id === previousId);
  let reason = "";
  if (!previous) reason = "La auditoría anterior no está disponible.";
  else if (previous.id === current.id)
    reason = "La auditoría actual no puede ser su propio antecedente.";
  else if (previous.status !== "completed")
    reason = "El antecedente debe ser una auditoría finalizada.";
  else if (previous.branchId !== current.branchId)
    reason = "El antecedente pertenece a otra sucursal.";
  else if (!chronologicalPredecessor(previous, current))
    reason =
      "La visita debe ser anterior en fecha y hora. Para el mismo día se requieren horarios válidos y estrictamente anteriores.";
  let candidates =
    previous?.items.filter((i) =>
      previousControlId ? i.id === previousControlId : i.id === item.id,
    ) || [];
  if (!previousControlId && !candidates.length)
    candidates =
      previous?.items.filter(
        (i) =>
          controlsEquivalent(data, i.id, item.id) && i.status === "observed",
      ) || [];
  const old = candidates.length === 1 ? candidates[0] : null;
  if (!reason && item.status !== "observed")
    reason =
      "El control actual debe estar marcado como Observado para vincular una incidencia.";
  if (!reason && (!old || !controlsEquivalent(data, old.id, item.id)))
    reason =
      candidates.length > 1
        ? "Hay varios controles equivalentes en esa visita. Seleccioná el antecedente concreto."
        : "No corresponde al mismo control ni a una equivalencia confirmada.";
  if (!reason && old.status !== "observed")
    reason = "El antecedente no está registrado como Observado.";
  return { valid: !reason, reason, audit: previous, item: old };
}
export function validAntecedents(data, current, item) {
  return history(data, current.branchId, item.id, current.id).filter(
    (h) =>
      antecedentValidation(data, current, item, h.audit.id, h.item.id).valid,
  );
}
export function linkWarnings(data, audit) {
  return audit.items
    .filter((i) => i.status === "observed" && i.relation !== "new")
    .map((i) => ({
      control: i,
      ...antecedentValidation(
        data,
        audit,
        i,
        i.previousId,
        i.previousControlId,
      ),
    }))
    .filter((w) => !w.valid);
}
export function linkedAntecedentLabel(data, audit, item, { sectorId } = {}) {
  const result = antecedentValidation(
    data,
    audit,
    item,
    item.previousId,
    item.previousControlId,
  );
  if (!result.audit) return item.previousId ? "Antecedente no disponible" : "";
  const description =
    sectorId && result.item?.sectorId !== sectorId
      ? "Descripción de otro sector omitida"
      : brief(result.item?.observation) || "Sin descripción disponible";
  return `${formatDate(result.audit.date)} · ${result.audit.startTime || "Sin horario"} · ${description}${result.valid ? "" : " · Vínculo histórico a revisar"}`;
}
export function validateAudit(a, data, { validateLinks = true } = {}) {
  const errors = [];
  if (!a.items.length) errors.push("Agregá al menos un punto de control.");
  for (const i of a.items) {
    if (i.status === "observed" && !i.observation.trim())
      errors.push(`${i.name}: describí la irregularidad.`);
    if (
      i.relation !== "new" &&
      i.status === "observed" &&
      validateLinks &&
      !antecedentValidation(data, a, i, i.previousId, i.previousControlId).valid
    )
      errors.push(
        `${i.name}: ${antecedentValidation(data, a, i, i.previousId, i.previousControlId).reason}`,
      );
  }
  return errors;
}
export function filtered(data, f = {}) {
  data=historyView(data,{includeArchived:!!f.includeArchived});
  return data.audits
    .filter(
      (a) =>
        (!f.branch || a.branchId === f.branch) &&
        (!f.from || a.date >= f.from) &&
        (!f.to || a.date <= f.to) &&
        (!f.status || a.status === f.status) &&
        (!f.auditor ||
          a.auditor
            .toLocaleLowerCase()
            .includes(f.auditor.toLocaleLowerCase())),
    )
    .map((a) => ({
      ...a,
      items: a.items.filter(
        (i) =>
          (!f.sector || i.sectorId === f.sector) &&
          (!f.control || controlsEquivalent(data, i.id, f.control)) &&
          (!f.controlStatus || i.status === f.controlStatus) &&
          (!f.followup || i.followup === f.followup) &&
          (!f.resolution ||
            (i.status === "observed" && i.resolution === f.resolution)) &&
          (!f.search ||
            `${i.observation} ${i.claim}`
              .toLocaleLowerCase()
              .includes(f.search.toLocaleLowerCase())) &&
          (!f.pending ||
            (i.status === "observed" && i.resolution !== "solved")) &&
          (!f.recurrence ||
            (i.status === "observed" && i.relation === "recurrence")),
      ),
    }))
    .filter(
      (a) =>
        a.items.length ||
        !(
          f.sector ||
          f.control ||
          f.search ||
          f.pending ||
          f.recurrence ||
          f.controlStatus ||
          f.followup ||
          f.resolution
        ),
    )
    .sort(auditOrder);
}
export function metrics(data) {
  const a = data.audits.filter((a) => a.status === "completed"),
    items = a.flatMap((a) => a.items).filter((i) => i.status === "observed");
  return {
    completed: a.length,
    branches: new Set(a.map((a) => a.branchId)).size,
    observed: items.length,
    pending: items.filter((i) => i.resolution !== "solved").length,
    recurrence: items.filter((i) => i.relation === "recurrence").length,
  };
}
export function validateBackup(b) {
  if (
    !b ||
    b.format !== "capo-backup" ||
    b.version !== 1 ||
    !b.data ||
    b.data.schema !== 1
  )
    throw Error("El archivo no es un respaldo CAPO compatible.");
  const d = b.data,
    str = (x) => typeof x === "string",
    ids = new Set();
  const validId = (x) =>
    str(x) &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x);
  for (const key of ["branches", "sectors", "controls", "audits"]) {
    if (!Array.isArray(d[key])) throw Error(`Falta la colección ${key}.`);
    ids.clear();
    for (const x of d[key]) {
      if (!x || !validId(x.id) || ids.has(x.id))
        throw Error(`Identificador inválido o duplicado en ${key}.`);
      ids.add(x.id);
    }
  }
  validateControlLinks(d);
  if (
    d.videoLimits &&
    (!Number.isFinite(d.videoLimits.seconds) ||
      d.videoLimits.seconds < 1 ||
      d.videoLimits.seconds > 300 ||
      !Number.isFinite(d.videoLimits.megabytes) ||
      d.videoLimits.megabytes < 1 ||
      d.videoLimits.megabytes > 100)
  )
    throw Error("Límites de video inválidos.");
  if (!Number.isInteger(d.checklistVersion) || d.checklistVersion < 1)
    throw Error("Versión de checklist inválida.");
  if (
    d.appliedCatalogs !== undefined &&
    (!Array.isArray(d.appliedCatalogs) || !d.appliedCatalogs.every(str))
  )
    throw Error("Registro de catálogos inválido.");
  if (
    d.checklistRevisions !== undefined &&
    (!Array.isArray(d.checklistRevisions) ||
      !d.checklistRevisions.every(
        (r) =>
          r &&
          Number.isInteger(r.version) &&
          Array.isArray(r.controls) &&
          Array.isArray(r.sectors),
      ))
  )
    throw Error("Versiones de checklist inválidas.");
  for (const x of [...d.branches, ...d.sectors, ...d.controls])
    if (!str(x.name) || !x.name.trim() || typeof x.active !== "boolean")
      throw Error("Configuración inválida.");
  for (const c of d.controls)
    if (
      !d.sectors.some((s) => s.id === c.sectorId) ||
      !Array.isArray(c.branchIds) ||
      !c.branchIds.every((id) => d.branches.some((b) => b.id === id)) ||
      !Number.isFinite(c.order)
    )
      throw Error("Control sin sector, orden o sucursales válidas.");
  for (const s of d.sectors)
    if (!Number.isFinite(s.order)) throw Error("Orden de sector inválido.");
  for (const a of d.audits) {
    if (
      !["draft", "completed"].includes(a.status) ||
      !str(a.date) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(a.date) ||
      !str(a.auditor) ||
      (a.auditorUserId!==undefined && !validId(a.auditorUserId)) ||
      !/^\d{2}:\d{2}$/.test(a.startTime) ||
      !str(a.updatedAt) ||
      !Number.isInteger(a.revision) ||
      !Number.isInteger(a.checklistVersion) ||
      !a.branch ||
      !str(a.branch.name) ||
      a.branch.id !== a.branchId ||
      !d.branches.some((b) => b.id === a.branchId) ||
      !Array.isArray(a.items) ||
      !str(a.general ?? "") ||
      !str(a.responsible ?? "") ||
      !str(a.managerFeedback ?? "") ||
      (a.reference !== undefined && a.reference !== auditReference(a))
    )
      throw Error("Auditoría inválida.");
    if (
      a.managerSignature &&
      (!str(a.managerSignature.name) ||
        !a.managerSignature.name.trim() ||
        !str(a.managerSignature.signedAt) ||
        !Number.isFinite(Date.parse(a.managerSignature.signedAt)) ||
        !str(a.managerSignature.data) ||
        a.managerSignature.data.length > 2 * 1024 * 1024 ||
        !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(
          a.managerSignature.data,
        ))
    )
      throw Error("Firma del encargado inválida.");
    if(a.sectorSignatures!==undefined){
      if(!Array.isArray(a.sectorSignatures)||a.sectorSignatures.length>500)throw Error('Firmas de sectores inválidas.');
      const signed=new Set();
      for(const sig of a.sectorSignatures){
        if(!sig || !validId(sig.sectorId) || signed.has(sig.sectorId) || !a.items.some(i=>i.sectorId===sig.sectorId) || !str(sig.sectorName) || !str(sig.contentKey) || !str(sig.name) || !sig.name.trim() || sig.name.length>160 || !str(sig.signedAt) || !Number.isFinite(Date.parse(sig.signedAt)) || !str(sig.data) || sig.data.length>2*1024*1024 || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(sig.data))throw Error('Firma de sector inválida.');
        signed.add(sig.sectorId);
      }
    }
    const seen = new Set(),
      photos = new Set();
    for (const i of a.items) {
      if (
        !validId(i.id) ||
        seen.has(i.id) ||
        !str(i.name) ||
        !str(i.sectorName) ||
        !validId(i.sectorId) ||
        !Object.keys(STATES).includes(i.status) ||
        !str(i.observation) ||
        !Array.isArray(i.photos) ||
        !Object.keys(RELATIONS).includes(i.relation) ||
        (i.followup !== undefined &&
          i.followup !== "" &&
          !Object.hasOwn(FOLLOWUPS, i.followup)) ||
        !["pending", "solved"].includes(i.resolution) ||
        !str(i.claim) ||
        (i.previousId && !validId(i.previousId)) ||
        (i.previousControlId && !validId(i.previousControlId))
      )
        throw Error("Punto de auditoría inválido.");
      seen.add(i.id);
      if (i.videos !== undefined && !Array.isArray(i.videos))
        throw Error("Evidencias de video inválidas.");
      for (const v of i.videos || []) {
        const mime = v?.data?.match(
          /^data:(video\/(?:mp4|webm|quicktime|3gpp|ogg));base64,([A-Za-z0-9+/]+={0,2})$/,
        );
        const bytes = mime
          ? (mime[2].length * 3) / 4 -
            (mime[2].endsWith("==") ? 2 : mime[2].endsWith("=") ? 1 : 0)
          : -1;
        if (
          !validId(v?.id) ||
          photos.has(v.id) ||
          !str(v.name) ||
          !v.name.trim() ||
          !str(v.description) ||
          !VIDEO_TYPES.includes(v.type) ||
          !mime ||
          mime[1] !== v.type ||
          !Number.isInteger(v.size) ||
          v.size !== bytes ||
          !Number.isFinite(v.duration) ||
          v.duration <= 0 ||
          !Number.isFinite(Date.parse(v.createdAt)) ||
          (v.checksum !== undefined && !/^[a-f0-9]{64}$/.test(v.checksum))
        )
          throw Error("Evidencia de video inválida.");
        photos.add(v.id);
      }
      for (const p of i.photos) {
        if (
          !validId(p.id) ||
          photos.has(p.id) ||
          !str(p.description) ||
          !str(p.data) ||
          !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p.data)
        )
          throw Error("Evidencia inválida.");
        photos.add(p.id);
      }
    }
  }
  for (const a of d.audits.filter((a) => a.status === "completed"))
    if (validateAudit(a, d, { validateLinks: false }).length)
      throw Error(
        "La auditoría finalizada contiene observaciones o vínculos inválidos.",
      );
  return structuredClone(d);
}
