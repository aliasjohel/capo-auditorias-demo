const normalize = (value) =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const sectorKey = (name) =>
  ({ caja: "cajas", "salon y vidrieras": "salon" })[normalize(name)] ||
  normalize(name);
export function rootControlId(data, id) {
  const seen = new Set();
  while (true) {
    if (seen.has(id))
      throw Error(
        "La vinculación de controles contiene una referencia circular.",
      );
    seen.add(id);
    const edges = (data.controlLinks ?? []).filter((l) => l.secondaryId === id);
    if (edges.length > 1)
      throw Error("Un control no puede tener dos principales.");
    if (!edges.length) return id;
    id = edges[0].primaryId;
  }
}
export function equivalentControlIds(data, id) {
  const root = rootControlId(data, id);
  return new Set([
    id,
    ...data.controls
      .filter((c) => rootControlId(data, c.id) === root)
      .map((c) => c.id),
  ]);
}
export function controlsEquivalent(data, a, b) {
  return a === b || rootControlId(data, a) === rootControlId(data, b);
}
export function validateControlLinks(data) {
  if (data.controlLinks === undefined) return;
  if (!Array.isArray(data.controlLinks))
    throw Error("Las equivalencias deben ser una lista.");
  const ids = new Set(data.controls.map((c) => c.id)),
    seen = new Set();
  const edgeIds = new Set();
  for (const l of data.controlLinks) {
    if (
      !l ||
      l.confirmed !== true ||
      !ids.has(l.secondaryId) ||
      !ids.has(l.primaryId) ||
      l.secondaryId === l.primaryId ||
      seen.has(l.secondaryId) ||
      typeof l.id !== "string" ||
      !l.id ||
      edgeIds.has(l.id) ||
      !Number.isFinite(Date.parse(l.createdAt))
    )
      throw Error("Equivalencia inválida o duplicada.");
    seen.add(l.secondaryId);
    edgeIds.add(l.id);
    rootControlId(data, l.secondaryId);
  }
}
export function linkControls(
  data,
  secondaryId,
  primaryId,
  { confirmed = false, deactivateSecondary = true } = {},
) {
  if (!confirmed)
    throw Error("Confirmá manualmente la equivalencia entre los controles.");
  validateControlLinks(data);
  const secondary = data.controls.find((c) => c.id === secondaryId),
    primary = data.controls.find((c) => c.id === primaryId);
  if (!secondary || !primary || secondaryId === primaryId)
    throw Error("Elegí dos controles diferentes y existentes.");
  if (rootControlId(data, primaryId) === secondaryId)
    throw Error("La operación produciría una referencia circular.");
  if (rootControlId(data, secondaryId) !== secondaryId)
    throw Error(
      "El control redundante ya está vinculado. Elegí el principal de ese grupo.",
    );
  if (rootControlId(data, primaryId) !== primaryId)
    throw Error(
      "El principal elegido depende de otro control. Elegí el principal de ese grupo.",
    );
  if (
    !primary.active ||
    !data.sectors.find((s) => s.id === primary.sectorId)?.active
  )
    throw Error("Activá el control principal y su sector antes de vincular.");
  const members = [
    ...equivalentControlIds(data, secondaryId),
    ...equivalentControlIds(data, primaryId),
  ].map((id) => data.controls.find((c) => c.id === id));
  const next = structuredClone(data);
  next.controlLinks ??= [];
  next.controlLinks.push({
    id: crypto.randomUUID(),
    secondaryId,
    primaryId,
    confirmed: true,
    createdAt: new Date().toISOString(),
  });
  const main = next.controls.find((c) => c.id === primaryId);
  main.branchIds = members.some((c) => !c.branchIds?.length)
    ? []
    : [...new Set(members.flatMap((c) => c.branchIds))];
  if (deactivateSecondary)
    next.controls.find((c) => c.id === secondaryId).active = false;
  next.checklistRevisions ??= [];
  if (!next.checklistRevisions.some((r) => r.version === data.checklistVersion))
    next.checklistRevisions.push({
      version: data.checklistVersion,
      savedAt: new Date().toISOString(),
      reason: "Equivalencia confirmada manualmente",
      sectors: structuredClone(data.sectors),
      controls: structuredClone(data.controls),
      controlLinks: structuredClone(data.controlLinks ?? []),
    });
  next.checklistVersion++;
  validateControlLinks(next);
  return next;
}
export function controlCandidates(data, sector, name, excludeId) {
  const words = normalize(name)
      .split(" ")
      .filter((w) => w.length >= 4),
    set = new Set(words);
  if (!words.length) return [];
  return data.controls
    .filter(
      (c) =>
        c.id !== excludeId &&
        sectorKey(data.sectors.find((s) => s.id === c.sectorId)?.name) ===
          sectorKey(sector),
    )
    .map((c) => {
      const tokens = normalize(c.name)
          .split(" ")
          .filter((w) => w.length >= 4),
        shared = tokens.filter((w) => set.has(w)).length;
      return {
        id: c.id,
        name: c.name,
        sectorName: data.sectors.find((s) => s.id === c.sectorId)?.name,
        score: shared / Math.max(1, Math.min(words.length, tokens.length)),
      };
    })
    .filter((c) => c.score >= 0.6)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
}
