// Signatures belong to a sector inside one visit. Legacy managerSignature is
// deliberately independent and continues to represent the complete visit.
export function sectorContent(a, sectorId) {
  return JSON.stringify([
    a.branchId,
    a.date,
    a.startTime,
    a.auditor,
    a.responsible,
    a.items
      .filter((i) => i.sectorId === sectorId)
      .map((i) => [
        i.id,
        i.name,
        i.description || "",
        i.sectorName,
        i.status,
        i.observation,
        i.relation,
        i.previousId || "",
        i.previousControlId || "",
        i.followup || "",
        i.resolution,
        i.claim,
        i.photos.map((p) => [p.id, p.name || "", p.description || ""]),
        (i.videos || []).map((v) => [
          v.id,
          v.checksum || "",
          v.description || "",
        ]),
      ]),
  ]);
}
export function setSectorSignature(a, sectorId, signature) {
  const sector = a.items.find((i) => i.sectorId === sectorId);
  if (!sector) throw Error("El sector no pertenece a esta auditoría.");
  a.sectorSignatures = [
    ...(a.sectorSignatures || []).filter((s) => s.sectorId !== sectorId),
    {
      ...signature,
      sectorId,
      sectorName: sector.sectorName,
      contentKey: sectorContent(a, sectorId),
    },
  ];
}
export function invalidateChangedSectorSignatures(a) {
  if (!a.sectorSignatures) return false;
  const remaining = a.sectorSignatures.filter(
    (s) => s.contentKey === sectorContent(a, s.sectorId),
  );
  const changed = remaining.length !== a.sectorSignatures.length;
  if (changed) a.sectorSignatures = remaining;
  return changed;
}
