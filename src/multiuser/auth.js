import { createClient } from "@supabase/supabase-js";
import { validatePublicConfig } from "./model.js";
import { authStorageKey } from "../../supabase/functions/_shared/capo-project.js";
export function accountFetch(url, expectedUser, fetcher=fetch) {
  return async (input,init) => {
    const destination=new URL(typeof input==='string'||input instanceof URL?input:input.url);
    const owner=expectedUser();
    if(owner && destination.origin===url && !destination.pathname.startsWith('/auth/v1/')) {
      const headers=new Headers(init?.headers || (input instanceof Request?input.headers:undefined));
      const token=(headers.get('authorization')||'').replace(/^Bearer\s+/i,'');
      let subject;
      try {subject=JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).sub;}catch{}
      // Routing isolation only. Supabase still verifies JWTs and enforces RLS.
      if(subject!==owner)throw Error('La cuenta cambió. Volvé a abrir CAPO para verificar la sesión.');
    }
    return fetcher(input,init);
  };
}
export function authClient(config, { detectSessionInUrl = true, expectedUser=()=>null } = {}) {
  validatePublicConfig(config);
  return createClient(config.url, config.publishableKey, {
    global:{fetch:accountFetch(config.url,expectedUser)},
    auth: {
      flowType: "pkce",
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl,
      storageKey: authStorageKey(),
    },
  });
}
export function offlineSession(storage) {
  try {
    const session = JSON.parse(storage.getItem(authStorageKey()));
    return typeof session?.user?.id === "string" ? session : null;
  } catch {
    return null;
  }
}
export async function signIn(client, email, password) {
  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) {
    if(error.code==='user_banned')throw Error('Cuenta desactivada. Solicitá al administrador que revise su estado en Gestión de usuarios.');
    if(error.status===429 || error.code==='over_request_rate_limit')throw Error('Demasiados intentos de acceso. Esperá unos minutos antes de reintentar.');
    if(error.code==='email_not_confirmed')throw Error('El acceso no está confirmado. Solicitá al administrador que revise la cuenta.');
    throw Error('No se pudo iniciar sesión. Revisá tus credenciales: correo y contraseña. Si es tu primer ingreso o se restableció tu acceso, usá la última contraseña temporal entregada por el administrador. Si no la tenés, solicitá Restablecer contraseña en Gestión de usuarios.');
  }
  return data.session;
}
export async function recoverPassword(client, email, redirectTo) {
  const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
    redirectTo,
  });
  if (error)
    throw Error("No se pudo solicitar la recuperación. Reintentá más tarde.");
  return "Si la cuenta está autorizada, recibirá las instrucciones para recuperar el acceso.";
}
export async function newPassword(client, password) {
  if (password.length < 6)
    throw Error("La contraseña debe tener al menos 6 caracteres.");
  const { error } = await client.auth.updateUser({ password });
  if (error)
    throw Error(
      "No se pudo actualizar la contraseña. Solicitá un enlace nuevo.",
    );
}
export async function consumeAuthLink(client, url) {
  const link = new URL(url),
    fragment = new URLSearchParams(link.hash.slice(1)),
    token_hash = fragment.get("token_hash") || link.searchParams.get("token_hash"),
    type = fragment.get("type") || link.searchParams.get("type");
  if (!token_hash) return false;
  if (!["invite", "recovery"].includes(type))
    throw Error("Enlace de acceso no admitido.");
  const { error } = await client.auth.verifyOtp({ token_hash, type });
  if (error)
    throw Error("El enlace venció o ya fue utilizado. Solicitá uno nuevo.");
  return true;
}
