import { validateBackup } from "../domain.js";
import { verifyVideoIntegrity } from "../video.js";
import { sha256 } from "./media.js";
import { COLLECTIONS, keyOf } from "./model.js";
const uuid = (v) =>
  typeof v === "string" &&
  /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(v);
const digest = (value) =>
  sha256(new TextEncoder().encode(JSON.stringify(value)));
export async function createRecovery(project, user, workspace) {
  const value = {
    format: "capo-account-recovery",
    version: 1,
    projectRef: project,
    userId: user,
    createdAt: new Date().toISOString(),
    workspace: {
      data: workspace.data,
      base: workspace.base,
      pending: workspace.pending,
      conflicts: workspace.conflicts,
      resolutions: workspace.resolutions || [],
    },
  };
  return { ...structuredClone(value), checksum: await digest(value) };
}
export async function validateRecovery(archive, project, user) {
  if (
    archive?.format !== "capo-account-recovery" ||
    archive.version !== 1 ||
    archive.projectRef !== project ||
    archive.userId !== user
  )
    throw Error(
      "La copia de recuperación debe pertenecer al mismo proyecto y a tu cuenta.",
    );
  const { checksum, ...value } = archive;
  if (checksum !== (await digest(value)))
    throw Error("La copia de recuperación está incompleta o fue alterada.");
  const w = value.workspace;
  if (
    !w ||
    !w.base ||
    Array.isArray(w.base) ||
    !Array.isArray(w.pending) ||
    !Array.isArray(w.conflicts) ||
    !Array.isArray(w.resolutions)
  )
    throw Error("Formato de recuperación inválido.");
  validateBackup({ format: "capo-backup", version: 1, data: w.data });
  await verifyVideoIntegrity(w.data);
  const ids = new Set();
  for (const r of w.pending) {
    if (
      !r ||
      !uuid(r.operation_id) ||
      !uuid(r.id) ||
      ids.has(r.operation_id) ||
      (!Object.hasOwn(COLLECTIONS, r.kind) && r.kind !== "config") ||
      !Number.isSafeInteger(r.expected_revision) ||
      r.expected_revision < 0 ||
      !r.payload ||
      typeof r.payload !== "object" ||
      Array.isArray(r.payload) ||
      (r.after && !uuid(r.after))
    )
      throw Error("La cola de recuperación contiene una operación inválida.");
    if (
      r.kind === "audit" &&
      (!uuid(r.branch_id) || r.payload.branchId !== r.branch_id)
    )
      throw Error("Sucursal de recuperación inválida.");
    ids.add(r.operation_id);
  }
  const operations = new Map(w.pending.map((p) => [p.operation_id, p]));
  for (const r of w.pending) {
    const chain = new Set([r.operation_id]);
    let p = r;
    while (p.after) {
      const parent = operations.get(p.after);
      if (
        !parent ||
        keyOf(parent) !== keyOf(r) ||
        chain.has(parent.operation_id)
      )
        throw Error("Dependencias de recuperación inválidas.");
      chain.add(parent.operation_id);
      p = parent;
    }
  }
  for (const c of w.conflicts)
    if (!c?.operation || !ids.has(c.operation.operation_id))
      throw Error("Conflicto de recuperación inválido.");
  return structuredClone(w);
}
export function canRestoreRead(profile, r) {
  if (!profile?.active || !r) return false;
  if (profile.role === "admin") return true;
  if (r.kind === "audit")
    return profile.branches?.some((b) => b.branch_id === r.branch_id) || false;
  if (r.kind === "branch")
    return profile.branches?.some((b) => b.branch_id === r.id) || false;
  if (r.kind === "control" && r.payload?.branchIds?.length)
    return (
      profile.branches?.some((b) =>
        r.payload.branchIds.includes(b.branch_id),
      ) || false
    );
  return ["sector", "control", "config"].includes(r.kind);
}
