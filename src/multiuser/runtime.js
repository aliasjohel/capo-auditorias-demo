import { APP_NAME } from '../branding.js';
import {catalogRetirement} from './catalog.js';
import {assertReportVisible} from '../archive-visibility.js';
import {
  PROJECT_REF,
  PROJECT_URL,
  dataOf,
  migrationPreview,
  applyMigration,
  keyOf,
} from "./model.js";
import {
  authClient,
  signIn,
  newPassword,
  consumeAuthLink,
  offlineSession,
} from "./auth.js";
import { AccountStore } from "./local.js";
import { SupabaseRemote, SyncEngine } from "./sync.js";
import { useAccountStore } from "../db.js";
import { validateBackup } from "../domain.js";
import { verifyVideoIntegrity } from "../video.js";
import { download } from "../export.js";
import { validateRecovery } from "./recovery.js";
import { CANDIDATE_RELEASE } from './release.js';
import {mountUsers} from './users.js';
import {settleAccount} from './account.js';
import {conflictPresentation} from './conflicts.js';
import {canEditOwnedAudit} from './permissions.js';
import {recoverableAudits} from './rejected.js';
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const labels = {
  checking: "Verificando conexión",
  synced: "Sincronizado",
  syncing: "Sincronizando",
  pending: "Pendiente de sincronización",
  offline: "Sin conexión",
  error: "Error de sincronización",
  conflict: "Conflicto de edición",
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export async function enterWorkspace() {
  const root = document.getElementById("app");
  const config = {
    projectRef: PROJECT_REF,
    url: PROJECT_URL,
    publishableKey: import.meta.env.VITE_CAPO_PUBLISHABLE_KEY,
  };
  if (!config.publishableKey) {
    root.innerHTML =
      '<main class="card padded auth-card"><h1>CAPO Auditorías</h1><p>Configuración de acceso pendiente. La versión multiusuario todavía no está habilitada.</p><p>Los datos de la versión local se conservan separados. No se envía información al servidor.</p></main>';
    await new Promise(() => {});
  }
  let workspaceUser=null,sessionChanged=null;
  const initialLink = location.href;
  const initialUrl = new URL(initialLink);
  const fragment = new URLSearchParams(initialUrl.hash.slice(1));
  const implicitLink = ["invite", "recovery"].includes(fragment.get("type")) &&
    !!fragment.get("access_token") && !!fragment.get("refresh_token");
  const cachedSession = !navigator.onLine ? offlineSession(localStorage) : null;
  const client = authClient(config, { detectSessionInUrl: !implicitLink, expectedUser:()=>workspaceUser }),
    remote = new SupabaseRemote(client);
  const redirect = new URL("./", location.href).href;
  // Default Supabase emails return an implicit session. Invitation links also
  // need the password form, even though their event is SIGNED_IN.
  let recovery = false;
  let linkNotice = fragment.has("error") || initialUrl.searchParams.has("error")
    ? "El enlace venció o ya fue utilizado. Solicitá uno nuevo." : "";
  client.auth.onAuthStateChange((event,session) => {
    if (event === "PASSWORD_RECOVERY") recovery = true;
    if(workspaceUser && (event==='SIGNED_OUT' || (session?.user?.id && session.user.id!==workspaceUser)))sessionChanged?.();
  });
  try {
    if (implicitLink) {
      // Invites from the default mailer use implicit tokens even when the app
      // uses PKCE for recovery. setSession verifies the identity with Auth.
      history.replaceState({}, "", redirect);
      const { data, error } = await client.auth.setSession({
        access_token: fragment.get("access_token"),
        refresh_token: fragment.get("refresh_token"),
      });
      if (error || !data.session) throw Error("El enlace venció o ya fue utilizado. Solicitá uno nuevo.");
      recovery = true;
    } else if (fragment.has("token_hash") || initialUrl.searchParams.has("token_hash")) {
      history.replaceState({}, "", redirect);
      recovery = await consumeAuthLink(client, initialLink);
    }
  } catch (error) {
    linkNotice = error.message;
  }
  const session =
    cachedSession ||
    (await Promise.race([
      client.auth.getSession().then((r) => r.data.session),
      wait(8000).then(() => null),
    ]));
  if (recovery || linkNotice) history.replaceState({}, "", redirect);
  let current = session;
  if (!current)
    current = await new Promise((resolve) => {
      root.innerHTML = `<main class="card padded auth-card"><img width="80" src="${import.meta.env.BASE_URL}capo-icon-192-demo4-4d0f2e06.png" alt="CAPO"><h1>CAPO Auditorías</h1><p>Acceso exclusivo para cuentas autorizadas.</p><form id="capo-login"><label>Correo electrónico<input name="email" type="email" autocomplete="username" required></label><label>Contraseña<input name="password" type="password" autocomplete="current-password"></label><button class="primary" type="submit">Iniciar sesión</button><p class="password-help">Si olvidaste tu contraseña, contactá al administrador</p><p role="status" id="auth-status"></p></form></main>`;
      const form = document.getElementById("capo-login"),
        status = document.getElementById("auth-status");
      status.textContent = linkNotice;
      form.onsubmit = async (e) => {
        e.preventDefault();
        const submit = form.querySelector("[type=submit]");
        submit.disabled = true;
        try {
          current = await signIn(client, form.email.value, form.password.value);
          resolve(current);
        } catch (err) {
          status.textContent = err.message;
        } finally {
          submit.disabled = false;
        }
      };

    });
  workspaceUser=current.user.id;remote.expectedUser=workspaceUser;
  let temporaryState = null;
  if (navigator.onLine) {
    const check = await client.rpc('capo_access_state');
    if (check.error) {
      root.innerHTML='<main class="card padded auth-card"><h1>No se pudo verificar el acceso a CAPO</h1><p>Revisá la conexión o consultá al administrador. Los datos locales se conservan.</p><button id="access-retry">Reintentar</button><button id="access-logout">Cambiar cuenta</button></main>';
      root.querySelector('#access-retry').onclick=()=>location.reload();
      root.querySelector('#access-logout').onclick=async()=>{await client.auth.signOut({scope:'local'});location.reload();};
      await new Promise(()=>{});
    }
    temporaryState = check.data;
  }
  if (temporaryState?.expired) {
    root.innerHTML='<main class="card padded auth-card"><h1>Contraseña temporal vencida</h1><p>Solicitá una nueva al administrador. No se habilita el acceso a los datos.</p><button id="expired-logout">Volver al acceso</button></main>';
    root.querySelector('button').onclick=async()=>{await client.auth.signOut({scope:'local'});location.reload();};
    await new Promise(()=>{});
  }
  if (temporaryState?.required || recovery || new URL(location.href).searchParams.get("reset") === "1") {
    await new Promise((resolve) => {
      root.innerHTML =
        '<main class="card padded auth-card"><h1>Establecer contraseña</h1><form id="capo-password"><label>Contraseña nueva<input name="password" type="password" minlength="6" maxlength="128" autocomplete="new-password" required></label><button class="primary">Guardar contraseña</button><button type="button" id="password-logout" class="secondary">Volver al acceso</button><p role="status"></p></form></main>';
      const f = document.getElementById("capo-password");
      f.querySelector('#password-logout').onclick=async()=>{await client.auth.signOut({scope:'local'});location.reload();};
      f.onsubmit = async (e) => {
        e.preventDefault();
        const submit=f.querySelector('button.primary');submit.disabled=true;
        try {
          if (temporaryState?.required) {
            const result=await client.functions.invoke('capo-admin',{body:{action:'complete-password',password:f.password.value}});
            if(result.error||!result.data?.ok) {
              let detail='No se pudo confirmar el cambio de contraseña.';
              if(result.error?.context)try{detail=(await result.error.context.json()).error||detail;}catch{}
              throw Error(detail);
            }
            current = await signIn(client, current.user.email, f.password.value);
          } else await newPassword(client, f.password.value);
          history.replaceState({}, "", redirect);
          resolve();
        } catch (err) {
          f.querySelector("[role=status]").textContent = err.message;
        } finally { submit.disabled=false; }
      };
    });
  }
  // Session identities only choose a namespace. Online authorization always uses
  // getUser + the database membership; JWT user_metadata is never trusted.
  const store = new AccountStore(PROJECT_REF, current.user.id, null);
  if (navigator.onLine) {
    try {
      store.profile = await remote.profile();
      await store.mutate((v) => {
        v.profile = store.profile;
        v.lastAuthorizedAt = Date.now();
      });
    } catch {
      root.innerHTML =
        '<main class="card padded auth-card"><h1>Acceso no autorizado</h1><p>La cuenta está desactivada, no tiene permisos o no se pudo verificar su acceso. Los cambios locales se conservan.</p><button id="capo-change-account">Cambiar cuenta</button></main>';
      document.getElementById("capo-change-account").onclick = async () => {
        await client.auth.signOut({ scope: "local" });
        location.reload();
      };
      await new Promise(() => {});
    }
  } else {
    const cached = await store.get();
    if (
      !cached.profile?.active ||
      Date.now() - (cached.lastAuthorizedAt || 0) > 8 * 60 * 60 * 1000
    )
      throw Error(
        "Conectate para verificar la cuenta antes de trabajar offline.",
      );
    store.profile = cached.profile;
  }
  useAccountStore(store);
  const panel = document.createElement("section");
  panel.id = "capo-cloud";
  panel.className = "cloud-panel";
  document.body.append(panel);
  let hooks = {},
    busy = false,
    usage = null,
    notice = "",
    status = {
      state: navigator.onLine ? "checking" : "offline",
      pending: (await store.get()).pending.length,
      conflicts: 0,
    };
  const engine = new SyncEngine(store, remote, {
    onStatus: (s) => {
      status = s;
      renderPanel();
      if (s.code === "CAPO_UNAUTHORIZED") {
        engine.stopped = true;
        clearInterval(engine.interval);
        engine.unsubscribe?.();
        store.lock();
        document.getElementById("modal").close();
        root.innerHTML =
          '<main class="auth-card card padded"><h1>Verificación de acceso necesaria</h1><p>La sesión venció o la cuenta ya no está autorizada. Los cambios pendientes permanecen guardados por cuenta.</p><button id="capo-reconnect">Volver a verificar</button></main>';
        document.getElementById("capo-reconnect").onclick = () =>
          location.reload();
      }
    },
    onData: async () => {
      usage = await remote.usage();
      if (!busy) await hooks.refresh?.();
    },
  });
  sessionChanged=()=>{
    if(busy)return;
    engine.stopped=true;root.inert=true;
    queueMicrotask(async()=>{
      await engine.stop();
      try{await hooks.flush?.();}catch{}
      store.lock();panel.remove();document.getElementById('modal').close();
      root.innerHTML='<main class="card padded auth-card"><h1>La sesión cambió en otra ventana</h1><p>Los datos y cambios pendientes de la cuenta anterior se conservan separados. Volvé a abrir CAPO para verificar la cuenta conectada.</p><button id="account-verify">Verificar cuenta</button></main>';
      root.inert=false;root.querySelector('button').onclick=()=>location.reload();
    });
  };
  async function accountTransition(operation) {
    if(busy)return;
    busy=true;root.inert=true;
    const progress=document.getElementById('cloud-message');if(progress)progress.textContent='Comprobando guardado y sincronización…';
    try {
      await settleAccount({flush:hooks.flush,engine,store});
      await operation();
      store.lock();useAccountStore(null);
      root.innerHTML='';panel.remove();document.getElementById('modal').close();
      location.reload();
    } catch(error) {
      busy=false;root.inert=false;
      notice=error.message||'No se completó la operación. La cuenta y sus datos se conservan.';
      const message=document.getElementById('cloud-message');if(message)message.textContent=notice;
      renderPanel();
      if(!store.locked&&engine.stopped){engine.stopped=false;engine.start();}
    }
  }
  async function logout() {
    await accountTransition(async()=>{
      const result=await client.auth.signOut({scope:'local'});
      if(result.error)throw Error('No se pudo confirmar el cierre de sesión. Revisá la conexión y reintentá.');
    });
  }
  function showAccount() {
    const d=dialog('Mi cuenta',`<dl><dt>Nombre</dt><dd>${esc(store.profile.display_name)}</dd><dt>Correo</dt><dd>${esc(current.user.email)}</dd><dt>Rol</dt><dd>${esc({admin:'Administrador',auditor:'Auditor',direction:'Dirección'}[store.profile.role])}</dd></dl><p>Antes de cerrar sesión o cambiar la contraseña se comprueba que no queden cambios ni conflictos pendientes de sincronización. Los datos locales permanecen separados por cuenta.</p><button id="account-logout" class="secondary">Cerrar sesión</button><hr><h3>Cambiar contraseña</h3><form id="capo-account-password"><label>Contraseña actual<input name="currentPassword" type="password" autocomplete="current-password" maxlength="1024" required></label><label>Contraseña nueva<input name="newPassword" type="password" minlength="6" maxlength="128" autocomplete="new-password" required></label><label>Repetir contraseña nueva<input name="confirmation" type="password" minlength="6" maxlength="128" autocomplete="new-password" required></label><button class="primary" type="submit">Cambiar contraseña</button></form>`);
    d.querySelector('#account-logout').onclick=logout;
    const form=d.querySelector('form');
    form.onsubmit=async event=>{
      event.preventDefault();if(busy)return;
      if(form.elements.newPassword.value!==form.elements.confirmation.value){d.querySelector('#cloud-message').textContent='Las contraseñas nuevas no coinciden.';return;}
      if(!navigator.onLine){d.querySelector('#cloud-message').textContent='Conectate a CAPO para cambiar la contraseña.';return;}
      const currentPassword=form.elements.currentPassword.value,password=form.elements.newPassword.value;
      const button=form.querySelector('[type=submit]');button.disabled=true;
      await accountTransition(async()=>{
        const result=await client.functions.invoke('capo-admin',{body:{action:'change-password',current_password:currentPassword,password}});
        if(result.error||!result.data?.ok){
          let message='No se confirmó el cambio de contraseña.';
          if(result.error?.context)try{message=(await result.error.context.json()).error||message;}catch{}
          throw Error(message);
        }
        form.reset();
        current=await signIn(client,current.user.email,password);
      });
      button.disabled=false;
    };
  }
  function renderPanel() {
    connectionDisplay();
    const expanded = panel.querySelector("details")?.open || false;
    panel.innerHTML = `<details><summary>${esc(labels[status.state])} · ${status.pending} pendiente(s)${status.conflicts ? ` · ${status.conflicts} conflicto(s)` : ""}</summary><p>${esc(store.profile.display_name)} · ${esc({ admin: "Administrador", auditor: "Auditor", direction: "Dirección" }[store.profile.role])}</p><p>${esc(status.error || notice)}</p><p>El cierre de sesión exige sincronizar los cambios y resolver los conflictos pendientes. Los datos locales se conservan por cuenta. Offline: solo información autorizada previamente, durante un máximo de 8 horas desde su verificación.</p><button id="capo-retry" class="secondary">Reintentar sincronización</button> <button id="capo-conflicts" class="secondary">Revisar conflictos</button> <button id="capo-logout" class="secondary">Cerrar sesión</button>${store.profile.role === "admin" ? '<button id="capo-users" class="secondary">Administrar usuarios</button> <button id="capo-migrate" class="secondary">Migrar respaldo local</button> <button id="capo-remote-backup" class="secondary">Exportar respaldo remoto</button>' : ""}</details>`;
    panel.querySelector("#capo-retry").onclick = () => engine.run();
    panel.querySelector("details").open = expanded;
    const recoverButton = document.createElement("button");
    recoverButton.className = "secondary";
    recoverButton.textContent = "Recuperar cambios pendientes";
    recoverButton.onclick = showRecovery;
    panel.querySelector("details").append(recoverButton);
    if (usage) {
      const summary = document.createElement("p");
      summary.textContent = `Evidencias CAPO: ${(usage.storageBytes / 1024 ** 2).toFixed(1)} MB de referencia gratuita de 1024 MB · ${usage.storageObjects} archivos. Tablas CAPO: ${(usage.recordsBytes / 1024 ** 2).toFixed(1)} MB. No incluye tráfico ni el resto del consumo del proyecto.`;
      if (
        usage.storageBytes > 0.8 * 1024 ** 3 ||
        usage.recordsBytes > 0.8 * 500 * 1024 ** 2
      )
        summary.textContent +=
          " Advertencia: consumo próximo al límite gratuito. No se contrata capacidad automáticamente.";
      panel.querySelector("details").append(summary);
    }
    panel.querySelector("#capo-logout").onclick = logout;
    panel.querySelector("#capo-conflicts").onclick = showConflicts;
    panel.querySelector("#capo-users")?.addEventListener("click", users);
    panel.querySelector("#capo-migrate")?.addEventListener("click", migrate);
    panel
      .querySelector("#capo-remote-backup")
      ?.addEventListener("click", backupRemote);
  }
  function dialog(title, html) {
    const d = document.getElementById("modal");
    d.innerHTML = `<div class="modal-body"><h2>${esc(title)}</h2>${html}<button class="secondary" id="capo-modal-close">Cerrar</button><p role="status" id="cloud-message"></p></div>`;
    d.querySelector("#capo-modal-close").onclick = () => d.close();
    if (!d.open) d.showModal();
    return d;
  }
  async function recoveryDownload() {
    await hooks.flush?.();
    const archive = await store.recovery();
    download(
      new Blob([JSON.stringify(archive, null, 2)], {
        type: "application/json",
      }),
      "CAPO-recuperacion-cuenta.json",
    );
  }
  async function showRecovery() {
    const retained=recoverableAudits(await store.get());
    const d = dialog(
      "Recuperación de cambios pendientes",
      `<p>Esta copia conserva la cola de envío, los conflictos, sus versiones y las evidencias originales de tu cuenta. No contiene contraseñas ni tokens de acceso. Puede ocupar mucho espacio: guardala protegida fuera del navegador.</p><button class="primary" id="capo-recovery-export">Descargar copia de recuperación</button><hr><p>Restaurá únicamente una copia del mismo proyecto y cuenta. Se verifica su integridad; los cambios se sincronizarán cuando haya conexión y autorización, manteniendo la detección de conflictos. Antes se descarga una copia del estado actual.</p><input type="file" id="capo-recovery-file" accept="application/json"><button class="secondary" id="capo-recovery-import">Validar y restaurar</button>`,
    );
    if(retained.length){
      const section=document.createElement('section');section.className='card padded';
      section.innerHTML=`<h3>Auditorías conservadas por permisos</h3><p>Verificá los permisos con conexión y reintentá la auditoría que corresponda. Se descarga una copia antes de reponerla en la cola. Si el servidor tiene cambios, se conservarán ambas versiones para revisar el conflicto.</p>${retained.map(r=>{const p=(r.related?.at(-1)||r.operation).payload;return `<article><p>${esc(p.date||'')} · ${esc(p.responsible||'Sin responsable indicado')} · ${esc(r.operation.branch_id)} · ${p.managerSignature?1:0} firma del encargado · ${p.sectorSignatures?.length||0} firma(s) del auditor</p><button class="secondary" data-retry-audit="${esc(r.operation.operation_id)}">Reintentar auditoría conservada</button></article>`;}).join('')}`;
      d.querySelector('.modal-body').insertBefore(section,d.querySelector('#capo-modal-close'));
      section.querySelectorAll('[data-retry-audit]').forEach(button=>button.onclick=async()=>{
        button.disabled=true;
        try{
          if(!navigator.onLine)throw Error('Conectate para verificar los permisos antes de recuperar.');
          await hooks.flush?.();await engine.run();await recoveryDownload();
          await store.retryRejectedAudit(button.dataset.retryAudit);await engine.run();
          // An open editor deliberately holds its original view during sync.
          // Reopen the workspace so that view cannot mask a recovered signature
          // or later write its stale, unsigned copy over the recovered record.
          await engine.stop();location.reload();
        }catch(e){d.querySelector('#cloud-message').textContent=e.message;button.disabled=false;}
      });
    }
    d.querySelector("#capo-recovery-export").onclick = async () => {
      try {
        await recoveryDownload();
        d.querySelector("#cloud-message").textContent =
          "Copia de recuperación descargada.";
      } catch (e) {
        d.querySelector("#cloud-message").textContent = e.message;
      }
    };
    d.querySelector("#capo-recovery-import").onclick = async (e) => {
      const file = d.querySelector("#capo-recovery-file").files[0];
      if (!file) {
        d.querySelector("#cloud-message").textContent =
          "Seleccioná una copia de recuperación.";
        return;
      }
      const button = e.currentTarget;
      button.disabled = true;
      let stopped = false;
      try {
        const archive = JSON.parse(await file.text());
        await validateRecovery(archive, PROJECT_REF, current.user.id);
        if (
          !confirm(
            "¿Confirmás recuperar la cola de esta cuenta? No se eliminan datos ni se cambian permisos. Las operaciones se volverán a verificar en el servidor.",
          )
        )
          return;
        await hooks.flush?.();
        await engine.stop();
        stopped = true;
        await recoveryDownload();
        await store.restoreRecovery(archive);
        location.reload();
      } catch (err) {
        d.querySelector("#cloud-message").textContent = err.message;
        if (stopped) {
          engine.stopped = false;
          engine.start();
        }
      } finally {
        button.disabled = false;
      }
    };
  }
  async function showConflicts() {
    const value = await store.get(),
      presentations = new Map(value.conflicts.map(c=>[c.operation.operation_id,conflictPresentation(c,store.profile,store.user)])),
      d = dialog(
        "Conflictos de edición",
        `<p>Descargá primero una copia de ambas versiones. Elegir una versión es una decisión explícita; las dos también se guardan en el archivo de recuperación local.</p>${value.resolutions?.some(r=>r.choice==='rejected')?`<section class="card padded"><h3>Operaciones rechazadas</h3><p>Se separaron de la cola para permitir continuar con los cambios válidos. Sus originales y motivos siguen en la copia de recuperación.</p>${value.resolutions.filter(r=>r.choice==='rejected').map(r=>`<p>${esc(r.reason||'Permiso rechazado')}</p>`).join('')}<button id="rejected-recovery" class="secondary">Abrir recuperación</button></section>`:''}${value.conflicts.map(c=>{const p=presentations.get(c.operation.operation_id);return `<article class="card padded"><h3>${esc(p.title)}</h3><p>${esc(p.local)}</p><p>${esc(p.shared)}</p>${p.explanation?`<p>${esc(p.explanation)}</p>`:""}<p>${esc(c.at)}</p><button data-copy="${c.operation.operation_id}">Descargar ambas versiones</button> ${p.allowLocal?`<button data-choice="local" data-op="${c.operation.operation_id}">${esc(p.localLabel)}</button>`:""} <button data-choice="remote" data-op="${c.operation.operation_id}">Conservar versión compartida</button></article>`;}).join("") || "<p>No hay conflictos pendientes.</p>"}`,
      );
    d.querySelector('#rejected-recovery')?.addEventListener('click',showRecovery);
    d.querySelectorAll("[data-copy]").forEach(
      (b) =>
        (b.onclick = () =>
          download(
            new Blob(
              [
                JSON.stringify(
                  value.conflicts.find(
                    (c) => c.operation.operation_id === b.dataset.copy,
                  ),
                  null,
                  2,
                ),
              ],
              { type: "application/json" },
            ),
            "CAPO-conflicto.json",
          )),
    );
    d.querySelectorAll("[data-choice]").forEach(
      (b) =>
        (b.onclick = async () => {
          if (
            !confirm(
              presentations.get(b.dataset.op).confirmation(b.dataset.choice),
            )
          )
            return;
          await hooks.flush?.();
          // Keep a fresh complete copy, including any later queued edits,
          // before the explicit choice changes this account's local queue.
          await recoveryDownload();
          await engine.stop();
          await store.resolve(b.dataset.op, b.dataset.choice);
          location.reload();
        }),
    );
  }
  async function users() { if(store.profile.role==='admin') await hooks.navigate?.('users'); }
  async function adminRequest(body) {
    if(store.profile.role!=='admin'||!navigator.onLine)throw Error('Gestión de usuarios requiere Administrador y conexión con CAPO.');
    const result=await client.functions.invoke('capo-admin',{body});
    if(result.error||result.data?.error){
      let message=result.data?.error||'No se confirmó la operación con CAPO.';
      if(result.error?.context)try{message=(await result.error.context.json()).error||message;}catch{}
      throw Error(message);
    }
    return result.data;
  }
  function connectionDisplay(){
    const header=document.querySelector('.connection');if(!header)return;
    const text=!navigator.onLine?'Sin conexión · guardado local':status.state==='syncing'?'Sincronizando con CAPO…':status.state==='error'?'No se pudo verificar CAPO · cambios locales conservados':status.state==='synced'?'Conectado a CAPO · sincronizado':status.state==='conflict'?'Conectado a CAPO · conflicto pendiente':['offline','checking'].includes(status.state)?'Conexión pendiente de verificar':'Conectado a CAPO · cambios pendientes';
    header.classList.toggle('offline',!navigator.onLine||status.state==='error');header.textContent=text;
  }
  async function migrate() {
    const d = dialog(
      "Migración controlada",
      `<p>No se cargan automáticamente datos locales. Seleccioná un respaldo autorizado y después cada registro. No se reemplazan identificadores existentes.</p><input type="file" accept="application/json" id="capo-migration-file"><div id="capo-migration-preview"></div>`,
    );
    d.querySelector("input").onchange = async (e) => {
      try {
        const file = e.target.files[0];
        if (!file) return;
        const backup = JSON.parse(await file.text()),
          source = validateBackup(backup),
          target = await store.read();
        await verifyVideoIntegrity(source);
        const preview = migrationPreview(source, target),
          dest = d.querySelector("#capo-migration-preview");
        const previewText = (value) =>
          JSON.stringify(
            value,
            (key, v) => (key === "data" ? "[archivo original incluido]" : v),
            2,
          );
        dest.innerHTML = `<form><p>Nada se selecciona automáticamente. Un registro con diferencias solo se reemplaza si lo seleccionás expresamente; antes se descarga una copia del estado actual.</p>${preview.map((r) => `<label><input type="checkbox" name="selected" value="${keyOf(r)}" ${r.duplicate ? "disabled" : ""}>${esc(r.kind === "config" ? "Configuración y equivalencias" : r.kind)} · ${esc(r.payload.name || r.payload.branch?.name || r.payload.date || "Registro")} ${r.duplicate ? "(idéntico: no se duplica)" : r.conflict ? "(diferencias: revisar antes de reemplazar)" : ""}</label>${r.conflict ? `<details><summary>Comparar versiones</summary><h3>Actual</h3><pre>${esc(previewText(r.previous))}</pre><h3>Respaldo</h3><pre>${esc(previewText(r.payload))}</pre></details>` : ""}`).join("")}<label><input name="confirmed" type="checkbox" required>Confirmo que estos datos están autorizados, no son ejercicios ficticios y quiero importar o reemplazar solo la selección marcada.</label><button class="primary">Importar selección</button></form>`;
        dest.querySelector("form").onsubmit = async (event) => {
          event.preventDefault();
          try {
            await hooks.flush?.();
            const f = new FormData(event.target),
              latest = await store.read(),
              next = applyMigration(
                latest,
                preview,
                f.getAll("selected"),
                f.has("confirmed"),
              );
            validateBackup({ format: "capo-backup", version: 1, data: next });
            download(
              new Blob(
                [
                  JSON.stringify(
                    { format: "capo-backup", version: 1, data: latest },
                    null,
                    2,
                  ),
                ],
                { type: "application/json" },
              ),
              "CAPO-respaldo-antes-de-migrar.json",
            );
            await store.write(next, latest.token);
            d.close();
            await hooks.refresh?.();
          } catch (err) {
            d.querySelector("#cloud-message").textContent = err.message;
          }
        };
      } catch (err) {
        d.querySelector("#cloud-message").textContent = err.message;
      }
    };
  }
  async function backupRemote() {
    try {
      notice = "Preparando copia independiente del servidor…";
      renderPanel();
      const snapshot = await client.rpc("capo_snapshot");
      if (snapshot.error) throw snapshot.error;
      const records = await Promise.all(
        snapshot.data.records.map((r) => remote.hydrate(r)),
      );
      download(
        new Blob(
          [
            JSON.stringify(
              {
                format: "capo-backup",
                version: 1,
                exportedAt: snapshot.data.exportedAt,
                data: dataOf(records),
                accessArchive: {
                  members: snapshot.data.members,
                  access: snapshot.data.access,
                  activity: snapshot.data.activity,
                },
              },
              null,
              2,
            ),
          ],
          { type: "application/json" },
        ),
        "CAPO-respaldo-remoto.json",
      );
      notice =
        "Respaldo descargado con los originales. Guardalo fuera del navegador, con acceso protegido.";
    } catch (e) {
      notice = e.message;
    }
    renderPanel();
  }
  renderPanel();
  return {
    store,
    updateConnection: connectionDisplay,
    catalogRetirement(request){return catalogRetirement({client,store,engine,flush:()=>hooks.flush?.(),online:navigator.onLine},request);},
    async mountUsers(root) {
      if(store.profile.role!=='admin')return;
      await hooks.flush?.();
      await engine.run();
      await mountUsers(root,{request:adminRequest,currentUser:current.user.id,branches:(await store.read()).branches});
    },
    showAccount,
    get profile() {
      return store.profile;
    },
    reportData(audits) {
      return store.profile.role === "admin"
        ? audits
        : audits.filter((a) =>
            store.profile.branches.some(
              (b) => b.branch_id === a.branchId && b.can_report,
            ),
          );
    },
    async assertReport(audits) {
      if (this.reportData(audits).length !== audits.length)
        throw Error("El informe incluye sucursales sin permiso de emisión.");
      if (navigator.onLine) {
        const hidden=await client.rpc('capo_hidden_test_records');
        if(hidden.error)throw Error('No se pudo verificar el archivo de pruebas antes de emitir el informe. Reintentá con conexión.');
        assertReportVisible(audits,hidden.data);
        const result = await client.rpc("capo_check_report", {
          ids: audits.map((a) => a.id),
        });
        if (result.error)
          throw Error(
            "El servidor no autorizó el informe. Volvé a verificar tus permisos.",
          );
      }else assertReportVisible(audits,Object.values((await store.get()).base).filter(r=>r.test_data));
    },
    canEditAudit(id){
      const base=store.cachedBase?.['audit:'+id],pending=store.cachedPending?.find(p=>p.kind==='audit'&&p.id===id);
      const owner=base?.created_by||(pending?.expected_revision===0?store.user:null);
      return canEditOwnedAudit(store.profile,store.user,base||pending,owner);
    },
    canAuditBranch(id){return store.profile.active&&(store.profile.role==='admin'||(store.profile.role==='auditor'&&store.profile.branches?.some(b=>b.branch_id===id&&b.can_audit)));},
    assertAction(action,{auditId}={}) {
      if(['delete-draft','confirm-delete'].includes(action)&&store.profile.role!=='admin')throw Error('Solo un Administrador puede eliminar auditorías.');
      const mutations=new Set(['resume','review','finish','extra','sign-sector','confirm-sector-signature','remove-sector-signature','sign-manager','confirm-signature','resolution','history-resolution','dictate','confirm-speech','remove-photo','video-remove','link-history']);
      if(mutations.has(action)&&auditId&&!this.canEditAudit(auditId))throw Error('No tenés permiso para modificar esta auditoría. Podés consultarla desde el detalle.');
      const view = new Set([
        "nav",
        "account",
        "menu",
        "close-modal",
        "detail",
        "photo",
        "point-history",
        "link-history",
        "report-options",
        "report-export",
        "report-share",
        "report-videos",
        "clear-filters",
        "export",
        "share",
        "single-export",
        "pdf-download",
        "pdf-share",
        "print",
        "backup-export",
        "install",
        "update",
        "activate-update",
        "persistent",
        "video-play",
        "video-download",
        "video-share",
      ]);
      if (store.profile.role === "direction" && !view.has(action))
        throw Error("Dirección tiene acceso de solo lectura.");
      if (
        store.profile.role !== "admin" &&
        (action.startsWith("config-") ||
          [
            "reorder",
            "official-checklist",
            "control-equivalence",
            "confirm-import",
          ].includes(action))
      )
        throw Error("Esta operación requiere administración.");
    },
    assertForm(id) {
      if (
        ![
          "new-audit",
          "config-form",
          "video-limits-form",
          "equivalence-form",
          "checklist-import-form",
          "extra-form",
        ].includes(id)
      )
        return;
      if (
        store.profile.role === "direction" ||
        (store.profile.role !== "admin" &&
          [
            "config-form",
            "video-limits-form",
            "equivalence-form",
            "checklist-import-form",
          ].includes(id))
      )
        throw Error("No tenés permiso para realizar esta operación.");
    },
    engine,
    attach(value) {
      hooks = value;
      engine.start();
    },
    decorate() {
      connectionDisplay();
      for(const node of document.querySelectorAll("#main .eyebrow"))if(node.textContent==='ADMINISTRACIÓN LOCAL')node.textContent='ADMINISTRACIÓN DE CAPO';
      for(const p of document.querySelectorAll("#main p")){
        if(/Modo local sin autenticación/.test(p.textContent))p.textContent='Administración protegida por autenticación, rol y permisos de servidor. Solo Administradores gestionan catálogos y usuarios.';
        if(/los datos se guardan solo en este dispositivo/i.test(p.textContent))p.textContent='Los cambios se guardan en este dispositivo y se sincronizan con CAPO cuando hay conexión y permisos. Conservá respaldos externos.';
      }
      const banner = document.querySelector(".demo-banner");
      if (banner)
        banner.textContent =
          "CAPO Auditorías · Acceso exclusivo para personal autorizado.";
      const foot = document.querySelector("footer span");
      if (foot)
        foot.textContent =
          `${APP_NAME} · Guardado local por cuenta y sincronización autorizada`;
      if(foot){foot.dataset.release=CANDIDATE_RELEASE;foot.dataset.candidate='true';}
      const profile = document.querySelector(".profile");
      if (profile)
        profile.innerHTML = `<div>${esc(store.profile.display_name)}<small>${esc({admin:'Administrador',auditor:'Auditor',direction:'Dirección'}[store.profile.role])}${store.profile.role !== 'admin' ? ' · Configuración: solo Administrador' : ''}</small></div>`;
      const local = document.querySelector(".local-mode");
      if (local) local.textContent = "Espacio de CAPO · Cuenta individual";
      if (store.profile.role !== "admin")
        document
          .querySelectorAll("[data-page=settings],[data-page=users]")
          .forEach((b) => (b.hidden = true));
      if (store.profile.role === "direction")
        document
          .querySelectorAll("[data-page=new],[data-page=drafts]")
          .forEach((b) => (b.hidden = true));
      // Backups remain local; migration has its own explicit selection flow.
      const restore = document.getElementById("backup-file");
      if (restore) {
        restore.disabled = true;
        restore
          .closest("label")
          ?.setAttribute(
            "title",
            "Usá Migrar respaldo local para seleccionar cada registro.",
          );
      }
      if (store.profile.role !== "admin") {
        const limits = document.getElementById("video-limits-form");
        if (limits) limits.hidden = true;
      }
      const videoSize = document.querySelector(
        "#video-limits-form [name=megabytes]",
      );
      if (videoSize) {
        videoSize.max = "20";
        videoSize.title =
          "Máximo de 20 MB por evidencia, sin contratar espacio adicional.";
      }
      if (document.getElementById("update-status")) {
        for (const p of document.querySelectorAll("#main p"))
          if (
            /Sincronización remota: no configurada|sin respaldo remoto|segunda etapa|no se envían|no se envía/i.test(
              p.textContent,
            )
          )
            p.textContent =
              "Sincronización por cuenta y sucursal. Consultá su estado y los cambios pendientes en el panel de sincronización. La sincronización no reemplaza los respaldos externos.";
      }
    },
  };
}
