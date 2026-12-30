import { APP_NAME } from './branding.js';
import {historyView,historyOptions} from './archive-visibility.js';
import {repairDeniedChanges} from './multiuser/rejected.js';
import {catalogAvailable,filterCatalog,catalogDrafts,retireCatalog} from './catalog.js';
import { reportPdfBlob, printReportPdf } from "./pdf.js";
import { checkAppUpdates } from "./updates.js";
import {
  readVideo,
  videoLimits,
  videoBlob,
  selectedVideos,
  verifyVideoIntegrity,
} from "./video.js";
import "./style.css";
import {
  createIcons,
  LayoutDashboard,
  ClipboardPlus,
  ClipboardList,
  CalendarDays,
  ChartNoAxesCombined,
  Settings,
  Users,
  UserRound,
  DatabaseBackup,
  Search,
  Plus,
  ChevronRight,
  Menu,
  X,
  Check,
  Wifi,
  WifiOff,
  Building2,
  CircleAlert,
  Clock3,
  History,
  Camera,
  Mic,
  Download,
  FileText,
  CheckCheck,
  Pencil,
  Trash2,
  ArrowUp,
  ArrowDown,
  ShieldCheck,
  LogOut,
} from "lucide";
import {
  STATES,
  RELATIONS,
  FOLLOWUPS,
  hasIntervention,
  uid,
  now,
  localDate,
  createAudit,
  counts,
  progress,
  history,
  filtered,
  metrics,
  validateAudit,
  validateBackup,
  auditOrder,
} from "./domain.js";
import { readData, writeData } from "./db.js";
import {
  exportExcel,
  download,
  exportVideos,
  sharePDF,
  shareFiles,
} from "./export.js";
import {
  OFFICIAL_CATALOG,
  migrateOfficialChecklist,
  previewChecklist,
  applyChecklistImport,
  readChecklistExcel,
  rememberChecklist,
} from "./checklist.js";
import {
  selectReport,
  reportHTML,
  managerHTML,
  signatureHTML,
  videoEvidenceHTML,
} from "./reports.js";
import { signaturePad } from "./signature.js";
import {authenticatedAuditFields} from "./auditor-identity.js";
import {setSectorSignature, invalidateChangedSectorSignatures} from "./sector-signatures.js";
import {sectorSignatureHTML} from "./reports.js";
import {
  pendingWithEvidence,
  validAntecedents,
  chronologicalPredecessor,
  antecedentValidation,
  linkedAntecedentLabel,
  linkWarnings,
} from "./domain.js";
import { formatDate, brief } from "./references.js";
import {
  rootControlId,
  linkControls,
  validateControlLinks,
} from "./equivalence.js";
import { REPORT_SCOPES } from "./reports.js";
import { normalize } from "./checklist.js";
const icons = {
  LayoutDashboard,
  ClipboardPlus,
  ClipboardList,
  CalendarDays,
  ChartNoAxesCombined,
  Settings,
  Users,
  UserRound,
  DatabaseBackup,
  Search,
  Plus,
  ChevronRight,
  Menu,
  X,
  Check,
  Wifi,
  WifiOff,
  Building2,
  CircleAlert,
  Clock3,
  History,
  Camera,
  Mic,
  Download,
  FileText,
  CheckCheck,
  Pencil,
  Trash2,
  ArrowUp,
  ArrowDown,
  ShieldCheck,
  LogOut,
};
async function boot() {
  // Cache the candidate shell even while the first login is pending. This does
  // not cache Auth/API responses or activate an update over a working session.
  if (import.meta.env.PROD && import.meta.env.VITE_CAPO_MULTIUSER && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js', {updateViaCache:'none'}).catch(() => {});
  }
  const cloud = import.meta.env.VITE_CAPO_MULTIUSER
    ? await (await import('./multiuser/runtime.js')).enterWorkspace()
    : null;
  const $ = (s, root = document) => root.querySelector(s),
    $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const icon = (name) => `<i data-lucide="${name}" aria-hidden="true"></i>`;
  const button = (action, label, cls = "", extra = "") =>
    `<button type="button" class="${cls}" data-action="${action}" ${extra}>${label}</button>`;
  const badge = (state) =>
    `<span class="badge ${esc(state)}">${STATES[state] || { draft: "En curso", completed: "Finalizada" }[state] || esc(state)}</span>`;
  const fmt = formatDate;
  const option = (v, label, selected) =>
    `<option value="${esc(v)}" ${v === selected ? "selected" : ""}>${esc(label)}</option>`;
  let data = await readData(),
    page = "home",
    activeId = null,
    activeSector = null,
    configTab = "branches",
    catalogFilters = Object.fromEntries(["branches","sectors","controls"].map(k=>[k,{query:"",state:"active"}])),
    pendingCatalogRetirement = null,
    saveQueue = Promise.resolve(),
    saving = 0,
    pendingMedia = 0,
    saveError = "",
    installEvent,
    registration,
    recognition,
    updateRequested = false;
  let reportPrefs = {
    audience: "direction",
    scope: "all",
    sectorId: "",
    includeDrafts: false,
    includeVisitNotes: true,
  };
  let filters = {},
    historySource = null;
  let checklistImport, pad, lastReport, detailAuditId, signatureTarget, newAuditIdentity;
  let checklistSearch = "",
    onlyPending = false,
    focusedControlId = null;
  const collapsedControls = new Set();
  const migration = cloud ? { changed: false } : migrateOfficialChecklist(data);
  if (migration.changed) {
    try {
      const token = await writeData(migration.data, data.token);
      data = { ...migration.data, token };
    } catch (error) {
      const latest = await readData();
      if (latest.appliedCatalogs?.includes(OFFICIAL_CATALOG.id)) data = latest;
      else throw error;
    }
  }
  const routes = [
    ["home", "Inicio", "layout-dashboard"],
    ["new", "Iniciar control", "clipboard-plus"],
    ["drafts", "Auditorías en curso", "clipboard-list"],
    ["history", "Cronograma e historial", "calendar-days"],
    ["reports", "Informes", "chart-no-axes-combined"],
    ["settings", "Configuración", "settings"],
    ...(cloud ? [["users", "Gestión de usuarios", "users"]] : []),
    ["backup", "Copias de seguridad", "database-backup"],
  ];
  function audit() {
    return data.audits.find((a) => a.id === activeId);
  }
  function toast(message, error = false) {
    const el = $("#toast");
    el.textContent = message;
    el.className = error ? "show error" : "show";
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => (el.className = ""), 6000);
  }
  function decorate() {
    createIcons({ icons, attrs: { "stroke-width": 1.8 } });
    for (const label of $$("label")) {
      const input = $("input,select,textarea", label);
      if (input && !input.hasAttribute("aria-label")) {
        const name = [...label.childNodes]
          .filter(
            (n) =>
              n.nodeType === 3 || (n.nodeType === 1 && n.matches(".required")),
          )
          .map((n) => n.textContent)
          .join(" ")
          .replace(/\s+/g, " ")
          .trim();
        if (name) input.setAttribute("aria-label", name);
      }
    }
  }
  function save() {
    saving++;
    updateSave();
    const snapshot = structuredClone(data);
    const task = saveQueue
      .catch(() => {})
      .then(async () => {
        try {
          const token = await writeData(snapshot, data.token);
          data.token = token;
          saveError = "";
        } catch (e) {
          if(cloud&&e.code==='CAPO_FORBIDDEN'&&e.rejected){
            await cloud.store.preserveRejected(e.rejected,e.message);
            const repaired=repairDeniedChanges(snapshot,e.rejected);
            const token=await writeData(repaired,data.token);
            data=repairDeniedChanges(data,e.rejected);data.token=token;saveError='';
            if(page==='audit'&&!cloud.canEditAudit(activeId)){page='history';render();}
            toast(`${e.message} La operación rechazada se conservó en recuperación; los demás cambios válidos siguen guardados.`,true);
            throw e;
          }
          saveError = e.message;
          toast(`No se guardó: ${e.message}`, true);
          throw e;
        } finally {
          saving--;
          updateSave();
        }
      });
    saveQueue=task.catch(e=>{if(e.code!=='CAPO_FORBIDDEN')throw e;});
    return task;
  }
  function updateSave() {
    const el = $("#save-state");
    if (el)
      el.textContent = saveError
        ? "Error al guardar · exportá un respaldo"
        : saving
          ? "Guardando…"
          : "Guardado en este dispositivo";
  }
  function touch(keepSignature = false) {
    const a = audit();
    if(!keepSignature && invalidateChangedSectorSignatures(a)){
      toast("Se quitó la firma del sector modificado. Las firmas de los otros sectores se conservan.");
      if(!a.sectorSignatures.some(s=>s.sectorId===activeSector)){
        const preview=$('#sector-signature-preview');if(preview)preview.innerHTML='<p class="muted">El sector cambió. Solicitá nuevamente su firma.</p>';
        const button=$('[data-action=sign-sector]');if(button)button.textContent='Firmar este sector';
        $('[data-action=remove-sector-signature]')?.remove();
      }
    }
    if (a.managerSignature && !keepSignature) {
      delete a.managerSignature;
      toast(
        "La firma se quitó porque cambió la auditoría. Volvé a solicitarla.",
      );
      const signature = $("#manager-signature-preview");
      if (signature)
        signature.innerHTML = '<p class="muted">Sin firma registrada.</p>';
    }
    a.updatedAt = now();
    a.revision++;
    const task=save();
    task.catch(() => {});
    return task;
  }
  function antecedentSelector(i, previous) {
    if (i.relation === "new") return "";
    if (!previous.length)
      return '<div class="notice compact"><p>No hay antecedentes válidos para vincular. Deben ser irregularidades finalizadas de esta sucursal y control o equivalencia confirmada, con fecha y hora anteriores a la visita actual.</p></div>';
    const linked = antecedentValidation(
      data,
      audit(),
      i,
      i.previousId,
      i.previousControlId,
    );
    return `<label class="full">Observación anterior vinculada *<select data-item-field="previousId" data-id="${i.id}"><option value="">Seleccioná el antecedente</option>${previous.map((h) => option(`${h.audit.id}|${h.item.id}`, `${fmt(h.audit.date)} · ${h.audit.startTime || ""} · ${brief(h.item.observation)}`, `${i.previousId}|${i.previousControlId || linked.item?.id || i.id}`)).join("")}</select><small>La vinculación es manual. Solo se admiten antecedentes cronológicamente anteriores.</small></label>`;
  }
  function adviceHTML(i) {
    return i.status === "pending" &&
      (i.observation.trim() || i.photos.length || i.videos?.length)
      ? `<div class="notice compact"><div><strong>Revisá el estado de este control</strong><p>Tiene anotaciones o fotografías y sigue Pendiente. Un comentario no implica necesariamente una irregularidad.</p>${button("mark-observed", "Marcar como Observado", "secondary", `data-id="${i.id}"`)}</div></div>`
      : "";
  }
  function refreshAdvice(i) {
    const el = $(`[data-advice="${i.id}"]`);
    if (el) {
      el.innerHTML = adviceHTML(i);
      decorate();
    }
  }
  function navigateControl(id) {
    const item = audit().items.find((i) => i.id === id);
    if (!item) return;
    activeSector = item.sectorId;
    checklistSearch = "";
    focusedControlId = id;
    collapsedControls.delete(id);
    render();
    requestAnimationFrame(() => {
      const card = $(`[data-control="${id}"]`);
      card?.scrollIntoView({ block: "center", behavior: "smooth" });
      $("textarea", card)?.focus({ preventScroll: true });
    });
  }
  function checklistNavigation(a) {
    return `<section class="card checklist-navigation"><label>Buscar puntos de control<input id="checklist-search" type="search" value="${esc(checklistSearch)}" placeholder="Nombre, descripción o sector"></label><label class="checkbox"><input id="only-pending" type="checkbox" ${onlyPending ? "checked" : ""}> Mostrar solo controles pendientes</label><div class="control-tools">${button("next-pending", "Siguiente control pendiente", "secondary")}${button("collapse-all", "Plegar controles", "text-button")}${button("expand-all", "Desplegar controles", "text-button")}</div><p class="muted">${a.items.filter((i) => i.status === "pending").length} pendientes en toda la visita. La búsqueda recorre todos los sectores.</p></section>`;
  }
  function historicWarningHTML(a) {
    const warnings = linkWarnings(data, a);
    return warnings.length
      ? `<div class="notice compact"><div><strong>${warnings.length} vínculos históricos para revisar</strong>${warnings.map((w) => `<p>${esc(w.control.name)}: ${esc(w.reason)}</p>`).join("")}<p>Se conservaron las relaciones originales sin corregirlas automáticamente.</p></div></div>`
      : "";
  }
  function importEquivalenceHTML(row) {
    const candidates = row.candidates.filter(
      (c) =>
        !row.matchId ||
        rootControlId(data, c.id) !== rootControlId(data, row.matchId),
    );
    if (
      ["file-duplicate", "ambiguous"].includes(row.status) ||
      !candidates.length
    )
      return "";
    return `<details class="equivalence-candidates"><summary>Posibles equivalencias (${candidates.length})</summary><p>La similitud del nombre es solo una sugerencia. No se fusiona automáticamente.</p><label>Control candidato de la fila ${row.index + 1}<select name="equiv:${row.index}"><option value="">Mantener independientes</option>${candidates.map((c) => option(c.id, `${c.sectorName} · ${c.name}`)).join("")}</select></label><label>Principal para la fila ${row.index + 1}<select name="principal:${row.index}"><option value="imported">El control del archivo</option><option value="existing">El candidato existente</option></select></label><label class="checkbox"><input type="checkbox" name="confirm-equiv:${row.index}"> Confirmo que son equivalentes y deseo desactivar el redundante</label></details>`;
  }
  function equivalenceForm() {
    const controls = data.controls.filter(c=>!c.deletedAt)
      .map((c) =>
        option(
          c.id,
          `${data.sectors.find((s) => s.id === c.sectorId)?.name} · ${c.name}${c.active ? "" : " (inactivo)"}`,
        ),
      )
      .join("");
    modal(
      "Vincular controles equivalentes",
      `<form id="equivalence-form"><label>Control redundante<select name="secondaryId" required><option value="">Seleccioná un control</option>${controls}</select></label><label>Control principal para futuras auditorías<select name="primaryId" required><option value="">Seleccioná el principal</option>${controls}</select></label><p>El principal conservará su nombre, sector e identificador y cubrirá las sucursales de ambos grupos. En futuras visitas se incluye una sola vez. Los UUID históricos, observaciones, fotos y estadísticas permanecen intactos; no se copian registros.</p><label class="checkbox"><input type="checkbox" name="deactivateSecondary" checked> Desactivar el control redundante para futuras visitas</label><label class="checkbox"><input type="checkbox" name="confirmed" required> Confirmo manualmente que estos controles son equivalentes</label><div class="form-footer">${button("close-modal", "Cancelar", "secondary")}<button class="primary" type="submit">Confirmar vinculación</button></div></form><h3>Vinculaciones existentes</h3>${(data.controlLinks ?? []).map((l) => `<p>${esc(data.controls.find((c) => c.id === l.secondaryId)?.name)} · principal: ${esc(data.controls.find((c) => c.id === l.primaryId)?.name)}</p>`).join("") || '<p class="muted">No hay equivalencias confirmadas.</p>'}`,
    );
  }

  function render() {
    if (cloud) {
      if ((cloud.profile.role !== 'admin' && ['settings','users'].includes(page)) || (cloud.profile.role === 'direction' && ['new','audit'].includes(page))) page='home';
      cloud.store.hold = page === 'audit' && activeId ? `audit:${activeId}` : null;
    }
    const title =
      page === "audit"
        ? "Auditoría en curso"
        : routes.find((r) => r[0] === page)?.[1] || "CAPO";
    $("#app").innerHTML =
      `<aside id="sidebar"><a class="brand" href="#home" aria-label="${APP_NAME}"><span class="brand-mark"><img src="${import.meta.env.BASE_URL}capo-icon-192-demo4-4d0f2e06.png" alt="Icono CAPO"></span><span>CAPO<small>AUDITORÍAS</small></span></a><div class="nav-label">ESPACIO DE TRABAJO</div><nav>${routes.filter(([id])=>id!=="users"||cloud?.profile.role==="admin").map(([id, label, ic]) => `<button data-action="nav" data-page="${id}" aria-label="${label}" class="nav-item ${page === id || (page === "audit" && id === "drafts") ? "selected" : ""}">${icon(ic)}<span>${label}</span>${id === "drafts" && historyView(data).audits.some((a) => a.status === "draft") ? `<b>${historyView(data).audits.filter((a) => a.status === "draft").length}</b>` : ""}</button>`).join("")}${cloud ? `<button data-action="account" class="nav-item" aria-label="Mi cuenta">${icon("user-round")}<span>Mi cuenta</span></button>` : ""}</nav><div class="sidebar-bottom"><div class="local-mode">${icon("shield-check")}<div>Espacio local<small>Datos en este dispositivo</small></div></div><div class="profile"><span class="avatar">AU</span><div>Equipo de auditoría<small>Sin sincronización remota</small></div></div></div></aside><div class="workspace"><header class="topbar"><div class="breadcrumb">${button("menu", icon("menu"), "icon-button mobile-only", 'aria-label="Abrir menú"')}<span>Gestión de sucursales</span>${icon("chevron-right")}<strong>${title}</strong></div><div class="top-tools"><span class="connection ${navigator.onLine ? "" : "offline"}">${icon(navigator.onLine ? "wifi" : "wifi-off")}${navigator.onLine ? "Red disponible · internet no verificado" : "Sin red detectada"}</span>${cloud ? '<button type="button" class="top-avatar" data-action="account" aria-label="Mi cuenta">AU</button>' : '<span class="top-avatar">AU</span>'}</div></header><main id="main"><div class="demo-banner" role="note"><strong>ENTORNO DE PRUEBA</strong> · Checklist ficticio · Sin sincronización remota. Usá únicamente datos de prueba.</div>${page === "home" ? home() : page === "new" ? newForm() : page === "drafts" ? drafts() : page === "audit" ? editor() : page === "history" || page === "reports" ? historyPage() : page === "settings" ? settings() : page === "users" ? '<div id="users-root"></div>' : backup()}</main><footer><span>${APP_NAME} · Datos guardados en este dispositivo · Sin sincronización remota</span><span id="save-state"></span></footer></div>`;
    decorate();
    updateSave();
    cloud?.decorate();
    if(page==='users')cloud?.mountUsers($('#users-root')).catch(e=>toast(e.message,true));
  }
  function heading(eyebrow, title, subtitle, actions = "") {
    return `<div class="page-heading"><div><div class="eyebrow">${eyebrow}</div><h1>${title}</h1><p>${subtitle}</p></div><div class="heading-actions">${actions}</div></div>`;
  }
  function empty(title, body, action = "") {
    return `<div class="empty">${icon("clipboard-list")}<h3>${title}</h3><p>${body}</p>${action}</div>`;
  }
  function home() {
    const visible=historyView(data);
    const m = metrics(visible),
      recent = visible.audits
        .filter((a) => a.status === "completed")
        .sort(auditOrder)
        .slice(0, 5),
      draft = visible.audits.filter((a) => a.status === "draft");
    return `${heading("PANEL GENERAL", "Cada control cuenta.", "Todo lo que necesitás para acompañar tus sucursales.")}<section class="welcome"><div><span class="pill">CONTROL, ORDEN Y SEGUIMIENTO</span><h2>Una visita. Toda la información.</h2><p>Registrá tus controles y evidencias.<br>El historial se organiza automáticamente.</p></div><div class="welcome-art" aria-hidden="true"><div class="art-sheet"><div class="art-clip"></div><b>CAPO <span>CHECKLIST</span></b><div>✓ <em></em></div><div>✓ <em></em></div><div>✓ <em></em></div><small>Todo bajo control</small></div><span class="art-check">${icon("check-check")}</span></div></section><div class="stats">${[
      ["Auditorías realizadas", m.completed, "clipboard-list", "red"],
      ["Sucursales visitadas", m.branches, "building-2", "blue"],
      ["Observaciones detectadas", m.observed, "circle-alert", "amber"],
      ["Pendientes de resolución", m.pending, "clock-3", "red"],
      ["Incidencias reincidentes", m.recurrence, "history", "purple"],
    ]
      .map(
        ([title, n, ic, c]) =>
          `<article class="stat"><div class="stat-top"><span class="stat-icon ${c}">${icon(ic)}</span><span>ACUMULADO</span></div><strong>${n}</strong><p>${title}</p></article>`,
      )
      .join(
        "",
      )}</div><div class="dashboard-grid"><section class="card"><div class="section-head"><div><h2>Últimas auditorías</h2><p>El registro de tus visitas más recientes</p></div>${button("nav", "Ver historial", "text-button", 'data-page="history"')}</div>${recent.length ? auditTable(recent) : empty("Tu próxima visita empieza acá", "Al finalizar una auditoría, aparecerá automáticamente en este panel.")}</section><section class="card quick"><div class="section-head"><h2>Tu espacio de trabajo</h2></div><div class="quick-body">${button("nav", `${icon("clipboard-list")}<span>Auditorías en curso<small>${draft.length} borrador${draft.length === 1 ? "" : "es"} guardado${draft.length === 1 ? "" : "s"}</small></span>${icon("chevron-right")}`, "quick-link", 'data-page="drafts"')}${button("nav", `${icon("building-2")}<span>Administrar sucursales<small>${data.branches.filter(catalogAvailable).length} sucursales activas</small></span>${icon("chevron-right")}`, "quick-link", 'data-page="settings"')}<div class="local-note">${icon("database-backup")}<strong>Tus datos viajan con vos</strong><p>Trabajá sin conexión después de la primera carga. Hacé respaldos periódicos: los datos se guardan solo en este dispositivo.</p>${button("nav", "Crear copia de seguridad", "text-button", 'data-page="backup"')}</div></div></section></div>${!data.controls.length ? `<div class="notice">${icon("circle-alert")}<div><strong>Checklist pendiente de configuración</strong><p>No hay controles configurados. Agregalos manualmente o importá el checklist ficticio de demostración desde Configuración.</p></div>${button("nav", "Configurar", "secondary", 'data-page="settings"')}</div>` : ""}`;
  }
  function newForm() {
    newAuditIdentity=cloud ? {user_id:cloud.profile.user_id,display_name:cloud.profile.display_name,active:cloud.profile.active} : null;
    return `${heading("REGISTRO DE VISITA", "Iniciar control", "Completá los datos de la visita para comenzar el checklist.")}<div class="form-layout"><form id="new-audit" class="card padded"><h2>Datos de la auditoría</h2><p class="muted">Los campos con * son obligatorios.</p><div class="form-grid"><label class="full">Sucursal *<select name="branchId" required><option value="">Seleccioná una sucursal</option>${data.branches
      .filter(b=>catalogAvailable(b)&&(!cloud||cloud.canAuditBranch(b.id)))
      .map((b) => option(b.id, `${b.code ? b.code + " · " : ""}${b.name}`))
      .join(
        "",
      )}</select></label><label>Fecha *<input type="date" name="date" value="${localDate()}" required></label><label>Hora de inicio *<input type="time" name="startTime" value="${new Date().toTimeString().slice(0, 5)}" required></label><label class="full">Nombre del auditor *<input name="auditor" maxlength="${cloud?200:160}" placeholder="Nombre y apellido" value="${esc(newAuditIdentity?.display_name || '')}" ${cloud?'readonly aria-readonly="true"':''} required></label><label class="full">Responsable de la sucursal<input name="responsible" maxlength="160" placeholder="Opcional"></label><label class="full">Observaciones generales<textarea name="general" rows="3" placeholder="Información adicional de la visita"></textarea></label></div><div class="form-footer">${button("nav", "Cancelar", "secondary", 'data-page="home"')}<button class="primary" type="submit">${icon("clipboard-plus")} Comenzar auditoría</button></div></form><aside class="card padded help-card">${icon("shield-check")}<h2>Una sola carga, todo conectado</h2><p>Tu progreso se guarda al completar cada campo. Podés cerrar la aplicación y continuar más tarde.</p><hr><p>El checklist se copia al iniciar la visita: los cambios futuros no alterarán esta auditoría.</p>${button("nav", "Administrar sucursales y controles", "text-button", 'data-page="settings"')}</aside></div>`;
  }
  function drafts() {
    const rows = historyView(data,{includeArchived:!!filters.includeArchived}).audits.filter((a) => a.status === "draft");
    return `${heading("TRABAJO GUARDADO", "Auditorías en curso", "Continuá donde lo dejaste. Tus borradores se guardan automáticamente.")}<label class="checkbox archive-scope"><input type="checkbox" id="drafts-archived" ${filters.includeArchived?"checked":""}> Incluir sucursales archivadas (historial real)</label><section class="card">${rows.length ? `<div class="draft-grid">${rows.map((a) => `<article class="draft-card"><div>${badge("draft")}<span class="muted">${fmt(a.date)}</span></div><h2>${esc(a.branch.name)}</h2><p>${esc(a.auditor)} · ${esc(a.startTime)}</p><div class="progress"><span style="width:${progress(a)}%"></span></div><p>${progress(a)}% completado · ${a.items.length} controles</p>${!cloud||cloud.canEditAudit(a.id)?button("resume", "Continuar auditoría", "primary", `data-id="${a.id}"`):button("detail","Ver detalle","secondary",`data-id="${a.id}"`)} ${!cloud||cloud.profile.role==='admin'?button("delete-draft", icon("trash-2"), "icon-button", `data-id="${a.id}" aria-label="Eliminar borrador"`):""}</article>`).join("")}</div>` : empty("No hay auditorías en curso", "Iniciá una visita para comenzar a registrar tus controles.")}</section>`;
  }
  function editor() {
    const a = audit();
    if (!a)
      return empty(
        "No se encontró la auditoría",
        "Volvé a Auditorías en curso.",
      );
    const sectors = [...new Set(a.items.map((i) => i.sectorId))];
    if (!sectors.includes(activeSector)) activeSector = sectors[0];
    const c = counts(a),
      selected = a.items.filter(
        (i) =>
          (checklistSearch
            ? normalize(
                `${i.name} ${i.description || ""} ${i.sectorName}`,
              ).includes(normalize(checklistSearch))
            : i.sectorId === activeSector) &&
          (!onlyPending || i.status === "pending"),
      );
    return `${heading("VISITA EN CURSO", esc(a.branch.name), `${fmt(a.date)} · ${esc(a.startTime)} · ${esc(a.auditor)}`, button("review", `${icon("check-check")} Revisar y finalizar`, "primary"))}<div class="audit-overview card"><div><strong>Progreso de la auditoría</strong><span id="progress-label">${a.items.length - c.pending} de ${a.items.length} controles · ${progress(a)}%</span></div><div class="progress"><span id="progress-bar" style="width:${progress(a)}%"></span></div><div class="audit-info"><span>${c.ok} correctos</span><span>${c.observed} observados</span><span>${c.pending} pendientes</span><span>${c.na} no aplican</span></div></div>${checklistNavigation(a)}<div class="sector-tabs">${sectors
      .map((s) => {
        const items = a.items.filter((i) => i.sectorId === s);
        return button(
          "sector",
          `${esc(items[0].sectorName)} <small>${items.filter((i) => i.status !== "pending").length}/${items.length}</small>`,
          s === activeSector ? "active" : "",
          `data-id="${s}"`,
        );
      })
      .join(
        "",
      )}${button("extra", `${icon("plus")} Extraordinario`, "text-button")}</div><div class="controls">${selected.map(controlCard).join("") || empty("Esta visita todavía no tiene controles", "Agregá un control extraordinario para esta auditoría.")}</div><section class="card padded general"><label>Observaciones generales de la visita<textarea rows="3" data-audit-field="general">${esc(a.general)}</textarea></label>${button("dictate", "" + icon("mic") + " Dictar observación", "secondary", 'data-target="general"')}</section>${sectorSignatureEditor(a)}${managerEditor(a)}`;
  }
  function controlCard(i) {
    const a = audit(),
      prev = validAntecedents(data, a, i);
    return `<article class="card control ${collapsedControls.has(i.id) ? "collapsed" : ""}" data-control="${i.id}"><div class="control-head"><div><span class="eyebrow">${esc(i.sectorName)}${i.extra ? " · EXTRAORDINARIO" : ""}</span><h2>${esc(i.name)}</h2><span class="compact-state">${badge(i.status)}</span>${button("toggle-control", collapsedControls.has(i.id) ? "Desplegar" : "Plegar", "text-button", `data-id="${i.id}" aria-expanded="${!collapsedControls.has(i.id)}" aria-label="${collapsedControls.has(i.id) ? "Desplegar" : "Plegar"} ${esc(i.name)}"`)}${i.description ? `<p>${esc(i.description)}</p>` : ""}</div>${button("point-history", `${icon("history")} Ver historial`, "text-button", `data-id="${i.id}"`)}</div><fieldset class="status-options"><legend class="sr-only">Estado de ${esc(i.name)}</legend>${Object.entries(
      STATES,
    )
      .map(
        ([key, label]) =>
          `<label class="status-option ${key} ${i.status === key ? "chosen" : ""}"><input type="radio" name="state-${i.id}" value="${key}" data-item-field="status" data-id="${i.id}" ${i.status === key ? "checked" : ""}>${key === "ok" ? icon("check") : key === "observed" ? icon("circle-alert") : icon("clock-3")}${label}</label>`,
      )
      .join(
        "",
      )}</fieldset><label>Observaciones ${i.status === "observed" ? "*" : ""}<textarea rows="3" data-item-field="observation" data-id="${i.id}" placeholder="Describí lo que encontraste en este control…">${esc(i.observation)}</textarea></label><div data-advice="${i.id}">${adviceHTML(i)}</div><div class="control-tools">${button("dictate", `${icon("mic")} Dictar`, "secondary", `data-id="${i.id}"`)}<label class="file-button">${icon("camera")} Adjuntar fotos<input type="file" accept="image/*" multiple data-photo-upload="${i.id}"></label><label class="file-button">${icon("camera")} Usar cámara<input type="file" accept="image/*" capture="environment" data-photo-upload="${i.id}"></label><span class="muted">${i.photos.length} evidencia${i.photos.length === 1 ? "" : "s"}</span></div>${i.photos.length ? `<div class="photo-grid">${i.photos.map((p) => `<div class="photo"><button data-action="photo" data-item="${i.id}" data-id="${p.id}" aria-label="Ampliar evidencia"><img src="${p.data}" alt="${esc(p.description || "Evidencia fotográfica")}"></button><input aria-label="Descripción de evidencia" placeholder="Descripción opcional" value="${esc(p.description)}" data-photo-desc="${p.id}" data-item="${i.id}">${button("remove-photo", icon("trash-2"), "photo-delete", `data-id="${p.id}" data-item="${i.id}" aria-label="Eliminar foto"`)}</div>`).join("")}</div>` : ""}<section class="video-controls"><h3>Evidencias en video</h3><p class="muted">Máximo ${videoLimits(data).seconds} segundos y ${videoLimits(data).megabytes} MB por video. Se conserva el archivo original; los videos ocupan espacio local y aumentan el tamaño del respaldo.</p><div class="control-tools"><label class="file-button">Adjuntar video<input type="file" accept="video/*" data-video-upload="${i.id}"></label><label class="file-button">Grabar video<input type="file" accept="video/*" capture="environment" data-video-upload="${i.id}"></label></div>${videoEvidenceHTML(a, i, { editable: true })}</section>${
      i.status === "observed"
        ? `<div class="followup"><div class="form-grid"><label>Seguimiento de la incidencia<select data-item-field="followup" data-id="${i.id}"><option value="">Sin seguimiento registrado</option>${Object.entries(
            FOLLOWUPS,
          )
            .map(([k, v]) => option(k, v, i.followup))
            .join(
              "",
            )}</select></label><label>Resolución<select data-item-field="resolution" data-id="${i.id}">${option("pending", "Pendiente", i.resolution)}${option("solved", "Solucionada", i.resolution)}</select></label>${antecedentSelector(i, prev)}<label class="full">Reclamo o acción realizada<textarea rows="2" data-item-field="claim" data-id="${i.id}">${esc(i.claim)}</textarea></label></div></div>`
        : ""
    }</article>`;
  }
  function auditTable(rows) {
    return `<div class="table-scroll"><table><thead><tr><th>Fecha / horario</th><th>Sucursal / auditor</th><th>Sectores y observaciones</th><th>Irregularidades</th><th>Evidencias</th><th>Estado</th><th><span class="sr-only">Acciones</span></th></tr></thead><tbody>${rows
      .map(
        (a) =>
          `<tr><td><strong>${fmt(a.date)}</strong><small>${esc(a.startTime)}${a.endTime ? " – " + esc(a.endTime) : ""}</small></td><td><strong>${esc(a.branch.name)}</strong><small>${esc(a.auditor)}</small></td><td class="observations-cell">${[
            ...new Set(a.items.map((i) => i.sectorName)),
          ]
            .map(
              (s) =>
                `<div><b>${esc(s)}</b>${a.items
                  .filter((i) => i.sectorName === s && i.observation)
                  .map(
                    (i) =>
                      `<small>${esc(i.name)}: ${esc(i.observation)}</small>`,
                  )
                  .join("")}</div>`,
            )
            .join(
              "",
            )}</td><td><span class="count-pill ${a.items.some((i) => i.status === "observed") ? "has-issues" : ""}">${a.items.filter((i) => i.status === "observed").length}</span></td><td>${a.items.reduce((n, i) => n + i.photos.length, 0)} fotos</td><td>${badge(a.status)}${linkWarnings(data, a).length ? `<small class="historic-warning">${linkWarnings(data, a).length} vínculos para revisar</small>` : ""}</td><td>${button(a.status === "draft"&&(!cloud||cloud.canEditAudit(a.id)) ? "resume" : "detail", a.status === "draft"&&(!cloud||cloud.canEditAudit(a.id)) ? "Continuar" : "Ver detalle", "text-button", `data-id="${a.id}"`)}</td></tr>`,
      )
      .join("")}</tbody></table></div>`;
  }
  function historyPage() {
    for(const [field,collection] of [['branch','branches'],['sector','sectors'],['control','controls']])if(filters[field]&&!historyOptions(data,collection,{includeArchived:!!filters.includeArchived,sector:filters.sector}).some(x=>x.id===filters[field]))filters[field]='';
    const rows = filtered(data, filters);
    return `${heading(page === "reports" ? "INFORMES Y EXPORTACIONES" : "REGISTRO AUTOMÁTICO", page === "reports" ? "Informes" : "Cronograma e historial", "Consultá tus visitas, encontrá antecedentes y exportá los resultados.", `${button("export", `${icon("download")} Exportar Excel`, "primary")} ${button("share", "Compartir", "secondary")} ${button("report-options", "Generar informe", "secondary")}`)}<section class="card filters"><div class="filter-heading">${icon("search")}<h2>Filtrar auditorías</h2>${button("clear-filters", "Limpiar filtros", "text-button")}</div><form id="filters"><label class="checkbox archive-scope"><input type="checkbox" name="includeArchived" ${filters.includeArchived?"checked":""}> Incluir sucursales archivadas (historial real)</label><div class="filter-grid"><label>Sucursal<select name="branch"><option value="">Todas las sucursales</option>${historyOptions(data,"branches",{includeArchived:!!filters.includeArchived}).map((b) => option(b.id, b.name, filters.branch)).join("")}</select></label><label>Sector<select name="sector"><option value="">Todos los sectores</option>${sectorOptions(filters.sector)}</select></label><label>Punto de control<select name="control"><option value="">Todos los controles</option>${controlOptions(filters.control)}</select></label><label>Estado de la auditoría<select name="status"><option value="">Todos los estados</option>${option("completed", "Finalizada", filters.status)}${option("draft", "En curso", filters.status)}</select></label><label>Estado del control<select name="controlStatus"><option value="">Todos</option>${Object.entries(
      STATES,
    )
      .map(([key, name]) => option(key, name, filters.controlStatus))
      .join(
        "",
      )}</select></label><label>Seguimiento de la incidencia<select name="followup"><option value="">Todos</option>${Object.entries(
      FOLLOWUPS,
    )
      .map(([key, name]) => option(key, name, filters.followup))
      .join(
        "",
      )}</select></label><label>Estado de resolución<select name="resolution"><option value="">Todos</option>${option("pending", "Pendiente de resolución", filters.resolution)}${option("solved", "Solucionado", filters.resolution)}</select></label><label>Desde<input type="date" name="from" value="${esc(filters.from)}"></label><label>Hasta<input type="date" name="to" value="${esc(filters.to)}"></label><label>Auditor<input name="auditor" autocomplete="off" placeholder="Nombre del auditor" value="${esc(filters.auditor)}"></label><label>Buscar en observaciones<input name="search" placeholder="Palabra o frase…" value="${esc(filters.search)}"></label></div>${reportSettings()}<div class="filter-bottom"><label class="checkbox"><input type="checkbox" name="pending" ${filters.pending ? "checked" : ""}> Observaciones pendientes</label><label class="checkbox"><input type="checkbox" name="recurrence" ${filters.recurrence ? "checked" : ""}> Incidencias reincidentes</label><button type="submit" class="secondary">Aplicar filtros</button></div></form></section><section class="card results"><div class="section-head"><div><h2>${rows.length} auditoría${rows.length === 1 ? "" : "s"}</h2><p>${Object.values(filters).some(Boolean) ? "Resultados de los filtros aplicados" : "Historial completo de este dispositivo"}</p></div><span class="muted">${rows.reduce((n, a) => n + a.items.length, 0)} controles coincidentes</span></div>${rows.length ? auditTable(rows) : empty("No hay resultados", "Probá con otros filtros o completá tu primera auditoría.")}</section>${page === "reports" ? '<p class="muted">Los informes usan los filtros de esta pantalla y solo incluyen controles con intervención. Excel reúne todos los datos y las imágenes en una única hoja Controles. El PDF se genera directamente en este dispositivo, sin URL ni encabezados del navegador.</p>' : ""}`;
  }
  function sectorOptions(selected){return historyOptions(data,'sectors',{includeArchived:!!filters.includeArchived}).map(x=>option(x.id,x.name,selected)).join('');}
  function controlOptions(selected){return historyOptions(data,'controls',{includeArchived:!!filters.includeArchived,sector:filters.sector}).map(x=>option(x.id,x.name,selected)).join('');}
  function settings() {
    return `${heading("ADMINISTRACIÓN LOCAL", "Configuración", "Prepará tus sucursales y personalizá los controles de futuras visitas.")}<div class="notice compact">${icon("shield-check")}<p>Modo local sin autenticación: quien acceda a este navegador puede administrar los datos. Los roles y permisos de servidor corresponden a la segunda etapa.</p></div><div class="sector-tabs">${[
      ["branches", "Sucursales"],
      ["sectors", "Sectores"],
      ["controls", "Puntos de control"],
    ]
      .map(([id, label]) =>
        button(
          "config-tab",
          label,
          configTab === id ? "active" : "",
          `data-id="${id}"`,
        ),
      )
      .join(
        "",
      )}</div><section class="card"><div class="section-head"><div><h2>${configTab === "branches" ? "Sucursales" : configTab === "sectors" ? "Sectores" : "Puntos de control"}</h2><p>${configTab === "controls" ? `Versión ${data.checklistVersion} · Los históricos mantienen su propia copia.` : configTab === "sectors" ? "Los cambios se aplican a futuras visitas; los históricos se conservan." : "Desactivar una sucursal conserva todas sus auditorías."}</p></div><div class="checklist-actions">${configTab === "controls" ? `<label class="file-button secondary">${icon("download")} Importar checklist Excel<input type="file" id="checklist-file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"></label>${button("official-checklist", "Checklist ficticio (51)", "secondary")}${button("control-equivalence", "Vincular controles", "secondary")}` : ""}${button("config-add", `${icon("plus")} Agregar`, "primary")}</div></div><section class="card padded user-filters"><label>Buscar<input id="catalog-search" type="search" aria-label="Buscar en configuración" placeholder="Nombre, código o descripción" value="${esc(catalogFilters[configTab].query)}"></label><label>Estado<select id="catalog-state" aria-label="Estado del catálogo">${[['active','Activos'],['inactive','Desactivados'],['deleted','Eliminados'],['all','Todos']].map(([v,label])=>option(v,label,catalogFilters[configTab].state)).join('')}</select></label><p id="catalog-result-count" role="status">${catalogRows().length} elemento(s)</p></section><div id="catalog-list">${catalogTable()}</div></section>`;
  }
  function catalogRows(){
    const f=catalogFilters[configTab];
    return filterCatalog(data[configTab],f.query,f.state,x=>configTab==='controls'?data.sectors.find(s=>s.id===x.sectorId)?.name:'');
  }
  function catalogTable(){
    return catalogRows().length
        ? `<div class="table-scroll"><table><thead><tr><th>Nombre</th><th>Información</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>${[
            ...catalogRows(),
          ]
            .sort((a, b) => (a.order || 0) - (b.order || 0))
            .map(
              (x) =>
                `<tr><td data-label="Nombre"><strong>${esc(x.name)}</strong>${configTab === "controls" && rootControlId(data, x.id) !== x.id ? `<small>Equivalente de ${esc(data.controls.find((c) => c.id === rootControlId(data, x.id))?.name)} · no se agrega por separado</small>` : ""}</td><td data-label="Información">${configTab === "branches" ? `${esc(x.code)}<small>${esc(x.address)}</small>` : configTab === "controls" ? `${esc(data.sectors.find((s) => s.id === x.sectorId)?.name)}<small>${x.branchIds?.length ? x.branchIds.map((id) => esc(data.branches.find((b) => b.id === id)?.name || "Sucursal desactivada")).join(", ") : "Todas las sucursales"}</small><small>${esc(x.description)}</small>` : "Checklist configurable"}</td><td data-label="Estado"><span class="badge ${x.active ? "ok" : "pending"}">${x.deletedAt ? "Eliminado" : x.active ? "Activo" : "Desactivado"}</span></td><td data-label="Acciones"><div class="row-actions">${x.deletedAt ? "Referencia histórica conservada" : `${button("config-edit", `${icon("pencil")} Editar`, "text-button", `data-id="${x.id}"`)}${button("config-toggle", x.active ? "Desactivar" : "Activar", "text-button", `data-id="${x.id}"`)}${button("config-delete", "Eliminar", "text-button danger-text", `data-id="${x.id}"`)}${configTab !== "branches" ? `${button("reorder", icon("arrow-up"), "icon-button", `data-id="${x.id}" data-dir="-1" aria-label="Subir ${esc(x.name)}"`)}${button("reorder", icon("arrow-down"), "icon-button", `data-id="${x.id}" data-dir="1" aria-label="Bajar ${esc(x.name)}"`)}` : ""}`}</div></td></tr>`,
            )
            .join("")}</tbody></table></div>`
        : empty(
            "No hay elementos para estos filtros",
            configTab === "controls"
              ? "Agregá controles manualmente o importá un checklist Excel."
              : "Probá otra búsqueda o cambiá el estado.",
          );
  }
  function renderCatalogList(){
    $('#catalog-list').innerHTML=catalogTable();
    $('#catalog-result-count').textContent=`${catalogRows().length} elemento(s)`;
    createIcons({icons});
  }
  async function confirmCatalogRetirement(id,preview){
    const collection=configTab,item=data[collection].find(x=>x.id===id);
    if(!item||item.deletedAt)throw Error('El elemento ya fue eliminado. Actualizá la lista.');
    if(!preview)preview=cloud?await cloud.catalogRetirement({kind:{branches:'branch',sectors:'sector',controls:'control'}[collection],id}):{name:item.name,draft_count:catalogDrafts(data,collection,id).length};
    if(preview.already_deleted){data=await readData();render();return;}
    pendingCatalogRetirement={collection,id,preview};
    const warning=preview.draft_count?`<p class="notice">Hay ${preview.draft_count} auditoría(s) en curso vinculada(s). Mantendrán su copia y podrán continuarse. Revisá este impacto antes de confirmar.</p>`:'<p>No se encontraron auditorías en curso vinculadas en el estado verificado.</p>';
    modal('Eliminar elemento',`<p>¿Eliminar <strong>${esc(preview.name)}</strong>?</p>${warning}<p>Dejará de estar disponible para nuevos controles. Se conservan las auditorías históricas, firmas, evidencias, informes y referencias. No se eliminarán automáticamente otros elementos vinculados.</p>${!cloud?'<p>Comprobación sobre los datos de este dispositivo.</p>':''}<div class="form-footer">${button('close-modal','Cancelar','secondary')}${button('config-confirm-delete','Confirmar eliminación','danger',`data-id="${id}"`)}</div>`);
  }
  function backup() {
    const limits = videoLimits(data);
    return `${heading("PROTECCIÓN DE DATOS", "Copias de seguridad", "Exportá y restaurá la información de este dispositivo.")}<div class="notice">${icon("circle-alert")}<div><strong>El almacenamiento local no es una copia de seguridad.</strong><p>Si borrás los datos del navegador o perdés el dispositivo, podés perder tus auditorías. Guardá respaldos fuera de este equipo.</p></div></div><div class="backup-grid"><section class="card padded">${icon("download")}<h2>Exportar respaldo completo</h2><p>Incluye sucursales, versiones de checklist, auditorías, borradores, fotografías y videos originales.</p><p><b>${data.audits.length}</b> auditorías · <b>${data.branches.length}</b> sucursales</p>${button("backup-export", "Descargar respaldo JSON", "primary")}</section><section class="card padded">${icon("database-backup")}<h2>Restaurar respaldo</h2><p>Se valida el formato antes de importar. Verás los registros nuevos y los conflictos antes de confirmar.</p><label class="file-button secondary">Elegir archivo JSON<input type="file" id="backup-file" accept="application/json,.json"></label></section></div><section class="card padded"><h2>Límites de video</h2><form id="video-limits-form"><div class="form-grid"><label>Duración máxima (segundos)<input name="seconds" type="number" min="1" max="300" step="1" value="${limits.seconds}" required></label><label>Tamaño máximo (MB)<input name="megabytes" type="number" min="1" max="100" step="1" value="${limits.megabytes}" required></label></div><p>Valores iniciales: 30 segundos y 20 MB. Se aplican a videos nuevos; los existentes se conservan. Los videos grandes aumentan el uso de almacenamiento y memoria. La reproducción depende de los formatos admitidos por el dispositivo.</p><button class="secondary" type="submit">Guardar límites de video</button></form></section><section class="card padded"><h2>Instalación y conexión</h2><p>Instalá ${APP_NAME} desde el menú de Chrome en Windows o Android. No requiere Node.js. Esperá la primera carga completa con internet para trabajar offline. Los datos pertenecen a este navegador y dispositivo.</p><p>${navigator.onLine ? "El navegador informa red disponible; el acceso a internet no está verificado." : "El navegador no detecta red."} Los datos se guardan en IndexedDB.</p><p>Sincronización remota: no configurada. No se envían datos a un servidor ni se marca información como sincronizada.</p><p>Registros locales sin respaldo remoto: ${data.audits.length}. La sincronización entre dispositivos y autenticación pertenecen a la segunda etapa.</p>${button("install", "Instalar aplicación", "secondary")} ${button("update", "Buscar actualizaciones", "text-button")} ${button("persistent", "Solicitar almacenamiento persistente", "text-button")}<p id="storage-status" class="muted"></p><p id="update-status" role="status"></p><details class="icon-help"><summary>Actualizar el icono en Android</summary><p>Usá Buscar actualizaciones con conexión. Después de actualizar CAPO, abrí el menú ⋮ de la aplicación o de Chrome y elegí «Revisar actualización de la aplicación», si aparece. Aceptá el icono definitivo de CAPO.</p><p>Si sigue el icono anterior, cerrá todas las ventanas de CAPO y volvé a abrirla con Chrome actualizado y conexión. Chrome/Android administra la confirmación y el plazo del cambio del acceso directo. No desinstales ni borres datos: no es necesario para actualizar.</p></details></section><section class="card padded signature-information"><h2>Información sobre firmas</h2><details><summary>Firma electrónica</summary><p>Las firmas de CAPO son firmas electrónicas opcionales. No son firmas digitales certificadas.</p></details></section>`;
  }
  function modal(title, content, wide = false) {
    const d = $("#modal");
    d.innerHTML = `<div class="modal-heading"><h2>${title}</h2>${button("close-modal", icon("x"), "icon-button", 'aria-label="Cerrar"')}</div><div class="modal-body ${wide ? "wide" : ""}">${content}</div>`;
    d.showModal();
    decorate();
  }
  function stopRecognition() {
    const r = recognition;
    recognition = null;
    if (r) {
      r.onresult = null;
      r.onstart = null;
      r.onend = null;
      r.onerror = null;
      try {
        r.abort();
      } catch {
        r.stop();
      }
    }
  }
  function closeModal() {
    stopRecognition();
    pad = null;
    signatureTarget=null;
    $("#modal").close();
  }
  function sectorSignatureEditor(a) {
    const sector=a.items.find(i=>i.sectorId===activeSector);
    if(!sector)return '';
    const sig=a.sectorSignatures?.find(s=>s.sectorId===activeSector);
    return `<section class="card padded sector-signature-editor"><h2>Firma del auditor · ${esc(sector.sectorName)}</h2><p>Esta firma corresponde solamente a este sector de esta auditoría. Las firmas de los otros sectores se conservan.</p><div id="sector-signature-preview">${sig ? sectorSignatureHTML(sig) : '<p class="muted">Este sector todavía no tiene firma del auditor.</p>'}</div><div class="control-tools">${button('sign-sector',sig?'Volver a firmar este sector':'Firmar este sector','secondary',`data-id="${activeSector}"`)}${sig?button('remove-sector-signature','Quitar firma de este sector','text-button',`data-id="${activeSector}"`):''}</div></section>`;
  }
  function managerEditor(a) {
    return `<section class="card padded general"><h2>Encargado de la sucursal</h2><label>Observaciones y sugerencias del encargado<textarea rows="4" data-audit-field="managerFeedback" placeholder="Registrá los comentarios del encargado, sin reinterpretarlos.">${esc(a.managerFeedback)}</textarea></label>${button("dictate", `${icon("mic")} Dictar comentarios`, "secondary", 'data-target="managerFeedback"')}<div id="manager-signature-preview">${a.managerSignature ? signatureHTML(a) : '<p class="muted">Sin firma registrada. El informe también permite firmar en papel.</p>'}</div><div class="control-tools">${button("sign-manager", a.managerSignature ? "Volver a firmar" : "Firma del encargado", "secondary")}${button("remove-signature", "Quitar firma", "text-button")}</div><p class="muted">Esta es la firma del encargado de la visita completa; las del auditor se registran por sector. Es opcional y se solicita de nuevo si cambia la auditoría.</p></section>`;
  }
  function openSignature(sectorId=null) {
    const a=audit(),sector=sectorId?a.items.find(i=>i.sectorId===sectorId):null;
    if(sectorId&&!sector)throw Error('Sector no disponible en esta auditoría.');
    signatureTarget={auditId:a.id,sectorId};
    modal(
      sector?`Firma del auditor · ${esc(sector.sectorName)}`:"Firma del encargado",
      `<label>Nombre y apellido ${sector?"del auditor":"del encargado"} *<input id="signature-name" maxlength="160" value="${esc(sector ? (a.sectorSignatures?.find(s=>s.sectorId===sectorId)?.name || a.auditor) : (a.managerSignature?.name || a.responsible))}" autocomplete="name"></label><p>Dibujá con el dedo, un lápiz táctil o el mouse. Revisá el trazo antes de confirmar.</p><canvas id="signature-pad" width="1000" height="320" aria-label="Área para dibujar la firma"></canvas><div class="form-footer">${button("clear-signature", "Limpiar trazo", "secondary")}${button("close-modal", "Cancelar", "secondary")}${button("confirm-signature", "Confirmar firma", "primary")}</div>`,
    );
    pad = signaturePad($("#signature-pad"));
  }
  function importChecklistPreview(rows, sourceFile, warnings = []) {
    const preview = previewChecklist(data, rows);
    checklistImport = { rows, sourceFile };
    const labels = {
      new: "Nuevo",
      existing: "Ya existe",
      ambiguous: "Varias coincidencias",
      "file-duplicate": "Duplicado en archivo",
    };
    modal(
      "Vista previa del checklist",
      `<p><b>${esc(sourceFile)}</b> · ${rows.length} filas · ${preview.filter((r) => r.status === "new").length} nuevas · ${preview.filter((r) => r.status !== "new").length} coincidencias o duplicados.</p><p>No se importarán auditorías, sucursales ni registros del cronograma. Los cambios se aplican a futuras visitas.</p>${warnings.map((w) => `<p class="muted">${esc(w)}</p>`).join("")}<form id="checklist-import-form"><label>Controles que ya existen<select name="strategy"><option value="skip">Omitir coincidencias y conservar los datos actuales</option><option value="update">Actualizar nombre, descripción explícita y orden; conservar identificadores, alcance y estado activo</option></select></label><div class="table-scroll import-table"><table><thead><tr><th>Importar</th><th>Fila</th><th>Sector</th><th>Control</th><th>Descripción</th><th>Detección</th></tr></thead><tbody>${preview.map((r) => `<tr><td><input type="checkbox" name="selected" value="${r.index}" aria-label="Importar fila ${r.sourceRow ?? r.index + 1}" ${["file-duplicate", "ambiguous"].includes(r.status) ? "disabled" : "checked"}></td><td>${r.sourceRow ?? r.index + 1}</td><td>${esc(r.sector)}</td><td>${esc(r.name)}</td><td>${esc(r.description) || "Sin descripción en el archivo"}</td><td>${labels[r.status]}${importEquivalenceHTML(r)}</td></tr>`).join("")}</tbody></table></div><p class="muted">Duplicados exactos: mismo sector y nombre normalizados. Las posibles equivalencias necesitan selección y confirmación manual; no se aplican por similitud. Los nombres iguales en sectores distintos son independientes.</p><div class="form-footer">${button("close-modal", "Cancelar", "secondary")}<button type="submit" class="primary">Confirmar importación</button></div></form>`,
      true,
    );
  }

  function reportSettings() {
    return `<fieldset class="report-settings"><legend>Presentación del informe</legend><div class="filter-grid">
      <label>Tipo de informe<select name="reportAudience">${option("direction", "Dirección · controles con intervención", reportPrefs.audience)}${option("sector", "Informe específico por sector", reportPrefs.audience)}</select></label>
      <label>Alcance de controles<select name="reportScope">${Object.entries(
        REPORT_SCOPES,
      )
        .map(([key, name]) => option(key, name, reportPrefs.scope))
        .join("")}</select></label>
      </div><label class="checkbox"><input type="checkbox" name="includeDrafts" ${reportPrefs.includeDrafts ? "checked" : ""}> Incluir auditorías en curso como informes provisionales</label>
      <label class="checkbox"><input type="checkbox" name="includeVisitNotes" ${reportPrefs.includeVisitNotes ? "checked" : ""}> Incluir observaciones generales y del encargado en el extracto por sector</label>
      <p class="muted">Para un informe por sector, elegí el Sector en los filtros. Todos los formatos respetan estos filtros. Solo se muestran controles observados o con información adicional. La firma del encargado corresponde a la visita completa. Las firmas del auditor se identifican por sector.</p></fieldset>`;
  }
  function readReportFilters() {
    const form = $("#filters");
    if (!form) return;
    const f = new FormData(form);
    const next = Object.fromEntries(
      [
        "branch",
        "sector",
        "control",
        "status",
        "controlStatus",
        "followup",
        "resolution",
        "from",
        "to",
        "auditor",
        "search",
      ].map((k) => [k, f.get(k) || ""]),
    );
    if (next.from && next.to && next.from > next.to)
      throw Error("La fecha desde debe ser anterior a la fecha hasta.");
    next.includeArchived=f.has("includeArchived");
    next.pending = f.has("pending");
    next.recurrence = f.has("recurrence");
    filters = next;
    reportPrefs = {
      audience: f.get("reportAudience") || "direction",
      scope: f.get("reportScope") || "all",
      sectorId: next.sector,
      includeDrafts: f.has("includeDrafts"),
      includeVisitNotes: f.has("includeVisitNotes"),
    };
  }
  function selectedReports(id, includeDrafts = false) {
    return selectReport(cloud ? {...data,audits:cloud.reportData(data.audits)} : data, filters, {
      ...reportPrefs,
      auditId: id || undefined,
      includeDrafts: includeDrafts || reportPrefs.includeDrafts,
      sectorId: reportPrefs.sectorId || filters.sector,
    });
  }
  function reportOptions(id) {
    readReportFilters();
    showReport(selectedReports(id));
  }
  function showReport(reports) {
    lastReport = reports;
    modal(
      "Vista previa del informe",
      `${reportHTML(reports)}<div class="form-footer">${button("report-export", "Descargar informe Excel", "primary")}${button("report-share", "Compartir informe", "secondary")}${button("pdf-download", "Descargar PDF", "primary")}${button("print", "Imprimir PDF", "secondary")}${selectedVideos(lastReport || []).length ? button("report-videos", "Descargar videos del informe", "secondary") : ""}${button("pdf-share", "Compartir PDF y videos", "secondary")}</div>`,
      true,
    );
  }
  function detail(a) {
    detailAuditId = a.id;
    const reports = selectedReports(a.id, true);
    lastReport = reports;
    modal(
      `Auditoría · ${esc(a.branch.name)}`,
      `${reportHTML(reports,{resolution:(visit,item)=>visit.status==='completed'&&item.status==='observed'&&(!cloud||cloud.canEditAudit(visit.id))?`<div class="resolution-actions">${button('resolution',item.resolution==='solved'?'Marcar pendiente':'Marcar solucionada','secondary',`data-audit="${visit.id}" data-id="${item.id}"`)}</div>`:''})}
      <div class="form-footer">${button("report-export", "Exportar Excel", "primary")}${button("report-share", "Compartir informe", "secondary")}${button("pdf-download", "Descargar PDF", "primary")}${button("print", "Imprimir PDF", "secondary")}${selectedVideos(lastReport || []).length ? button("report-videos", "Descargar videos del informe", "secondary") : ""}${button("pdf-share", "Compartir PDF y videos", "secondary")}</div>`,
      true,
    );
  }
  function pointHistory(id) {
    const a = audit(),
      item = a.items.find((i) => i.id === id),
      rows = history(data, a.branchId, id, a.id).filter((h) =>
        hasIntervention(h.item),
      ),
      irregular = rows.filter((h) => h.item.status === "observed");
    historySource = id;
    modal(
      `Historial · ${esc(item.name)}`,
      `<p><b>${esc(a.branch.name)}</b> · ${rows.length} registros históricos disponibles · ${rows.filter((h) => chronologicalPredecessor(h.audit, a)).length} controles de visitas anteriores · ${irregular.length} irregularidades registradas · ${irregular.filter((h) => h.item.resolution !== "solved").length} pendientes de resolución · ${irregular.filter((h) => h.item.relation === "recurrence").length} reincidencias</p><p class="muted">Incluye los identificadores de los controles equivalentes confirmados. Cada registro se muestra una sola vez; no se modificaron los originales.</p>${
        rows
          .map(({ audit: h, item: i }) => {
            const valid = antecedentValidation(data, a, item, h.id, i.id);
            return `<section class="detail-control"><h3>${fmt(h.date)} · ${esc(h.startTime || "Sin horario")} ${badge(i.status)}</h3><p>${esc(i.sectorName)} · ${esc(i.name)}</p><p>${esc(i.observation) || "Sin observaciones"}</p><p>Reclamo: ${esc(i.claim) || "No registrado"}</p>${i.status === "observed" ? `<p>Resolución: ${i.resolution === "solved" ? "Solucionada" : "Pendiente"}</p>${i.resolvedAt || i.resolutionUpdatedAt ? `<p>Última resolución: ${esc(new Date(i.resolvedAt || i.resolutionUpdatedAt).toLocaleString("es-AR", { hour12: false }))}</p>` : ""}${(i.resolutionEvents || []).map((e) => `<p class="muted">${esc(new Date(e.at).toLocaleString("es-AR", { hour12: false }))}: ${e.to === "solved" ? "Solucionada" : "Pendiente"}</p>`).join("")}${!cloud||cloud.canEditAudit(h.id)?button("history-resolution", i.resolution === "solved" ? "Marcar pendiente" : "Marcar solucionada", "secondary", `data-audit="${h.id}" data-id="${i.id}"`):""}${item.status === "observed" ? (valid.valid ? button("link-history", "Vincular como reincidencia", "secondary", `data-id="${h.id}" data-item="${id}" data-previous-control="${i.id}"`) : `<p class="muted">No se puede vincular: ${esc(valid.reason)}</p>`) : ""}` : ""}${videoEvidenceHTML(h, i)}<div class="detail-photos">${i.photos.map((p) => `<figure><img src="${p.data}" alt="${esc(p.description || "Evidencia")}"><figcaption>${esc(p.description)}</figcaption></figure>`).join("")}</div></section>`;
          })
          .join("") ||
        empty(
          "Sin antecedentes",
          "Este control y sus equivalencias todavía no tienen registros finalizados en esta sucursal.",
        )
      }`,
      true,
    );
  }

  function configForm(id) {
    const collection = data[configTab],
      x = collection.find((x) => x.id === id) || {},
      isControl = configTab === "controls";
    if(x.deletedAt)throw Error("El elemento eliminado conserva su referencia histórica y no puede editarse.");
    modal(
      `${id ? "Editar" : "Agregar"} ${configTab === "branches" ? "sucursal" : configTab === "sectors" ? "sector" : "control"}`,
      `<form id="config-form" data-id="${id || ""}"><div class="form-grid"><label class="full">Nombre *<input name="name" value="${esc(x.name)}" maxlength="200" required></label>${configTab === "branches" ? `<label>Código identificador<input name="code" value="${esc(x.code)}" maxlength="60"></label><label>Dirección<input name="address" value="${esc(x.address)}" maxlength="300"></label>` : isControl ? `<label class="full">Sector *<select name="sectorId" required><option value="">Seleccioná un sector</option>${data.sectors.filter(s=>!s.testData&&(!s.deletedAt||s.id===x.sectorId)).map((s) => option(s.id, s.name, x.sectorId)).join("")}</select></label><label class="full">Descripción<textarea name="description">${esc(x.description)}</textarea></label><fieldset class="full"><legend>Aplicar a sucursales específicas</legend><p class="muted">Sin selección: todas las sucursales.</p>${data.branches.filter(b=>!b.testData&&(!b.deletedAt||x.branchIds?.includes(b.id))).map((b) => `<label class="checkbox"><input type="checkbox" name="branchIds" value="${b.id}" ${x.branchIds?.includes(b.id) ? "checked" : ""}>${esc(b.name)}</label>`).join("")}</fieldset>` : ""}</div><div class="form-footer">${button("close-modal", "Cancelar", "secondary")}<button class="primary" type="submit">Guardar</button></div></form>`,
    );
  }
  async function compress(file) {
    if (!file.type.startsWith("image/"))
      throw Error("Seleccioná un archivo de imagen.");
    if (file.size > 25 * 1024 * 1024) throw Error("La imagen supera 25 MB.");
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const ratio = Math.min(1, 1600 / Math.max(img.width, img.height)),
        c = document.createElement("canvas");
      c.width = Math.round(img.width * ratio);
      c.height = Math.round(img.height * ratio);
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      return {
        id: uid(),
        data: c.toDataURL("image/jpeg", 0.78),
        description: "",
        createdAt: now(),
      };
    } catch {
      throw Error(
        "No se pudo leer la imagen. Usá JPG, PNG o WebP (convertí HEIC si es necesario).",
      );
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  function dictate(id, target = "general") {
    const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Speech) {
      toast(
        "Este navegador no admite dictado. Podés escribir manualmente.",
        true,
      );
      return;
    }
    if (!navigator.onLine) {
      toast(
        "El dictado del navegador puede requerir internet. Usá la carga manual sin conexión.",
        true,
      );
      return;
    }
    modal(
      "Dictar observación",
      `<p>Idioma: español de Argentina. El navegador puede enviar audio a su proveedor y necesitar conexión.</p><p>Revisá cantidades, códigos e importes antes de confirmar.</p><textarea id="speech-text" rows="6" aria-label="Texto reconocido"></textarea><p id="speech-status" role="status">Preparando micrófono…</p><div class="form-footer">${button("stop-speech", "Detener", "secondary")}${button("confirm-speech", "Confirmar texto", "primary", `data-id="${id || ""}" data-target="${esc(target)}"`)}</div>`,
    );
    recognition = new Speech();
    recognition.lang = "es-AR";
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.onresult = (e) => {
      for (let n = e.resultIndex; n < e.results.length; n++)
        if (e.results[n].isFinal)
          $("#speech-text").value +=
            ($("#speech-text").value ? " " : "") + e.results[n][0].transcript;
    };
    recognition.onstart = () =>
      ($("#speech-status").textContent = "Escuchando…");
    recognition.onend = () => {
      if ($("#speech-status"))
        $("#speech-status").textContent =
          "Dictado detenido. Revisá el texto y confirmalo.";
    };
    recognition.onerror = (e) => {
      if ($("#speech-status"))
        $("#speech-status").textContent =
          `No se pudo dictar (${e.error}). Podés escribir o corregir el texto manualmente.`;
    };
    try {
      recognition.start();
    } catch {
      toast("No se pudo iniciar el micrófono.", true);
    }
  }
  async function review() {
    await saveQueue;
    const a = audit(),
      errors = validateAudit(a, data),
      c = counts(a);
    if (errors.length) {
      modal(
        "Revisá los controles",
        `<ul>${errors.map((e) => `<li>${esc(e)}</li>`).join("")}</ul>${button("close-modal", "Volver al checklist", "primary")}`,
      );
      return;
    }
    const annotated = pendingWithEvidence(a);
    modal(
      "Revisar y finalizar",
      `<p><b>${esc(a.branch.name)}</b> · ${fmt(a.date)} · ${esc(a.auditor)}</p><div class="summary-counts">${Object.entries(
        c,
      )
        .map(([k, v]) => `<div>${badge(k)}<strong>${v}</strong></div>`)
        .join(
          "",
        )}</div>${c.pending ? `<div class="notice compact"><div><p>Quedan ${c.pending} controles pendientes. ${annotated.length} contienen anotaciones o fotografías.</p>${annotated.map((i) => `<p>${button("review-control", `${esc(i.sectorName)} · ${esc(i.name)}`, "text-button", `data-id="${i.id}"`)}</p>`).join("")}<p>Revisá su estado; las anotaciones no se convierten automáticamente en irregularidades.</p></div></div><label class="checkbox"><input type="checkbox" id="confirm-pending"> Confirmo expresamente finalizar con ${c.pending} controles pendientes</label>` : ""}${managerHTML(a)}<p>Al confirmar se registra la finalización y la visita aparece en el historial, conservando sus estados.</p><div class="form-footer">${button("close-modal", "Seguir revisando", "secondary")}${button("finish", "Confirmar finalización", "primary", c.pending ? "disabled" : "")}</div>`,
    );
  }

  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "p") {
      const print = $('#modal[open] [data-action="print"]');
      if (print) {
        e.preventDefault();
        if (!print.disabled) print.click();
      }
    }
  });
  document.addEventListener("click", async (e) => {
    const el = e.target.closest("[data-action]");
    if (!el) return;
    const action = el.dataset.action,
      id = el.dataset.id;
    try {
      cloud?.assertAction(action,{id,auditId:el.dataset.audit||(["resume","delete-draft","confirm-delete"].includes(action)?id:activeId)});
      if(action==='account'){$('#sidebar')?.classList.remove('open');cloud?.showAccount();return;}
      if (action === "report-videos") {
        await exportVideos(lastReport || []);
        toast("Videos originales descargados.");
        return;
      }
      if (action.startsWith("video-")) {
        const a = data.audits.find((a) => a.id === el.dataset.audit) || audit();
        const i = a?.items.find((i) => i.id === el.dataset.item),
          v = i?.videos?.find((v) => v.id === id);
        if (!v) throw Error("No se encontró el video.");
        if (action === "video-remove") {
          if (a.status !== "draft")
            throw Error("Los videos finalizados se conservan como evidencia.");
          i.videos = i.videos.filter((v) => v.id !== id);
          touch();
          await saveQueue;
          render();
        } else {
          await shareFiles(
            [new File([videoBlob(v)], v.name, { type: v.type })],
            action === "video-share",
          );
        }
        return;
      }
      if (action === "nav") {
        if (pendingMedia)
          throw Error("Esperá a que termine de guardarse la evidencia.");
        await saveQueue;
        page = el.dataset.page;
        render();
        window.scrollTo(0, 0);
      } else if (action === "menu") $("#sidebar").classList.toggle("open");
      else if (action === "close-modal") closeModal();
      else if (action === "control-equivalence") equivalenceForm();
      else if (action === "toggle-control") {
        collapsedControls.has(id)
          ? collapsedControls.delete(id)
          : collapsedControls.add(id);
        focusedControlId = id;
        render();
      } else if (action === "collapse-all") {
        audit().items.forEach((i) => collapsedControls.add(i.id));
        render();
      } else if (action === "expand-all") {
        collapsedControls.clear();
        render();
      } else if (action === "review-control") {
        closeModal();
        navigateControl(id);
      } else if (action === "mark-observed") {
        audit().items.find((i) => i.id === id).status = "observed";
        touch();
        navigateControl(id);
      } else if (action === "next-pending") {
        const items = audit().items,
          index = items.findIndex((i) => i.id === focusedControlId);
        const ordered = [
          ...items.slice(index + 1),
          ...items.slice(0, index + 1),
        ];
        const next = ordered.find((i) => i.status === "pending");
        if (next) navigateControl(next.id);
        else toast("No quedan controles pendientes.");
      } else if (action === "official-checklist")
        importChecklistPreview(
          OFFICIAL_CATALOG.controls,
          OFFICIAL_CATALOG.sourceFile,
          [
            "Catálogo ficticio de demostración. No contiene el checklist interno ni autorización para uso operativo.",
          ],
        );
      else if (action === "sign-manager") openSignature();
      else if(action === "sign-sector")openSignature(id);
      else if(action === "remove-sector-signature"){audit().sectorSignatures=(audit().sectorSignatures||[]).filter(s=>s.sectorId!==id);touch(true);await saveQueue;render();}
      else if (action === "clear-signature") pad?.clear();
      else if (action === "confirm-signature") {
        const name = $("#signature-name").value.trim();
        if (!name) throw Error("Ingresá el nombre de la persona que firma.");
        if(!signatureTarget || signatureTarget.auditId!==audit()?.id)throw Error('La auditoría cambió. Volvé a abrir la firma.');
        const image = pad.capture(),signature={data:image,name,signedAt:now()};
        if(signatureTarget.sectorId)setSectorSignature(audit(),signatureTarget.sectorId,signature);
        else audit().managerSignature = signature;
        await touch(true);
        closeModal();
        render();
        toast("Firma guardada en la auditoría.");
      } else if (action === "remove-signature") {
        delete audit().managerSignature;
        touch();
        render();
      } else if (action === "report-options") reportOptions(id);
      else if (action === "report-export" || action === "report-share") {
        await cloud?.assertReport(lastReport || []);
        const mode = await exportExcel(
          lastReport,
          action === "report-share",
          data,
        );
        toast(
          mode === "zip"
            ? "Informe y videos originales descargados en un ZIP."
            : mode === "shared"
              ? "Informe compartido con sus evidencias."
              : "Informe descargado.",
        );
      } else if (action === "resume") {
        activeId = id;
        activeSector = null;
        page = "audit";
        render();
      } else if (action === "sector") {
        activeSector = id;
        render();
      } else if (action === "review") await review();
      else if (action === "finish") {
        const a = audit();
        if (a.status !== "draft") return;
        if (validateAudit(a, data).length)
          throw Error(
            "Revisá las observaciones y los antecedentes antes de finalizar.",
          );
        if (counts(a).pending && !$("#confirm-pending")?.checked)
          throw Error(
            "Confirmá expresamente que deseás finalizar con pendientes.",
          );
        if (counts(a).pending)
          a.pendingAcknowledgement = {
            at: now(),
            controlIds: a.items
              .filter((i) => i.status === "pending")
              .map((i) => i.id),
            withEvidenceIds: pendingWithEvidence(a).map((i) => i.id),
          };
        el.disabled = true;
        a.status = "completed";
        a.endTime = new Date().toTimeString().slice(0, 5);
        a.finishedAt = now();
        a.updatedAt = now();
        a.revision++;
        try {
          await save();
        } catch (error) {
          a.status = "draft";
          delete a.endTime;
          delete a.finishedAt;
          el.disabled = false;
          throw error;
        }
        closeModal();
        page = "history";
        filters = {};
        render();
        toast(
          "Auditoría finalizada. El historial se actualizó automáticamente.",
        );
      } else if (action === "delete-draft") {
        modal(
          "Eliminar borrador",
          `<p>Se eliminará este borrador con sus observaciones y fotografías. Esta acción no se puede deshacer.</p>${button("confirm-delete", "Eliminar borrador", "danger", `data-id="${id}"`)}`,
        );
      } else if (action === "confirm-delete") {
        data.audits = data.audits.filter(
          (a) => a.id !== id || a.status !== "draft",
        );
        await save();
        closeModal();
        render();
      } else if (action === "config-tab") {
        configTab = id;
        render();
      } else if (action === "config-add" || action === "config-edit")
        configForm(id);
      else if(action==='config-delete')await confirmCatalogRetirement(id);
      else if(action==='config-confirm-delete'){
        const pending=pendingCatalogRetirement;
        if(!pending||pending.id!==id||pending.collection!==configTab)throw Error('Volvé a verificar el elemento antes de confirmar.');
        el.disabled=true;
        if(cloud){
          const result=await cloud.catalogRetirement({kind:{branches:'branch',sectors:'sector',controls:'control'}[configTab],id,expected_revision:pending.preview.revision,acknowledged_drafts:pending.preview.draft_count});
          if(result.conflict||result.requires_confirmation){await confirmCatalogRetirement(id,result);toast('El estado compartido cambió. Revisá el impacto actualizado y confirmá otra vez.',true);return;}
          data=await readData();
        }else{retireCatalog(data,configTab,id);await save();}
        pendingCatalogRetirement=null;closeModal();render();toast('Elemento eliminado. Sus referencias históricas se conservan.');
      }
      else if (action === "config-toggle") {
        if (configTab !== "branches")
          rememberChecklist(data, "Cambio de estado manual");
        const x = data[configTab].find((x) => x.id === id);
        if(x.deletedAt)throw Error("El elemento está eliminado y no puede reactivarse.");
        x.active = !x.active;
        if (configTab !== "branches") data.checklistVersion++;
        await save();
        render();
      } else if (action === "reorder") {
        const arr = data[configTab].filter(x=>!x.deletedAt).sort((a, b) => a.order - b.order),
          index = arr.findIndex((x) => x.id === id),
          other = index + Number(el.dataset.dir);
        if (arr[other]) {
          rememberChecklist(data, "Cambio de orden manual");
          [arr[index], arr[other]] = [arr[other], arr[index]];
          arr.forEach((x, i) => (x.order = i));
          data.checklistVersion++;
          await save();
          render();
        }
      } else if (action === "extra") {
        modal(
          "Control extraordinario",
          `<form id="extra-form"><label>Sector *<select name="sectorId" required>${data.sectors
            .filter(catalogAvailable)
            .map((s) => option(s.id, s.name))
            .join(
              "",
            )}</select></label><label>Nombre del control *<input name="name" required maxlength="200"></label><p class="muted">Se agrega solo a esta visita y no cambia el checklist general.</p><button class="primary" type="submit">Agregar a la auditoría</button></form>`,
        );
      } else if (action === "point-history") pointHistory(id);
      else if (action === "link-history") {
        const i = audit().items.find((i) => i.id === el.dataset.item);
        const validation = antecedentValidation(
          data,
          audit(),
          i,
          id,
          el.dataset.previousControl,
        );
        if (!validation.valid) throw Error(validation.reason);
        i.relation = "recurrence";
        i.previousId = id;
        i.previousControlId = validation.item.id;
        touch();
        closeModal();
        render();
      } else if (action === "detail")
        detail(data.audits.find((a) => a.id === id));
      else if (action === "resolution" || action === "history-resolution") {
        const a = data.audits.find((a) => a.id === el.dataset.audit),
          i = a.items.find((i) => i.id === id);
        const from = i.resolution;
        i.resolution = from === "solved" ? "pending" : "solved";
        i.resolutionUpdatedAt = now();
        if (i.resolution === "solved") i.resolvedAt = i.resolutionUpdatedAt;
        i.resolutionEvents ??= [];
        i.resolutionEvents.push({
          id: uid(),
          at: i.resolutionUpdatedAt,
          from,
          to: i.resolution,
        });
        a.updatedAt = now();
        a.revision++;
        await save();
        closeModal();
        render();
        if (action === "history-resolution") pointHistory(historySource);
        else detail(a);
      } else if (action === "photo") {
        const p = audit()
          .items.find((i) => i.id === el.dataset.item)
          .photos.find((p) => p.id === id);
        modal(
          "Evidencia fotográfica",
          `<img class="enlarged" src="${p.data}" alt="${esc(p.description || "Evidencia")}"><p>${esc(p.description)}</p>`,
          true,
        );
      } else if (action === "remove-photo") {
        const i = audit().items.find((i) => i.id === el.dataset.item);
        i.photos = i.photos.filter((p) => p.id !== id);
        touch();
        render();
      } else if (action === "dictate")
        dictate(id, el.dataset.target || "general");
      else if (action === "stop-speech") recognition?.stop();
      else if (action === "confirm-speech") {
        const text = $("#speech-text").value.trim();
        recognition?.stop();
        if (text) {
          if (id) collapsedControls.delete(id);
          if (id) {
            const i = audit().items.find((i) => i.id === id);
            i.observation += (i.observation ? " " : "") + text;
          } else {
            const target =
              el.dataset.target === "managerFeedback"
                ? "managerFeedback"
                : "general";
            audit()[target] =
              (audit()[target] || "") + (audit()[target] ? " " : "") + text;
          }
          touch();
        }
        closeModal();
        render();
      } else if (action === "clear-filters") {
        filters = {};
        render();
      } else if (action === "export" || action === "share") {
        readReportFilters();
        const reports = selectedReports();
        await cloud?.assertReport(reports);
        await exportExcel(reports, action === "share", data);
        toast("Informe generado con los filtros seleccionados.");
      } else if (action === "single-export") {
        await cloud?.assertReport(lastReport || selectedReports(id,true));
        await exportExcel(lastReport || selectedReports(id, true), false, data);
      } else if (
        action === "pdf-download" ||
        action === "pdf-share" ||
        action === "print"
      ) {
        const reports = structuredClone(lastReport || []);
        const options = {
          logoUrl: new URL(
            "capo-icon-192-demo4-4d0f2e06.png",
            new URL(import.meta.env.BASE_URL, location.href),
          ).href,
        };
        // Reserve the PDF viewer during the user gesture so Chrome need not allow an async popup.
        const printWindow =
          action === "print" ? window.open("", "_blank") : null;
        if (printWindow) {
          printWindow.document.title = APP_NAME;
          printWindow.document.body.textContent = "Preparando el informe CAPO…";
        }
        el.disabled = true;
        try {
          await cloud?.assertReport(reports);
          if (action === "print" && printWindow) {
            await printReportPdf(reports, options, printWindow);
            toast(
              "Impresión del PDF preparado, sin encabezados de la página web.",
            );
          } else {
            const blob = await reportPdfBlob(reports, options);
            const file = new File(
              [blob],
              APP_NAME + " - Informe - " + localDate() + ".pdf",
              { type: "application/pdf" },
            );
            if (action === "pdf-share") {
              const files = [
                file,
                ...selectedVideos(reports).map(
                  (e) =>
                    new File([videoBlob(e.video)], e.name, {
                      type: e.video.type,
                    }),
                ),
              ];
              const mode = await shareFiles(files, true);
              toast(
                mode === "zip"
                  ? "PDF y videos originales descargados en un ZIP."
                  : mode === "shared"
                    ? "PDF compartido con sus evidencias."
                    : "PDF descargado.",
              );
            } else {
              download(file, file.name);
              toast(
                action === "print"
                  ? "El navegador bloqueó la ventana. Abrí el PDF descargado para imprimirlo."
                  : "PDF generado sin URL ni encabezados del navegador.",
              );
            }
          }
        } catch (error) {
          printWindow?.close();
          throw error;
        } finally {
          el.disabled = false;
        }
      } else if (action === "backup-export") {
        await saveQueue.catch(() => {});
        download(
          new Blob(
            [
              JSON.stringify(
                { format: "capo-backup", version: 1, exportedAt: now(), data },
                null,
                2,
              ),
            ],
            { type: "application/json" },
          ),
          `CAPO-respaldo-${localDate()}.json`,
        );
        toast("Respaldo completo generado. Guardalo en un lugar seguro.");
      } else if (action === "confirm-import") {
        await restorePending();
      } else if (action === "install") {
        if (installEvent) {
          await installEvent.prompt();
          installEvent = null;
        } else
          toast(
            "En Chrome/Edge: menú > Instalar aplicación. En iPhone/iPad: Safari > Compartir > Agregar a inicio. Requiere HTTPS o localhost.",
          );
      } else if (action === "update") {
        el.disabled = true;
        const status = $("#update-status");
        if (status)
          status.textContent = "Comprobando versión, manifiesto e icono…";
        try {
          const result = await checkAppUpdates(
            registration,
            document.querySelector("link[rel=manifest]").href,
          );
          if (result.waiting) showUpdate();
          if (status)
            status.textContent =
              (result.waiting
                ? "Nueva versión lista. Elegí Actualizar ahora o Más tarde. "
                : "No hay una versión nueva lista para activar. ") +
              "Manifiesto e icono definitivo verificados. En Android, revisá «Revisar actualización de la aplicación» en el menú ⋮ si el acceso directo conserva el icono anterior. No se borraron datos.";
        } catch (error) {
          if (status) status.textContent = error.message;
          throw error;
        } finally {
          el.disabled = false;
        }
      } else if (action === "activate-update") {
        await saveQueue;
        if (saveError || saving || pendingMedia)
          throw Error(
            "No se pudo guardar. Exportá un respaldo antes de actualizar.",
          );
        if (registration?.waiting) {
          updateRequested = true;
          registration.waiting.postMessage("ACTIVATE");
        }
      } else if (action === "persistent") {
        const granted = await navigator.storage?.persist?.();
        $("#storage-status").textContent = granted
          ? "Almacenamiento persistente concedido. Seguí realizando respaldos."
          : "El navegador no concedió persistencia. Mantené respaldos externos.";
      }
    } catch (err) {
      el.disabled=false;
      if (err.name !== "AbortError")
        toast(err.message || "Ocurrió un error.", true);
    }
  });
  document.addEventListener("submit", async (e) => {
    if (e.target.closest('#users-root') || e.target.id==='capo-account-password') return;
    e.preventDefault();
    const form = e.target;
    if (form.dataset.busy) return;
    form.dataset.busy = "true";
    const submit = $('button[type="submit"]', form);
    if (submit) submit.disabled = true;
    const f = new FormData(form);
    try {
      cloud?.assertForm(form.id);
      if (form.id === "equivalence-form") {
        await saveQueue;
        const next = linkControls(
          data,
          f.get("secondaryId"),
          f.get("primaryId"),
          {
            confirmed: f.has("confirmed"),
            deactivateSecondary: f.has("deactivateSecondary"),
          },
        );
        const token = await writeData(next, data.token);
        data = { ...next, token };
        closeModal();
        render();
        toast(
          "Equivalencia confirmada. Se conservaron todos los registros históricos.",
        );
      } else if (form.id === "checklist-import-form") {
        await saveQueue;
        const result = applyChecklistImport(data, checklistImport.rows, {
          selected: f.getAll("selected").map(Number),
          strategy: f.get("strategy"),
          sourceFile: checklistImport.sourceFile,
          equivalences: checklistImport.rows.flatMap((r, index) => {
            const candidateId = f.get(`equiv:${index}`);
            if (!candidateId) {
              if (f.has(`confirm-equiv:${index}`))
                throw Error(
                  "Seleccioná el candidato de la equivalencia confirmada.",
                );
              return [];
            }
            if (!f.has(`confirm-equiv:${index}`))
              throw Error("Confirmá manualmente la equivalencia seleccionada.");
            return [
              {
                rowIndex: index,
                candidateId,
                principal: f.get(`principal:${index}`),
                confirmed: true,
                deactivateSecondary: true,
              },
            ];
          }),
        });
        if (!result.changed) {
          closeModal();
          toast("No se realizaron cambios. Las coincidencias se conservaron.");
          return;
        }
        const token = await writeData(result.data, data.token);
        data = { ...result.data, token };
        checklistImport = null;
        closeModal();
        render();
        toast(
          `Checklist importado: ${result.summary.added} nuevos, ${result.summary.updated} actualizados, ${result.summary.skipped} omitidos.`,
        );
      } else if (form.id === "new-audit") {
        const fields = cloud ? authenticatedAuditFields(Object.fromEntries(f),newAuditIdentity) : Object.fromEntries(f);
        fields.auditor = fields.auditor.trim();
        if (!fields.auditor) throw Error("Ingresá el nombre del auditor.");
        const a = createAudit(data, fields);
        if (!a.items.length)
          throw Error(
            "No hay controles activos para esta sucursal. Configurá el checklist antes de iniciar.",
          );
        data.audits.push(a);
        await save();
        activeId = a.id;
        activeSector = null;
        page = "audit";
        render();
      } else if (form.id === "video-limits-form") {
        const seconds = Number(f.get("seconds")),
          megabytes = Number(f.get("megabytes"));
        if (
          !Number.isInteger(seconds) ||
          seconds < 1 ||
          seconds > 300 ||
          !Number.isInteger(megabytes) ||
          megabytes < 1 ||
          megabytes > 100
        )
          throw Error("Usá entre 1 y 300 segundos y entre 1 y 100 MB.");
        data.videoLimits = { seconds, megabytes };
        await save();
        render();
        toast("Límites guardados. Los videos existentes se conservan.");
      } else if (form.id === "config-form") {
        const x = Object.fromEntries(f),
          id = form.dataset.id;
        if(id&&data[configTab].find(x=>x.id===id)?.deletedAt)throw Error("El elemento eliminado no puede editarse.");
        x.name = x.name.trim();
        if (!x.name) throw Error("Ingresá un nombre.");
        if (
          configTab === "branches" &&
          x.code &&
          data.branches.some(
            (b) =>
              b.id !== id &&
              b.code?.toLowerCase() === x.code.trim().toLowerCase(),
          )
        )
          throw Error("Ya existe una sucursal con ese código.");
        if (configTab === "controls") x.branchIds = [...new Set([...f.getAll("branchIds"),...(data.controls.find(c=>c.id===id)?.branchIds||[]).filter(branchId=>data.branches.find(b=>b.id===branchId)?.testData)])];
        if (configTab !== "branches")
          rememberChecklist(data, "Edición manual del checklist");
        if (id)
          Object.assign(
            data[configTab].find((x) => x.id === id),
            x,
          );
        else
          data[configTab].push({
            id: uid(),
            ...x,
            active: true,
            order:
              Math.max(-1, ...data[configTab].map((x) => x.order ?? 0)) + 1,
          });
        if (configTab !== "branches") data.checklistVersion++;
        await save();
        closeModal();
        render();
      } else if (form.id === "extra-form") {
        const sector = data.sectors.find((s) => s.id === f.get("sectorId"));
        if (!catalogAvailable(sector)) throw Error("Elegí un sector activo que no esté eliminado.");
        const name = f.get("name").trim();
        if (!name) throw Error("Ingresá un nombre.");
        audit().items.push({
          id: uid(),
          name,
          sectorId: sector.id,
          sectorName: sector.name,
          description: "Control extraordinario de esta visita",
          status: "pending",
          observation: "",
          photos: [],
          relation: "new",
          previousId: "",
          resolution: "pending",
          claim: "",
          extra: true,
        });
        activeSector = sector.id;
        touch();
        closeModal();
        render();
      } else if (form.id === "filters") {
        readReportFilters();
        render();
      }
    } catch (err) {
      toast(err.message, true);
    } finally {
      delete form.dataset.busy;
      if (submit) submit.disabled = false;
    }
  });
  document.addEventListener("input", (e) => {
    const el = e.target;
    if(el.id==="catalog-search"){catalogFilters[configTab].query=el.value;renderCatalogList();return;}
    if (el.dataset.videoDesc) {
      const i = audit().items.find((i) => i.id === el.dataset.item);
      i.videos.find((v) => v.id === el.dataset.videoDesc).description =
        el.value;
      touch();
      return;
    }
    if (el.id === "checklist-search") {
      const position = el.selectionStart,
        scroll = window.scrollY;
      checklistSearch = el.value;
      render();
      const next = $("#checklist-search");
      next.focus();
      next.setSelectionRange(position, position);
      window.scrollTo(0, scroll);
      return;
    }
    if (el.dataset.auditField) {
      audit()[el.dataset.auditField] = el.value;
      touch();
    } else if (
      el.dataset.itemField &&
      !["SELECT", "radio"].includes(el.tagName) &&
      el.type !== "radio"
    ) {
      const i = audit()?.items.find((i) => i.id === el.dataset.id);
      if (i) {
        i[el.dataset.itemField] = el.value;
        focusedControlId = i.id;
        touch();
        refreshAdvice(i);
      }
    } else if (el.dataset.photoDesc) {
      const i = audit().items.find((i) => i.id === el.dataset.item);
      i.photos.find((p) => p.id === el.dataset.photoDesc).description =
        el.value;
      touch();
    }
  });
  document.addEventListener("change", async (e) => {
    const el = e.target;
    if(el.id==='drafts-archived'||(el.form?.id==='filters'&&el.name==='includeArchived')){if(el.id==='drafts-archived')filters.includeArchived=el.checked;else readReportFilters();render();return;}
    if(el.id==="catalog-state"){catalogFilters[configTab].state=el.value;renderCatalogList();return;}
    try {
      if (el.dataset.videoUpload) {
        const a = audit(),
          i = a.items.find((i) => i.id === el.dataset.videoUpload);
        el.disabled = true;
        pendingMedia++;
        try {
          if (!el.files[0]) return;
          toast("Validando el video y el espacio disponible…");
          const video = await readVideo(el.files[0], videoLimits(data));
          i.videos ??= [];
          i.videos.push(video);
          if (a.managerSignature) delete a.managerSignature;
          invalidateChangedSectorSignatures(a);
          a.updatedAt = now();
          a.revision++;
          await save();
          if (activeId === a.id) render();
          toast(
            "Video original guardado. Realizá un respaldo fuera de este dispositivo.",
          );
        } finally {
          pendingMedia--;
          el.disabled = false;
          el.value = "";
        }
        return;
      }
      if (el.id === "confirm-pending") {
        const finish = $('[data-action="finish"]', $("#modal"));
        if (finish) finish.disabled = !el.checked;
        return;
      }
      if (el.id === "only-pending") {
        onlyPending = el.checked;
        render();
        return;
      }
      if (
        el.dataset.itemField &&
        (el.tagName === "SELECT" || el.type === "radio")
      ) {
        const i = audit().items.find((i) => i.id === el.dataset.id);
        if (el.dataset.itemField === "previousId") {
          const [previousId, previousControlId] = el.value.split("|");
          if (previousId) {
            const valid = antecedentValidation(
              data,
              audit(),
              i,
              previousId,
              previousControlId,
            );
            if (!valid.valid) throw Error(valid.reason);
          }
          i.previousId = previousId || "";
          i.previousControlId = previousControlId || "";
        } else i[el.dataset.itemField] = el.value;
        focusedControlId = i.id;
        if (el.dataset.itemField === "relation" && el.value === "solved")
          i.resolution = "solved";
        touch();
        if (["status", "relation"].includes(el.dataset.itemField)) render();
      } else if (el.id === "checklist-file") {
        const file = el.files[0];
        if (!file) return;
        if (!/\.xlsx$/i.test(file.name) || file.size > 10 * 1024 * 1024)
          throw Error("Elegí un archivo .xlsx de hasta 10 MB.");
        el.disabled = true;
        toast("Leyendo el checklist…");
        const result = await readChecklistExcel(await file.arrayBuffer());
        await saveQueue;
        importChecklistPreview(result.rows, file.name, result.warnings);
        el.value = "";
        el.disabled = false;
      } else if (el.dataset.photoUpload) {
        const a = audit(),
          i = a.items.find((i) => i.id === el.dataset.photoUpload);
        el.disabled = true;
        toast("Comprimiendo y guardando fotografías…");
        for (const file of el.files) {
          const p = await compress(file);
          i.photos.push(p);
          if (a.managerSignature) {
            delete a.managerSignature;
            toast(
              "La firma se quitó porque se agregó una evidencia. Volvé a solicitarla.",
            );
          }
          invalidateChangedSectorSignatures(a);
          a.updatedAt = now();
          a.revision++;
          await save();
        }
        collapsedControls.delete(i.id);
        render();
        toast("Evidencias guardadas.");
      } else if (el.id === "backup-file") {
        if (!el.files[0]) return;
        if (el.files[0].size > 150 * 1024 * 1024)
          toast(
            "Respaldo grande: la lectura puede tardar y necesita memoria suficiente.",
          );
        const b = JSON.parse(await el.files[0].text());
        pendingImport = validateBackup(b);
        await verifyVideoIntegrity(pendingImport);
        let added = 0,
          conflicts = 0;
        for (const k of ["branches", "sectors", "controls", "audits"])
          for (const x of pendingImport[k]) {
            const old = data[k].find((y) => y.id === x.id);
            if (!old) added++;
            else if (JSON.stringify(old) !== JSON.stringify(x)) conflicts++;
          }
        modal(
          "Confirmar restauración",
          `<p>Respaldo validado. ${added} registros nuevos y ${conflicts} registros con diferencias.</p><p>Se conserva lo que solo existe en este dispositivo. Los identificadores evitan duplicados.</p><label>Si un registro existe con diferencias<select id="import-strategy"><option value="keep">Conservar la versión de este dispositivo</option><option value="replace">Reemplazar con la versión del respaldo</option></select></label><p>Antes de restaurar, se descargará una copia del estado actual. Reemplazar puede cambiar registros históricos.</p><div class="form-footer">${button("close-modal", "Cancelar", "secondary")}${button("confirm-import", "Confirmar restauración", "primary")}</div>`,
        );
        el.value = "";
      } else if (el.form?.id === "filters" && el.name === "sector") {
        readReportFilters();
        filters.control = "";
        render();
      }
    } catch (err) {
      toast(err.message, true);
      el.disabled = false;
      el.value = "";
    }
  });
  let pendingImport;
  async function restorePending() {
    if (!pendingImport) return;
    await saveQueue;
    const replace = $("#import-strategy").value === "replace";
    download(
      new Blob(
        [
          JSON.stringify({
            format: "capo-backup",
            version: 1,
            exportedAt: now(),
            data,
          }),
        ],
        { type: "application/json" },
      ),
      `CAPO-antes-de-restaurar-${Date.now()}.json`,
    );
    const merged = structuredClone(data);
    if (pendingImport.videoLimits && (replace || !merged.videoLimits))
      merged.videoLimits = structuredClone(pendingImport.videoLimits);
    for (const k of ["branches", "sectors", "controls", "audits"])
      for (const x of pendingImport[k]) {
        const index = merged[k].findIndex((y) => y.id === x.id);
        if (index < 0) merged[k].push(x);
        else if (replace) merged[k][index] = x;
      }
    merged.checklistVersion =
      Math.max(data.checklistVersion, pendingImport.checklistVersion) + 1;
    merged.checklistRevisions = [...(data.checklistRevisions ?? [])];
    for (const r of pendingImport.checklistRevisions ?? [])
      if (
        !merged.checklistRevisions.some(
          (old) => JSON.stringify(old) === JSON.stringify(r),
        )
      )
        merged.checklistRevisions.push(r);
    merged.controlLinks = structuredClone(data.controlLinks ?? []);
    for (const link of pendingImport.controlLinks ?? []) {
      const index = merged.controlLinks.findIndex(
        (l) => l.secondaryId === link.secondaryId,
      );
      if (index < 0) merged.controlLinks.push(link);
      else if (replace) merged.controlLinks[index] = link;
    }
    validateControlLinks(merged);
    validateBackup({ format: "capo-backup", version: 1, data: merged });
    const token = await writeData(merged, data.token);
    data = { ...merged, token };
    pendingImport = null;
    closeModal();
    render();
    toast("Respaldo restaurado sin duplicar identificadores.");
  }
  function updateConnection() {
    if(cloud){cloud.updateConnection();return;}
    const el = $(".connection");
    if (el) {
      el.className = `connection ${navigator.onLine ? "" : "offline"}`;
      el.innerHTML = `${icon(navigator.onLine ? "wifi" : "wifi-off")}${navigator.onLine ? "Red disponible · internet no verificado" : "Sin red detectada"}`;
      decorate();
    }
  }
  window.addEventListener("online", updateConnection);
  window.addEventListener("offline", updateConnection);
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    installEvent = e;
  });
  window.addEventListener("beforeunload", (e) => {
    if (saving || saveError || pendingMedia) {
      e.preventDefault();
      e.returnValue = "";
    }
  });
  $("#modal").addEventListener("cancel", stopRecognition);
  window.addEventListener("hashchange", () => {
    const route = location.hash.slice(1);
    if (routes.some((r) => r[0] === route)) {
      page = route;
      render();
    }
  });
  render();
  cloud?.attach({navigate:async(target)=>{await saveQueue;page=target;render();},flush:async()=>{await saveQueue;if(pendingMedia || saving || saveError)throw Error('Esperá a que terminen de guardarse los cambios y evidencias.');},refresh:async()=>{
    // Keep the editor/form object stable while the user signs, types or saves.
    // Realtime still updates the store and panel; revoked access is handled by
    // the engine's authorization lock, independently of this UI refresh.
    if(page==='users'&&cloud.profile.role!=='admin'){page='home';render();return;}
    const queue = saveQueue, visible = data;
    await queue;
    const filterFocus=()=>['history','reports'].includes(page)&&document.activeElement?.form?.id==='filters';
    const editing = () => ['audit','users'].includes(page) || document.getElementById('modal').open ||
      (document.activeElement?.matches('input,textarea,select')&&!filterFocus());
    if (pendingMedia || saving || editing() || saveQueue !== queue || data !== visible) return;
    const fresh = await readData();
    if (pendingMedia || saving || editing() || saveQueue !== queue || data !== visible) return;
    const focused=filterFocus()?document.activeElement:null;
    const filterBuffer=focused?[...focused.form.elements].filter(e=>e.name).map(e=>({name:e.name,value:e.value,checked:e.checked})):null;
    const selection=focused&&typeof focused.selectionStart==='number'?[focused.selectionStart,focused.selectionEnd]:null;
    data=fresh;
    const menuOpen = document.getElementById('sidebar')?.classList.contains('open');
    render();
    if (menuOpen) document.getElementById('sidebar')?.classList.add('open');
    if(filterBuffer){const form=document.getElementById('filters');for(const old of filterBuffer){const field=form?.elements.namedItem(old.name);if(!field)continue;if(field.type==='checkbox')field.checked=old.checked;else if(field.tagName!=='SELECT'||[...field.options].some(o=>o.value===old.value))field.value=old.value;}const field=form?.elements.namedItem(focused.name);field?.focus({preventScroll:true});if(selection&&field?.setSelectionRange)field.setSelectionRange(...selection);}
  }});
  function showUpdate() {
    const banner = document.getElementById("update-banner");
    banner.hidden = false;
  }
  document.getElementById("update-later").onclick = () => {
    document.getElementById("update-banner").hidden = true;
  };
  document.getElementById("update-now").onclick = async () => {
    try {
      await saveQueue;
      if (saveError || saving || pendingMedia)
        throw Error(
          "No se pudo guardar. Exportá un respaldo antes de actualizar.",
        );
      if (registration?.waiting) {
        updateRequested = true;
        registration.waiting.postMessage("ACTIVATE");
      }
    } catch (error) {
      toast(error.message, true);
    }
  };
  if (import.meta.env.PROD && "serviceWorker" in navigator) {
    try {
      let reloading = false;
      let hadController = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.addEventListener("controllerchange", async () => {
        if (!hadController) {
          hadController = true;
          return;
        }
        if (reloading) return;
        try {
          await saveQueue;
          if (saveError || saving || pendingMedia) {
            toast(
              "Guardado pendiente. Exportá un respaldo antes de recargar.",
              true,
            );
            return;
          }
          if (updateRequested || navigator.serviceWorker.controller) {
            reloading = true;
            location.reload();
          }
        } catch {
          toast(
            "No se pudo guardar. Exportá un respaldo antes de recargar.",
            true,
          );
        }
      });
      registration = await navigator.serviceWorker.register(
        import.meta.env.BASE_URL + "sw.js",
        { updateViaCache: "none" },
      );
      if (registration.waiting) showUpdate();
      registration.addEventListener("updatefound", () => {
        const worker = registration.installing;
        worker?.addEventListener("statechange", () => {
          if (
            worker.state === "installed" &&
            navigator.serviceWorker.controller
          )
            showUpdate();
        });
      });
      const check = () => registration.update().catch(() => {});
      setInterval(check, 60000);
      window.addEventListener("online", check);
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") check();
      });
      check();
    } catch {
      toast(
        "No se pudo activar el modo offline. Revisá la conexión y recargá.",
        true,
      );
    }
  }
}
boot().catch(() => {
  document.getElementById("app").innerHTML =
    '<main><h1>No se pudo abrir el almacenamiento local</h1><p>Revisá los permisos y el espacio disponible. No borres los datos si tenés información guardada.</p><button onclick="location.reload()">Reintentar</button></main>';
});
