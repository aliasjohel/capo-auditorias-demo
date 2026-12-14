import official from "./data/demo-checklist.json" with { type: "json" };
import { uid, now } from "./domain.js";
import { controlCandidates, linkControls } from "./equivalence.js";

export const OFFICIAL_CATALOG = official;
export const normalize = (value) =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("es-AR")
    .replace(/\s+/g, " ")
    .trim();
// Equivalencias de los cinco sectores iniciales de CAPO. No se aplica similitud difusa.
export function sectorKey(name) {
  const key = normalize(name);
  return { caja: "cajas", "salon y vidrieras": "salon" }[key] || key;
}
export const controlKey = (sector, name) =>
  `${sectorKey(sector)}\u0000${normalize(name)}`;
export function rememberChecklist(data, reason) {
  data.checklistRevisions ??= [];
  if (!data.checklistRevisions.some((r) => r.version === data.checklistVersion))
    data.checklistRevisions.push({
      version: data.checklistVersion,
      savedAt: now(),
      reason,
      sectors: structuredClone(data.sectors),
      controls: structuredClone(data.controls),
      controlLinks: structuredClone(data.controlLinks ?? []),
    });
}

export function previewChecklist(data, rows) {
  const seen = new Set();
  return rows.map((row, index) => {
    if (
      typeof row.sector !== "string" ||
      !row.sector.trim() ||
      typeof row.name !== "string" ||
      !row.name.trim() ||
      typeof (row.description ?? "") !== "string"
    )
      throw Error(
        `Fila ${row.sourceRow ?? index + 1}: sector, control o descripción inválidos.`,
      );
    const key = controlKey(row.sector, row.name);
    const matches = data.controls.filter(
      (c) =>
        controlKey(
          data.sectors.find((s) => s.id === c.sectorId)?.name,
          c.name,
        ) === key,
    );
    const status = seen.has(key)
      ? "file-duplicate"
      : matches.length > 1
        ? "ambiguous"
        : matches.length
          ? "existing"
          : "new";
    seen.add(key);
    return {
      ...row,
      index,
      status,
      matchId: matches.length === 1 ? matches[0].id : null,
      candidates: controlCandidates(
        data,
        row.sector,
        row.name,
        matches.length === 1 ? matches[0].id : undefined,
      ),
    };
  });
}

export function applyChecklistImport(
  data,
  rows,
  {
    selected,
    strategy = "skip",
    sourceFile = "",
    officialMode = false,
    equivalences = [],
  } = {},
) {
  let next = structuredClone(data);
  const preview = previewChecklist(data, rows),
    chosen = new Set(selected ?? preview.map((r) => r.index));
  const originalControls = [...next.controls].sort((a, b) => a.order - b.order);
  const incoming = [],
    sectorIds = [],
    summary = { added: 0, updated: 0, skipped: 0 };
  const rowControlIds = new Map();
  for (const row of preview) {
    if(chosen.has(row.index)&&strategy==='update'&&data.controls.find(c=>c.id===row.matchId)?.deletedAt)throw Error('El control está eliminado. Se conserva su referencia histórica; no se puede actualizar por importación.');
    if(chosen.has(row.index)&&data.sectors.some(s=>s.deletedAt&&sectorKey(s.name)===sectorKey(row.sector)))throw Error('El sector está eliminado. Revisá el catálogo antes de importar controles a ese sector.');
    if (chosen.has(row.index) && row.status === "existing")
      rowControlIds.set(row.index, row.matchId);
    if (
      !chosen.has(row.index) ||
      ["file-duplicate", "ambiguous"].includes(row.status) ||
      (row.status === "existing" && strategy === "skip")
    ) {
      summary.skipped++;
      continue;
    }
    let sector = next.sectors.find(
      (s) => sectorKey(s.name) === sectorKey(row.sector),
    );
    if (!sector) {
      sector = {
        id: uid(),
        name: row.sector,
        active: true,
        order: next.sectors.length,
      };
      next.sectors.push(sector);
    }
    if (officialMode) sector.name = row.sector;
    if (!sectorIds.includes(sector.id)) sectorIds.push(sector.id);
    const provenance = {
      sourceFile,
      sourceSheet: row.sourceSheet || "Checklist",
      sourceRow: row.sourceRow,
      importedAt: now(),
      ...(officialMode ? { catalogId: official.id } : {}),
    };
    let control = next.controls.find((c) => c.id === row.matchId);
    if (control) {
      control.name = row.name;
      control.sectorId = sector.id;
      if (row.descriptionProvided) control.description = row.description ?? "";
      control.source = provenance;
      summary.updated++;
    } else {
      control = {
        id: uid(),
        sectorId: sector.id,
        name: row.name,
        description: row.description ?? "",
        active: true,
        branchIds: [],
        order: 0,
        source: provenance,
      };
      next.controls.push(control);
      summary.added++;
    }
    incoming.push(control);
    rowControlIds.set(row.index, control.id);
  }
  if (incoming.length) {
    next.checklistRevisions = structuredClone(data.checklistRevisions ?? []);
    rememberChecklist(
      {
        ...next,
        sectors: structuredClone(data.sectors),
        controls: structuredClone(data.controls),
      },
      `Importación: ${sourceFile}`,
    );
    const importedIds = new Set(incoming.map((c) => c.id));
    const remainder = originalControls.filter((c) => !importedIds.has(c.id));
    // El archivo ordena el bloque importado. No se eliminan controles manuales.
    const ordered = officialMode
      ? [...incoming, ...remainder]
      : [...remainder, ...incoming];
    ordered.filter(c=>!c.deletedAt).forEach((c, i) => (c.order = i));
    if (officialMode) {
      const ids = new Set(sectorIds);
      [
        ...sectorIds.map((id) => next.sectors.find((s) => s.id === id)),
        ...next.sectors
          .filter((s) => !ids.has(s.id))
          .sort((a, b) => a.order - b.order),
      ].filter(s=>!s.deletedAt).forEach((s, i) => (s.order = i));
    }
    next.checklistVersion++;
  }
  for (const equivalent of equivalences) {
    const importedId = rowControlIds.get(equivalent.rowIndex);
    if (!equivalent.confirmed || !importedId)
      throw Error("Seleccioná la fila y confirmá manualmente su equivalencia.");
    const secondary =
        equivalent.principal === "existing"
          ? importedId
          : equivalent.candidateId,
      primary =
        equivalent.principal === "existing"
          ? equivalent.candidateId
          : importedId;
    next = linkControls(next, secondary, primary, {
      confirmed: true,
      deactivateSecondary: equivalent.deactivateSecondary !== false,
    });
  }
  summary.linked = equivalences.length;
  return {
    data: next,
    summary,
    changed: incoming.length > 0 || equivalences.length > 0,
  };
}

