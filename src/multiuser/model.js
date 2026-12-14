import { validateControlLinks } from "../equivalence.js";
// Shared wire format. Local evidence stays in IndexedDB; the server receives refs.
import {
  PROJECT_REF,
  PROJECT_URL,
} from "../../supabase/functions/_shared/capo-project.js";
export { PROJECT_REF, PROJECT_URL };
export const CONFIG_ID = "00000000-0000-4000-8000-000000000001";
export const COLLECTIONS = {
  branch: "branches",
  sector: "sectors",
  control: "controls",
  audit: "audits",
};
export const keyOf = (r) => `${r.kind}:${r.id}`;
// PostgreSQL JSONB can reorder object keys. Order is meaningful for arrays,
// but must not turn an unchanged record into a concurrent edit after a pull.
const orderedJSON = (_key, value) =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.keys(value).sort().map(key=>[key,value[key]]))
    : value;
export const equal = (a, b) => JSON.stringify(a,orderedJSON) === JSON.stringify(b,orderedJSON);
export function cleanData() {
  return {
    schema: 1,
    branches: [],
    sectors: [],
    controls: [],
    audits: [],
    checklistVersion: 1,
  };
}
export function recordsOf(data) {
  const result = [];
  for (const [kind, collection] of Object.entries(COLLECTIONS))
    for (const payload of data[collection] || [])
      result.push({
        kind,
        id: payload.id,
        branch_id: kind === "audit" ? payload.branchId : null,
        payload: structuredClone(Object.fromEntries(Object.entries(payload).filter(([key])=>key!=='testData'))),
        ...(payload.testData?{test_data:true}:{}),
      });
  const { branches, sectors, controls, audits, token, savedAt, ...config } =
    data;
  result.push({
    kind: "config",
    id: CONFIG_ID,
    branch_id: null,
    payload: config,
  });
  return result;
}
export function dataOf(records) {
  let data = cleanData();
  for (const r of records) {
    if (r.deleted) continue;
    if (r.kind === "config") data = { ...data, ...structuredClone(r.payload) };
    else {
      const payload=structuredClone(r.payload);
      delete payload.testData;
      data[COLLECTIONS[r.kind]].push({...payload,...(r.test_data?{testData:true}:{})});
    }
  }
  return data;
}
export function changesOf(before, after, base = {}) {
  const a = new Map(recordsOf(before).map((r) => [keyOf(r), r]));
  const b = new Map(recordsOf(after).map((r) => [keyOf(r), r]));
  return [...new Set([...a.keys(), ...b.keys()])].flatMap((key) => {
    const old = a.get(key),
      next = b.get(key);
    if (equal(old, next)) return [];
    const r = next || { ...old, deleted: true };
    return [
      {
        ...r,
        operation_id: crypto.randomUUID(),
        expected_revision: base[key]?.revision || 0,
        queuedAt: new Date().toISOString(),
      },
    ];
  });
}
export function canWrite(profile, r) {
  if (!profile?.active) return false;
  if (profile.role === "admin") return true;
  if(r.deleted)return false;
  return (
    profile.role === "auditor" &&
    r.kind === "audit" &&
    profile.branches?.some((b) => b.branch_id === r.branch_id && b.can_audit)
  );
}
export function validatePublicConfig(config) {
  if (config?.projectRef !== PROJECT_REF || config.url !== PROJECT_URL)
    throw Error("El proyecto no corresponde a CAPO.");
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(config.publishableKey || ""))
    throw Error("Se requiere la clave pública publicable de CAPO.");
  return Object.freeze({ ...config });
}
export function migrationPreview(source, target) {
  // Nothing is selected implicitly, including demo records and catalogues.
  const existing = new Map(recordsOf(target).map((r) => [keyOf(r), r]));
  return recordsOf(source).map((r) => ({
    ...r,
    selected: false,
    duplicate: r.kind === "config" ? false : equal(existing.get(keyOf(r)), r),
    conflict:
      r.kind !== "config" &&
      existing.has(keyOf(r)) &&
      !equal(existing.get(keyOf(r)), r),
    previous: existing.get(keyOf(r))?.payload,
  }));
}
export function applyMigration(target, preview, selected, confirmed) {
  if (!confirmed || !selected.length)
    throw Error("Seleccioná y confirmá los registros que querés importar.");
  const rows = recordsOf(target),
    keys = new Set(rows.map(keyOf));
  for (const key of selected) {
    const r = preview.find((r) => keyOf(r) === key);
    if (!r) throw Error("Selección de migración inválida.");
    if (r.kind === "config") {
      const config = rows.find((r) => r.kind === "config");
      const merged = { ...config.payload, ...structuredClone(r.payload) };
      merged.controlLinks = [...(config.payload.controlLinks || [])];
      for (const link of r.payload.controlLinks || []) {
        const old = merged.controlLinks.find(
          (x) => x.secondaryId === link.secondaryId,
        );
        if (old && old.primaryId !== link.primaryId)
          throw Error(
            "La equivalencia difiere de la actual. Revisala antes de importar.",
          );
        if (!old) merged.controlLinks.push(link);
      }
      // Imported application markers must never activate or seed the demo catalogue.
      delete merged.appliedCatalogs;
      delete merged.token;
      delete merged.savedAt;
      config.payload = merged;
      continue;
    }
    if (!keys.has(key)) {
      rows.push(r);
      keys.add(key);
    } else if (r.conflict) {
      rows.find((x) => keyOf(x) === key).payload = structuredClone(r.payload);
    }
  }
  const data = dataOf(rows);
  for (const a of data.audits)
    if (!data.branches.some((b) => b.id === a.branchId))
      throw Error("Incluí la sucursal correspondiente a cada auditoría.");
  for (const c of data.controls)
    if (!data.sectors.some((s) => s.id === c.sectorId))
      throw Error("Incluí el sector correspondiente a cada control.");
  validateControlLinks(data);
  return data;
}
