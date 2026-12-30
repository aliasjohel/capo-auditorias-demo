import {catalogAvailable} from '../catalog.js';
import {filterUsers} from "./user-filter.js";
const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const roles = {
  admin: "Administrador",
  auditor: "Auditor",
  direction: "Dirección",
};
export async function mountUsers(root, { request, currentUser, branches }) {
  let users = [], query="", state="active";
  root.innerHTML = `<div class="page-heading"><div><div class="eyebrow">ADMINISTRACIÓN DE CAPO</div><h1>Gestión de usuarios</h1><p>Altas privadas, roles y permisos por sucursal. Las operaciones se confirman en el servidor. Para recuperar el acceso, usá Restablecer contraseña junto a la persona.</p></div><div class="heading-actions"><button id="user-create" class="primary">Crear usuario</button><button id="user-refresh" class="secondary">Actualizar lista</button></div></div><section class="card padded user-filters"><label>Buscar usuarios<input id="user-search" type="search" autocomplete="off" aria-label="Buscar por nombre, apellido o correo" placeholder="Nombre, apellido o correo"></label><label>Estado<select id="user-state" aria-label="Estado de usuarios"><option value="active">Activos</option><option value="inactive">Desactivados</option><option value="deleted">Eliminados</option><option value="all">Todos</option></select></label><p id="user-result-count" role="status"></p></section><p role="status" id="users-message"></p><section class="card padded" id="user-editor" hidden></section><section class="card padded" id="users-list">Consultando usuarios…</section>`;
  const message = root.querySelector("#users-message"),
    editor = root.querySelector("#user-editor");
  async function refresh() {
    try {
      const result = await request({ action: "list" });
      users = result.users;
      renderList();
      message.textContent = "Lista verificada por Supabase. Usá Actualizar lista para consultar cambios recientes.";
    } catch (e) {
      message.textContent = e.message;
      root.querySelector("#users-list").textContent =
        "No se pudo verificar la lista de usuarios. Reintentá con conexión.";
    }
  }
  function secret(value, email, expires) {
    const d = document.createElement("dialog");
    d.className = "user-secret";
    d.innerHTML = `<div class="modal-body"><h2>Contraseña temporal</h2><p>${esc(email)}</p><p>Se muestra una sola vez y vence en 24 horas. Entregala por un canal privado. Vence el ${esc(new Date(expires).toLocaleString())}. La persona deberá cambiarla antes de acceder a los datos.</p><label>Contraseña temporal<input type="password" readonly autocomplete="off" aria-label="Contraseña temporal"></label><label><input type="checkbox" id="show-temporary"> Mostrar contraseña</label><div class="form-footer"><button id="copy-temporary" class="secondary">Copiar contraseña</button><button id="close-temporary" class="primary">Ya la guardé de forma privada</button></div><p role="status"></p></div>`;
    const input = d.querySelector("input[type=password]");
    input.value = value;
    value = "";
    d.querySelector("#show-temporary").onchange = (e) => {
      input.type = e.target.checked ? "text" : "password";
    };
    d.querySelector("#copy-temporary").onclick = async () => {
      try {
        await navigator.clipboard.writeText(input.value);
        d.querySelector("[role=status]").textContent =
          "Copiada. Eliminá luego la copia del portapapeles.";
      } catch {
        d.querySelector("[role=status]").textContent =
          "No se pudo copiar. Podés mostrarla y copiarla manualmente.";
      }
    };
    d.querySelector("#close-temporary").onclick = () => d.close();
    d.onclose = () => {
      input.value = "";
      d.remove();
    };
    document.body.append(d);
    d.showModal();
  }
  function userActions(u){
    if(u.id===currentUser)return '<span>Tu cuenta: cambiá la contraseña desde Mi cuenta. No se permite eliminarla.</span>';
    if(u.deleted_at)return `<span>Identidad histórica conservada</span>${u.auth_blocked===false?`<button class="secondary" data-user-delete="${u.id}">Completar revocación</button>`:''}`;
    return `<button class="secondary" data-user-edit="${u.id}">Editar usuario</button><button class="secondary" data-user-reset="${u.id}" ${!u.active?'disabled title="Cuenta desactivada: usá Reactivar usuario antes de restablecer"':''}>Restablecer contraseña</button><button class="secondary" data-user-toggle="${u.id}">${u.active?'Desactivar usuario':'Reactivar usuario'}</button><button class="secondary danger-text" data-user-delete="${u.id}">Eliminar usuario</button>`;
  }
  function renderList() {
    const visible=filterUsers(users,query,state);
    root.querySelector("#user-result-count").textContent=`${visible.length} usuario(s) · ${users.length} en total`;
    root.querySelector("#users-list").innerHTML =
      `<div class="table-scroll"><table><thead><tr><th>Nombre y apellido</th><th>Correo</th><th>Rol</th><th>Sucursales</th><th>Estado</th><th>Último acceso</th><th>Acciones</th></tr></thead><tbody>${visible.map((u) => `<tr><td data-label="Nombre y apellido">${esc(u.display_name)}</td><td data-label="Correo">${esc(u.email)}</td><td data-label="Rol">${roles[u.role]}</td><td data-label="Sucursales">${u.role === "admin" ? "Todas (Administrador)" : u.all_branches ? `Todas las sucursales activas<small>Consulta${u.role==='auditor'&&u.all_can_audit?' · Auditorías propias':''}${u.all_can_report?' · Informes':''}</small>` : esc(u.branches.filter(p=>!branches.find(b=>b.id===p.branch_id)?.testData).map((p) => branches.find((b) => b.id === p.branch_id)?.name || "Sucursal archivada").join(", ") || "Sin sucursales asignadas")}</td><td data-label="Estado">${esc(u.status)}${u.temporary_required ? `<small class="temporary-expiry">Vencimiento: ${esc(new Date(u.temporary_expires_at).toLocaleString())}</small>` : ""}</td><td data-label="Último acceso">${u.last_sign_in_at ? esc(new Date(u.last_sign_in_at).toLocaleString()) : "Sin acceso registrado"}</td><td data-label="Acciones" class="user-actions">${userActions(u)}</td></tr>`).join("")}</tbody></table></div>`;
    root
      .querySelectorAll("[data-user-edit]")
      .forEach(
        (b) =>
          (b.onclick = () =>
            edit(users.find((u) => u.id === b.dataset.userEdit))),
      );
    bindStatusButtons();
    root.querySelectorAll('[data-user-delete]').forEach(button=>button.onclick=async()=>{
      const u=users.find(u=>u.id===button.dataset.userDelete);
      if(!confirm(`¿Eliminar a ${u.display_name} (${u.email})? Se revocará el acceso y pasará a Eliminados. Sus auditorías, firmas, evidencias e identidad histórica se conservan.`))return;
      button.disabled=true;
      try{
        await request({action:'delete',target:u.id});
        if(editor.dataset.userId===u.id){editor.hidden=true;editor.innerHTML='';}
        await refresh();message.textContent='Usuario eliminado. El acceso se revocó y su historial se conserva. Podés consultarlo con el filtro Eliminados.';
      }catch(e){await refresh();message.textContent=e.message;}
    });
    root.querySelectorAll("[data-user-reset]").forEach(
      (b) =>
        (b.onclick = async () => {
          const u = users.find((u) => u.id === b.dataset.userReset);
          b.disabled = true;
          try {
            const result = await request({
              action: "reset-password",
              target: u.id,
            });
            secret(
              result.temporary_password,
              u.email,
              result.temporary_expires_at,
            );
            await refresh();
            message.textContent = "Contraseña restablecida. La anterior y las sesiones previas quedaron invalidadas. Entregá la nueva temporal por un canal privado; vence en 24 horas. Podés restablecerla otra vez aunque todavía esté vigente.";
          } catch (e) {
            message.textContent = e.message;
            b.disabled = false;
          }
        }),
    );
  }
  function bindStatusButtons() {
    root.querySelectorAll('[data-user-toggle]').forEach(b=>b.onclick=async()=>{
      const u=users.find(u=>u.id===b.dataset.userToggle);
      if(u.active&&!confirm(`¿Desactivar a ${u.display_name}? Se cerrarán sus sesiones. Sus permisos y auditorías se conservan.`))return;
      b.disabled=true;
      try{
        await request({action:'set-active',target:u.id,active:!u.active});
        await refresh();message.textContent=u.active?'Usuario desactivado. Se revocaron sus sesiones y se conservaron sus datos.':'Usuario reactivado. Sus permisos se conservaron; puede ingresar con su contraseña vigente o podés restablecerla.';
      }catch(e){message.textContent=e.message;b.disabled=false;}
    });
  }
  function edit(user) {
    editor.dataset.userId=user?.id||"";
    editor.hidden = false;
    editor.innerHTML = `<h2>${user ? "Editar usuario" : "Crear usuario"}</h2><form id="user-management-form"><div class="form-grid"><label>Nombre<input name="first_name" maxlength="80" required value="${esc(user?.first_name)}" autocomplete="off"></label><label>Apellido<input name="last_name" maxlength="80" required value="${esc(user?.last_name)}" autocomplete="off"></label><label>Correo electrónico<input name="email" type="email" maxlength="254" required value="${esc(user?.email)}" ${user ? "readonly" : ""} autocomplete="off"></label><label>Rol<select name="role" aria-label="Rol">${Object.entries(
      roles,
    )
      .map(
        ([key, label]) =>
          `<option value="${key}" ${key === (user?.role || "auditor") ? "selected" : ""}>${label}</option>`,
      )
      .join(
        "",
      )}</select></label></div><label class="checkbox"><input name="active" type="checkbox" ${!user || user.active ? "checked" : ""}> Usuario activo</label><p id="role-description"></p><fieldset id="branch-permissions"><legend>Permisos por sucursal</legend><label class="checkbox"><input type="checkbox" id="all-branches" name="all_branches" ${user?.all_branches?"checked":""}> Acceso a todas las sucursales</label><p>Incluye automáticamente las nuevas sucursales activas. Desactivá esta opción para usar las asignaciones individuales conservadas.</p><fieldset id="global-permissions"><legend>Permisos para todas las sucursales activas</legend><p>Consulta habilitada al activar el acceso general.</p><label class="checkbox"><input type="checkbox" name="all_can_audit" ${user?.all_can_audit?"checked":""}> Realizar auditorías en todas las sucursales</label><label class="checkbox"><input type="checkbox" name="all_can_report" ${user?.all_can_report?"checked":""}> Emitir informes de todas las sucursales</label></fieldset><fieldset id="individual-permissions"><legend>Asignaciones individuales</legend>${branches.filter(catalogAvailable)
      .map((b) => {
        const p = user?.branches.find((p) => p.branch_id === b.id);
        return `<fieldset><legend>${esc(b.name)}</legend><label class="checkbox"><input type="checkbox" name="branch" value="${b.id}" ${p ? "checked" : ""}> Consultar sucursal</label><label class="checkbox"><input type="checkbox" name="audit:${b.id}" ${p?.can_audit ? "checked" : ""}> Realizar auditorías</label><label class="checkbox"><input type="checkbox" name="report:${b.id}" ${p?.can_report ? "checked" : ""}> Emitir informes</label></fieldset>`;
      })
      .join(
        "",
      )}</fieldset></fieldset><p>${user ? "Los cambios de rol y permisos se comprueban en el servidor." : "El alta es privada y manual mientras no haya SMTP. Se generará una contraseña temporal con cambio obligatorio; no se enviará ningún correo."}</p><div class="form-footer"><button type="button" id="user-cancel" class="secondary">Cancelar</button><button class="primary" type="submit">${user ? "Guardar usuario" : "Crear usuario y contraseña temporal"}</button></div><p role="status" id="user-form-message"></p></form>`;
    const form = editor.querySelector("form");
    const role = () => {
      const admin = form.elements.role.value === 'admin', direction = form.elements.role.value === 'direction';
      form.querySelector('#branch-permissions').disabled = admin;
      form.querySelector('#role-description').textContent = admin
        ? 'Administrador puede gestionar usuarios y todas las sucursales.'
        : direction ? 'Dirección consulta información y emite los informes autorizados; no edita auditorías.'
        : 'Auditor trabaja en sus propias auditorías de las sucursales habilitadas.';
      const all=form.elements.all_branches.checked;
      form.querySelector('#global-permissions').disabled=!all;
      form.querySelector('#individual-permissions').disabled=all;
      for(const input of form.querySelectorAll('[name^="audit:"],[name="all_can_audit"]'))input.disabled=direction;
    };
    form.elements.role.onchange=role;
    form.elements.all_branches.onchange=role;
    role();
    form.querySelector("#user-cancel").onclick = () => {
      editor.hidden = true;
      editor.innerHTML = "";
    };
    form.onsubmit = async (e) => {
      e.preventDefault();
      const submit = form.querySelector("[type=submit]");
      submit.disabled = true;
      const data = new FormData(form),
        payload = {
          action: user ? "update" : "create",
          target: user?.id || null,
          first_name: data.get("first_name"),
          last_name: data.get("last_name"),
          email: data.get("email"),
          role: data.get("role"),
          active: data.has("active"),
          all_branches: form.elements.all_branches.checked,
          all_can_audit: data.get('role')==='auditor' && form.elements.all_can_audit.checked,
          all_can_report: form.elements.all_can_report.checked,
          branches: [...(user?.branches||[]).filter(p=>!branches.some(b=>b.id===p.branch_id&&catalogAvailable(b))),...[...form.querySelectorAll('[name="branch"]')].filter(b=>b.checked)
            .map(({value:branch_id}) => ({
              branch_id,
              can_audit:
                data.get("role") === "auditor" &&
                form.elements["audit:" + branch_id].checked,
              can_report: form.elements["report:" + branch_id].checked,
            }))],
        };
      try {
        const result = await request(payload);
        editor.hidden = true;
        editor.innerHTML = "";
        await refresh();
        if (result.temporary_password)
          secret(
            result.temporary_password,
            payload.email,
            result.temporary_expires_at,
          );
      } catch (error) {
        form.querySelector("#user-form-message").textContent = error.message;
        submit.disabled = false;
      }
    };
    editor.scrollIntoView({ block: "start" });
  }
  root.querySelector('#user-search').oninput=event=>{query=event.target.value;renderList();};
  root.querySelector('#user-state').onchange=event=>{state=event.target.value;renderList();};
  root.querySelector("#user-create").onclick = () => edit(null);
  root.querySelector("#user-refresh").onclick = refresh;
  await refresh();
}