export function migrateOfficialChecklist(data) {
  if (data.appliedCatalogs?.includes(official.id))
    return { data, changed: false };
  const result = applyChecklistImport(data, official.controls, {
    strategy: "update",
    sourceFile: official.sourceFile,
    officialMode: true,
  });
  result.data.appliedCatalogs = [
    ...new Set([...(data.appliedCatalogs ?? []), official.id]),
  ];
  result.changed = true;
  return result;
}

function text(cell) {
  if (cell.type === 6)
    throw Error(
      `No se admiten fórmulas en el checklist (${cell.address}). Usá texto confirmado.`,
    );
  return cell.value === null ? "" : cell.text;
}
export function parseChecklistWorkbook(wb) {
  // Jamás se elige la primera hoja por posición ni se leen datos del cronograma.
  const sheet =
    wb.worksheets.find((s) => normalize(s.name) === "ckeck list") ||
    wb.worksheets.find((s) =>
      ["checklist", "check list"].includes(normalize(s.name)),
    );
  if (!sheet)
    throw Error(
      'No se encontró una hoja "ckeck list" o "Checklist". Las otras hojas se ignoran.',
    );
  if (sheet.rowCount > 2000 || sheet.columnCount > 50)
    throw Error("El checklist supera el límite de 2.000 filas o 50 columnas.");
  const rows = [],
    warnings = [];
  let sector = "",
    stopped = false;
  const header = Array.from(
    { length: Math.min(50, sheet.columnCount) },
    (_, i) => normalize(text(sheet.getRow(1).getCell(i + 1))),
  );
  const sectorCol = header.indexOf("sector") + 1,
    controlCol = header.indexOf("control") + 1,
    descriptionCol = header.indexOf("descripcion") + 1;
  if (sectorCol && controlCol) {
    for (let n = 2; n <= sheet.rowCount; n++) {
      const row = sheet.getRow(n),
        name = text(row.getCell(controlCol)),
        sectorName = text(row.getCell(sectorCol));
      if (!name.trim() && !sectorName.trim()) continue;
      if (!name.trim() || !sectorName.trim())
        throw Error(`Fila ${n}: completá Sector y Control.`);
      rows.push({
        sector: sectorName,
        name,
        description: descriptionCol ? text(row.getCell(descriptionCol)) : "",
        descriptionProvided: !!descriptionCol,
        sourceRow: n,
        sourceSheet: sheet.name,
        order: rows.length,
      });
    }
  } else {
    for (let n = 1; n <= sheet.rowCount; n++) {
      const row = sheet.getRow(n),
        name = text(row.getCell(1)),
        marker = normalize(text(row.getCell(3)));
      if (!name.trim()) continue;
      if (
        /^(observasiones|observaciones) o sugerencias del encargado/.test(
          normalize(name),
        ) ||
        normalize(name).startsWith("horario finalizacion")
      ) {
        sector = "";
        stopped = true;
        continue;
      }
      if (stopped) continue;
      if (marker === "observaciones") {
        sector = name;
        continue;
      }
      if (!sector) continue;
      rows.push({
        sector,
        name,
        description: "",
        descriptionProvided: false,
        sourceRow: n,
        sourceSheet: sheet.name,
        order: rows.length,
      });
    }
    warnings.push(
      "Las celdas de observaciones no se importan como descripciones. Se ignoran los datos de visita, el encargado y las otras hojas.",
    );
  }
  if (!rows.length)
    throw Error(
      "La hoja no contiene controles reconocibles. Usá el formato oficial o las columnas Sector, Control y Descripción.",
    );
  previewChecklist({ sectors: [], controls: [] }, rows);
  return { rows, warnings, sheet: sheet.name };
}
export async function readChecklistExcel(buffer) {
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buffer);
  } catch {
    throw Error("No se pudo leer el archivo. Elegí un Excel .xlsx válido.");
  }
  return parseChecklistWorkbook(wb);
}
