import { createClient } from "@supabase/supabase-js";
import { validatePublicConfig } from "./model.js";
import { authStorageKey } from "../../supabase/functions/_shared/capo-project.js";
export function authClient(config, { detectSessionInUrl = true } = {}) {
  validatePublicConfig(config);
  return createClient(config.url, config.publishableKey, {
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
  if (error)
    throw Error(
      "No se pudo iniciar sesión. Revisá tus credenciales o consultá al administrador.",
    );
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
  if (password.length < 12)
    throw Error("La contraseña debe tener al menos 12 caracteres.");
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
