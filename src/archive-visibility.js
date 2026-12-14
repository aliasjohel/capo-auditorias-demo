const active = (x) => x?.active !== false && !x?.deletedAt;
export function historyView(data, { includeArchived = false } = {}) {
  const testBranches = new Set(
      (data.branches || []).filter((x) => x.testData).map((x) => x.id),
    ),
    testSectors = new Set(
      (data.sectors || []).filter((x) => x.testData).map((x) => x.id),
    ),
    testControls = new Set(
      (data.controls || []).filter((x) => x.testData).map((x) => x.id),
    );
  const branches = (data.branches || []).filter(
    (x) => !x.testData && (includeArchived || active(x)),
  );
  const audits = (data.audits || [])
    .filter(
      (a) =>
        !a.testData &&
        !testBranches.has(a.branchId) &&
        (includeArchived ||
          active(
            (data.branches || []).find((b) => b.id === a.branchId) || a.branch,
          )),
    )
    .map((a) => ({
      ...a,
      items: (a.items || []).filter(
        (i) =>
          !i.testData &&
          !testControls.has(i.id) &&
          !testSectors.has(i.sectorId),
      ),
      ...(a.sectorSignatures
        ? {
            sectorSignatures: a.sectorSignatures.filter(
              (s) => !testSectors.has(s.sectorId),
            ),
          }
        : {}),
    }));
  return {
    ...data,
    branches,
    sectors: (data.sectors || []).filter(
      (x) => !x.testData && (includeArchived || active(x)),
    ),
    controls: (data.controls || []).filter(
      (x) =>
        !x.testData &&
        !testSectors.has(x.sectorId) &&
        (includeArchived ||
          (active(x) &&
            active((data.sectors || []).find((s) => s.id === x.sectorId)))),
    ),
    audits,
  };
}
export function historyOptions(
  data,
  collection,
  { includeArchived = false, sector = "" } = {},
) {
  const view = historyView(data, { includeArchived }),
    all = new Map((data[collection] || []).map((x) => [x.id, x])),
    map = new Map(
      view[collection]
        .filter(
          (x) => collection !== "controls" || !sector || x.sectorId === sector,
        )
        .map((x) => [x.id, x.name + (!active(x) ? " (archivada/o)" : "")]),
    );
  if (collection !== "branches")
    for (const a of view.audits)
      for (const i of a.items) {
        const id = collection === "sectors" ? i.sectorId : i.id;
        if (all.has(id) && !map.has(id)) continue;
        if (collection === "controls" && sector && i.sectorId !== sector)
          continue;
        map.set(
          id,
          map.get(id) || (collection === "sectors" ? i.sectorName : i.name),
        );
      }
  return [...map].map(([id, name]) => ({ id, name }));
}
export function assertReportVisible(audits, hidden) {
  const keys = new Set(hidden.map((r) => r.kind + ":" + r.id));
  if (
    audits.some(
      (a) =>
        keys.has("audit:" + a.id) ||
        keys.has("branch:" + a.branchId) ||
        a.items.some(
          (i) =>
            keys.has("control:" + i.id) || keys.has("sector:" + i.sectorId),
        ) ||
        a.sectorSignatures?.some((s) => keys.has("sector:" + s.sectorId)),
    )
  )
    throw Error(
      "Los archivos de prueba cambiaron. Cerrá esta vista y volvé a generar el informe actualizado.",
    );
}
