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
    const { data: member, error: memberError } = await caller
      .from("capo_members")
      .select("role,active")
      .eq("user_id", identity.user.id)
      .single();
    if (memberError || member?.role !== "admin" || !member.active)
      return response(403, { error: "Administración no autorizada" });
    try {
      const body = await req.json();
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
      const server = createClient(
        PROJECT_URL,
        getEnv("SUPABASE_SERVICE_ROLE_KEY"),
        { auth: { persistSession: false, autoRefreshToken: false } },
      );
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
