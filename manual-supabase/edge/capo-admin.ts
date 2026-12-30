// Generado desde el handler probado. Solo CAPO. No contiene secretos.
import {createClient} from 'npm:@supabase/supabase-js@2.120.0';
const PROJECT_URL='https://pvbrrjaceohzievqhqjp.supabase.co';
function makeAdminHandler({ getEnv, createClient }) {
  return async (req) => {
    const allowed = getEnv("CAPO_ALLOWED_ORIGIN");
    const origin = req.headers.get("origin");
    const headers = {
      "Access-Control-Allow-Origin": allowed || "null",
      "Access-Control-Allow-Headers":
        "authorization, apikey, content-type, x-client-info",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      Vary: "Origin",
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    };
    const response = (status, body) =>
      new Response(JSON.stringify(body), { status, headers });
    if (!allowed || origin !== allowed)
      return response(403, { error: "Origen no autorizado" });
    if (req.method === "OPTIONS")
      return new Response(null, { status: 204, headers });
    if (req.method !== "POST")
      return response(405, { error: "Método no admitido" });
    if (getEnv("SUPABASE_URL") !== PROJECT_URL)
      return response(503, { error: "Identidad del proyecto incorrecta" });
    let appUrl;
    try {
      appUrl = new URL(getEnv("CAPO_APP_URL"));
      if (
        appUrl.origin !== allowed ||
        appUrl.username ||
        appUrl.password ||
        appUrl.search ||
        appUrl.hash ||
        !appUrl.pathname.endsWith("/") ||
        !(
          appUrl.protocol === "https:" ||
          (appUrl.protocol === "http:" &&
            ["localhost", "127.0.0.1"].includes(appUrl.hostname))
        )
      )
        throw Error();
    } catch {
      return response(503, { error: "URL de retorno de CAPO inválida" });
    }
    const authorization = req.headers.get("Authorization") || "";
    if (!authorization.startsWith("Bearer "))
      return response(401, { error: "Sesión requerida" });
    const key =
      getEnv("SUPABASE_PUBLISHABLE_KEY") || getEnv("SUPABASE_ANON_KEY");
    const caller = createClient(PROJECT_URL, key, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: identity, error: identityError } =
      await caller.auth.getUser();
    if (identityError || !identity.user)
      return response(401, { error: "Sesión inválida" });
    let body;
    try {
      body = await req.json();
    } catch {
      return response(400, { error: "Solicitud inválida" });
    }
    const server = createClient(
      PROJECT_URL,
      getEnv("SUPABASE_SERVICE_ROLE_KEY"),
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const digest = async (password) =>
      [
        ...new Uint8Array(
          await crypto.subtle.digest(
            "SHA-256",
            new TextEncoder().encode(password),
          ),
        ),
      ]
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    const credential = async (target, operation, extra = {}) =>
      server.rpc("capo_credential_control", {
        target,
        operation,
        operator: identity.user.id,
        ...extra,
      });
    if (body.action === "change-password") {
      const state = await caller.rpc("capo_access_state");
      if (state.error || state.data?.required)
        return response(403, {
          error: "Volvé a verificar el acceso de la cuenta.",
        });
      if (
        typeof body.current_password !== "string" ||
        !body.current_password ||
        body.current_password.length > 1024 ||
        typeof body.password !== "string" ||
        body.password.length < 6 ||
        body.password.length > 128 ||
        body.password === body.current_password
      )
        return response(400, {
          error:
            "Usá una contraseña nueva de 6 a 128 caracteres, diferente de la actual.",
        });
      const proof = createClient(PROJECT_URL, key, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const verified = await proof.auth.signInWithPassword({
        email: identity.user.email,
        password: body.current_password,
      });
      if (verified.error || verified.data.user?.id !== identity.user.id)
        return response(403, { error: "La contraseña actual no es correcta." });
      const fresh = await caller.rpc("capo_access_state");
      if (fresh.error || fresh.data?.required) {
        await proof.auth.signOut({ scope: "local" });
        return response(403, {
          error: "El acceso cambió. Volvé a verificar la cuenta.",
        });
      }
      const changed = await server.auth.admin.updateUserById(identity.user.id, {
        password: body.password,
      });
      if (changed.error) {
        await proof.auth.signOut({ scope: "local" });
        return response(502, {
          error: "No se pudo confirmar el cambio de contraseña.",
        });
      }
      return response(200, { ok: true, reauthenticate: true });
    }
    if (body.action === "complete-password") {
      const state = await caller.rpc("capo_access_state");
      if (state.error || !state.data?.required || state.data.expired)
        return response(403, {
          error:
            "El acceso temporal venció o no está autorizado. Consultá al administrador.",
        });
      if (
        typeof body.password !== "string" ||
        body.password.length < 6 ||
        body.password.length > 128
      )
        return response(400, {
          error: "Usá una contraseña nueva de 6 a 128 caracteres.",
        });
      const stored = await credential(identity.user.id, "state"),
        hash = await digest(body.password);
      if (stored.error || stored.data?.fingerprint === hash)
        return response(400, {
          error: "La contraseña nueva debe ser diferente de la temporal.",
        });
      const updated = await server.auth.admin.updateUserById(identity.user.id, {
        password: body.password,
      });
      if (updated.error)
        return response(502, {
          error: "No se pudo establecer la contraseña nueva.",
        });
      const completed = await credential(identity.user.id, "complete", {
        fingerprint: hash,
        expected_version: state.data.version,
        keep_session: state.data.session_id,
      });
      if (completed.error)
        return response(409, {
          error:
            "El acceso cambió durante la operación. Volvé a verificar la cuenta.",
        });
      return response(200, { ok: true, reauthenticate: true });
    }
    const { data: member, error: memberError } = await caller
      .from("capo_members")
      .select("role,active")
      .eq("user_id", identity.user.id)
      .single();
    if (memberError || member?.role !== "admin" || !member.active)
      return response(403, { error: "Administración no autorizada" });
    if (body.action) {
      try {
        const readAll = async (table) => {
          const rows = [];
          for (let offset = 0; ; offset += 200) {
            const result = await caller
              .from(table)
              .select("*")
              .order(table === "capo_members" ? "user_id" : "branch_id")
              .range(offset, offset + 199);
            if (result.error) throw Error();
            rows.push(...result.data);
            if (result.data.length < 200) break;
          }
          return rows;
        };
        if (body.action === "list") {
          const [members, access, credentials] = await Promise.all([
            readAll("capo_members"),
            readAll("capo_branch_access"),
            credential(null, "inventory"),
          ]);
          if (credentials.error) throw Error();
          const users = [];
          for (const m of members) {
            const found = await server.auth.admin.getUserById(m.user_id);
            if (found.error || !found.data.user) throw Error();
            const u = found.data.user,
              t = credentials.data.find((t) => t.user_id === m.user_id);
            const parts = m.display_name.trim().split(/\s+/);
            users.push({
              id: m.user_id,
              first_name: u.user_metadata?.first_name || parts.shift() || "",
              last_name: u.user_metadata?.last_name || parts.join(" "),
              display_name: m.display_name,
              email: u.email,
              role: m.role,
              active: m.active,
              deleted_at: m.deleted_at || null,
              auth_blocked: !!u.banned_until && new Date(u.banned_until).getTime()>Date.now(),
              all_branches: !!m.all_branches,
              all_can_audit: !!m.all_can_audit,
              all_can_report: !!m.all_can_report,
              branches: access.filter((a) => a.user_id === m.user_id),
              temporary_required: !!t?.required,
              temporary_expires_at: t?.expires_at,
              last_sign_in_at: u.last_sign_in_at || null,
              status: m.deleted_at ? 'Eliminado' : !m.active
                ? "Inactivo"
                : u.banned_until &&
                    new Date(u.banned_until).getTime() > Date.now()
                  ? "Bloqueado en Auth"
                  : t?.required
                    ? new Date(t.expires_at).getTime() <= Date.now()
                      ? "Temporal vencida"
                      : "Cambio de contraseña pendiente"
                    : "Activo",
            });
          }
          return response(200, { users });
        }
        if (
          !["create", "update", "reset-password", "set-active", "delete"].includes(
            body.action,
          )
        )
          return response(400, { error: "Operación no admitida" });
        if (body.target === identity.user.id)
          return response(403, {
            error:
              "No se modifican permisos ni credenciales propios desde administración.",
          });
        const uuid =
          /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
        if (body.action !== "create" && !uuid.test(body.target || ""))
          return response(400, { error: "Cuenta inválida" });
        let target = body.target;
        if (target) {
          const row = await caller
            .from("capo_members")
            .select("*")
            .eq("user_id", target)
            .single();
          if (row.error || !row.data)
            return response(404, {
              error: "La cuenta no pertenece al personal de CAPO.",
            });
          if(row.data.deleted_at && body.action!=='delete')return response(409,{error:'La cuenta está eliminada. Su identidad e historial se conservan; no se puede editar, reactivar ni restablecer.'});
          if (body.action === "reset-password" && !row.data.active)
            return response(400, {
              error:
                "Cuenta desactivada. Activala con Reactivar usuario antes de restablecer la contraseña.",
            });
        }
        if(body.action==='delete'){
          const removed=await caller.rpc('capo_delete_member',{target});
          if(removed.error)return response(403,{error:'No se pudo eliminar el usuario. No podés eliminar tu propia cuenta ni dejar el sistema sin administradores activos.'});
          const blocked=await server.auth.admin.updateUserById(target,{ban_duration:'876000h'});
          if(blocked.error)return response(502,{error:'La cuenta quedó eliminada en CAPO y sus sesiones se revocaron. Falta confirmar el bloqueo Auth: usá Eliminados y Completar revocación. Su historial se conserva.'});
          return response(200,{ok:true,deleted:true});
        }
        if (body.action === "set-active") {
          if (typeof body.active !== "boolean")
            return response(400, { error: "Estado de usuario inválido." });
          const changed = await caller.rpc("capo_set_member_active", {
            target,
            enabled: body.active,
          });
          if (changed.error)
            return response(403, {
              error:
                "No se confirmó el cambio de estado. Actualizá la lista y verificá tus permisos.",
            });
          const auth = await server.auth.admin.updateUserById(target, {
            ban_duration: body.active ? "none" : "876000h",
          });
          if (auth.error)
            return response(502, {
              error:
                "El estado de CAPO se guardó, pero falta confirmar el acceso en Auth. Actualizá la lista y repetí la operación; los datos se conservan.",
            });
          return response(200, { ok: true, active: body.active });
        }
        if (body.action !== "reset-password") {
          if (['all_branches','all_can_audit','all_can_report'].some(k=>body[k]!==undefined && typeof body[k]!=='boolean') ||
            (body.all_branches!==undefined && ['all_can_audit','all_can_report'].some(k=>typeof body[k]!=='boolean')))
            return response(400,{error:'Alcance de sucursales inválido.'});
          if (
            !["admin", "auditor", "direction"].includes(body.role) ||
            typeof body.active !== "boolean" ||
            typeof body.first_name !== "string" ||
            !body.first_name.trim() ||
            body.first_name.length > 80 ||
            typeof body.last_name !== "string" ||
            !body.last_name.trim() ||
            body.last_name.length > 80 ||
            !Array.isArray(body.branches) ||
            body.branches.length > 500
          )
            return response(400, {
              error: "Completá nombre, apellido, rol y permisos válidos.",
            });
          if (
            body.branches.some(
              (b) =>
                !uuid.test(b.branch_id || "") ||
                typeof b.can_audit !== "boolean" ||
                typeof b.can_report !== "boolean",
            ) ||
            new Set(body.branches.map((b) => b.branch_id)).size !==
              body.branches.length
          )
            return response(400, {
              error: "Permisos de sucursales inválidos.",
            });
          for (const b of body.branches) {
            const known = await caller
              .from("capo_records")
              .select("id")
              .eq("kind", "branch")
              .eq("id", b.branch_id)
              .eq("deleted", false)
              .single();
            if (known.error || !known.data)
              return response(400, { error: "Sucursal no disponible." });
          }
        }
        let temporaryPassword = null,
          temporaryExpires = null;
        if (body.action === "create" || body.action === "reset-password") {
          const authorizationState = await caller.rpc("capo_access_state");
          if (authorizationState.error || authorizationState.data?.required)
            return response(403, { error: "Administración no autorizada." });
          temporaryPassword = [...crypto.getRandomValues(new Uint8Array(24))]
            .map((v) => v.toString(16).padStart(2, "0"))
            .join("");
          if (body.action === "create") {
            if (
              typeof body.email !== "string" ||
              body.email.length > 254 ||
              !/^\S+@[^\s@]+\.[^\s@]+$/.test(body.email)
            )
              return response(400, { error: "Correo inválido." });
            if(/@[^@]*\.test$/i.test(body.email.trim()))return response(400,{code:'test_identity_blocked',error:'No se permiten cuentas ficticias .test en el entorno utilizado por Alejandro. Las pruebas automáticas deben usar un entorno aislado.'});
            const made = await server.auth.admin.createUser({
              email: body.email.trim().toLowerCase(),
              password: temporaryPassword,
              email_confirm: true,
              ban_duration: "876000h",
              user_metadata: {
                first_name: body.first_name.trim(),
                last_name: body.last_name.trim(),
                capo_manual_account: true,
              },
            });
            if (made.error || !made.data.user) {
              if (
                ["email_exists", "user_already_exists"].includes(
                  made.error?.code,
                )
              )
                return response(409, {
                  code: "account_exists",
                  error:
                    "El correo ya tiene una cuenta. No se creó otra ni se cambiaron sus datos. Buscala en Gestión de usuarios con el filtro Todos. Si está activa, usá Restablecer contraseña; las cuentas eliminadas conservan su identidad histórica.",
                });
              return response(400, {
                error:
                  "No se pudo crear la cuenta. Revisá el correo y reintentá; si ya existe, gestioná su acceso desde la lista de usuarios.",
              });
            }
            target = made.data.user.id;
          }
          const issued = await credential(target, "issue", {
            fingerprint: await digest(temporaryPassword),
            keep_session: authorizationState.data.session_id,
          });
          if (issued.error) {
            if (body.action === "create")
              await server.auth.admin.deleteUser(target);
            return response(502, {
              error:
                "No se confirmó el acceso temporal; la cuenta no está lista. Verificá su estado antes de reintentar.",
            });
          }
          temporaryExpires = issued.data.expires_at;
          if (body.action === "reset-password") {
            const changed = await server.auth.admin.updateUserById(target, {
              password: temporaryPassword,
            });
            if (changed.error)
              return response(502, {
                error:
                  "La cuenta quedó protegida; falta confirmar la contraseña temporal. Reintentá desde administración.",
              });
          }
        }
        if (body.action !== "reset-password") {
          const permissions = body.branches.map((b) => ({
            ...b,
            can_audit: body.role === "auditor" && b.can_audit,
          }));
          const scope = body.all_branches===undefined ? {} : {
            all_branches:body.all_branches,
            all_can_audit:body.role==='auditor' && body.all_can_audit,
            all_can_report:body.all_can_report,
          };
          const result = await caller.rpc(body.all_branches===undefined ? "capo_set_member" : "capo_set_member_access", {
            ...scope,
            target,
            display: body.first_name.trim() + " " + body.last_name.trim(),
            member_role: body.role,
            enabled: body.active,
            branches: permissions,
          });
          if (result.error) {
            if (body.action === "create")
              await server.auth.admin.deleteUser(target);
            return response(403, {
              error:
                "No se confirmaron los permisos. Verificá el estado antes de reintentar.",
            });
          }
          if(body.action==='update' && !body.active){
            const revoked=await caller.rpc('capo_set_member_active',{target,enabled:false});
            if(revoked.error)return response(502,{error:'El usuario quedó desactivado; falta confirmar la revocación. Repetí Desactivar usuario antes de reactivarlo.'});
          }
          const updated = await server.auth.admin.updateUserById(target, {
            ban_duration: body.active ? "none" : "876000h",
            user_metadata: {
              first_name: body.first_name.trim(),
              last_name: body.last_name.trim(),
            },
          });
          if (updated.error)
            return response(502, {
              error:
                "Permisos guardados; falta confirmar el estado de Auth. Actualizá la lista antes de reintentar.",
            });
        }
        return response(200, {
          ok: true,
          id: target,
          ...(temporaryPassword
            ? {
                temporary_password: temporaryPassword,
                temporary_expires_at: temporaryExpires,
              }
            : {}),
        });
      } catch {
        return response(502, {
          error:
            "No se confirmó la operación. Actualizá el estado antes de reintentar.",
        });
      }
    }
    try {
      // body was parsed once before checking the action.
      if (
        !["admin", "auditor", "direction"].includes(body.role) ||
        typeof body.display !== "string" ||
        !body.display.trim() ||
        body.display.length > 200 ||
        typeof body.active !== "boolean" ||
        !Array.isArray(body.branches) ||
        body.branches.length > 500
      )
        return response(400, { error: "Datos de cuenta inválidos" });
      if (body.target === identity.user.id)
        return response(403, { error: "No se modifican permisos propios" });

      let target = body.target;
      if (!target) {
        if (
          typeof body.email !== "string" ||
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)
        )
          return response(400, { error: "Correo inválido" });
        const { data, error } = await server.auth.admin.inviteUserByEmail(
          body.email,
          { redirectTo: appUrl.href },
        );
        if (error || !data.user)
          return response(400, {
            error:
              "No se pudo enviar la invitación. Revisá la cuenta y el servicio de correo.",
          });
        target = data.user.id;
      }
      if (!body.active) {
        // Revoke database/Storage access first, even if Auth's ban/revoke fails.
        const { error } = await caller.rpc("capo_set_member", {
          target,
          display: body.display.trim(),
          member_role: body.role,
          enabled: false,
          branches: [],
        });
        if (error)
          return response(403, {
            error: "No se autorizó el cambio de permisos",
          });
        const { error: banError } = await server.auth.admin.updateUserById(
          target,
          { ban_duration: "876000h" },
        );
        return response(banError ? 502 : 200, {
          ok: !banError,
          accessDisabled: true,
          error: banError
            ? "Acceso a datos desactivado; falta confirmar el bloqueo en Auth"
            : undefined,
        });
      }
      const { error: unbanError } = await server.auth.admin.updateUserById(
        target,
        { ban_duration: "none" },
      );
      if (unbanError)
        return response(502, {
          error: "No se pudo confirmar la activación en Auth",
        });
      const { error } = await caller.rpc("capo_set_member", {
        target,
        display: body.display.trim(),
        member_role: body.role,
        enabled: true,
        branches: body.branches,
      });
      if (error)
        return response(403, { error: "No se autorizó el cambio de permisos" });
      return response(200, { ok: true });
    } catch {
      return response(400, {
        error:
          "No se pudo completar la operación. Verificá su estado antes de reintentar.",
      });
    }
  };
}

Deno.serve(makeAdminHandler({getEnv:key=>Deno.env.get(key) ?? ({CAPO_ALLOWED_ORIGIN:'https://aliasjohel.github.io',CAPO_APP_URL:'https://aliasjohel.github.io/capo-auditorias-candidata/'})[key],createClient}));
