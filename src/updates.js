export const PWA_ID = import.meta.env?.VITE_CAPO_MULTIUSER
  ? "/capo-auditorias-candidata/"
  : "/capo-auditorias-demo/";
export const ICON_DIGESTS = {
  192: "2a7ce776bc8eb1fabf624cc21e3eeafaaf4985b4cfa710c4da42bafe25655b45",
  512: "441c49613518e9ae121e3032d63a8843c6855abd508667ae4b971b56264e9bfc",
};
export function validateManifest(manifest, base) {
  const url = new URL(base);
  if (
    new URL(manifest.id, url.origin).href !== new URL(PWA_ID, url.origin).href
  )
    throw Error(
      "La identidad del manifiesto no coincide. Se conserva la instalación actual.",
    );
  for (const size of [192, 512])
    if (
      !manifest.icons?.some(
        (i) => i.sizes === `${size}x${size}` && i.type === "image/png",
      )
    )
      throw Error("El manifiesto no incluye todos los tamaños de icono.");
  for (const icon of manifest.icons) {
    const path = new URL(icon.src, url);
    if (
      path.origin !== url.origin ||
      !path.href.startsWith(new URL("./", url).href)
    )
      throw Error("El icono no pertenece a esta aplicación.");
  }
  return manifest;
}
export async function checkAppUpdates(registration, manifestUrl) {
  if (!registration)
    throw Error(
      "El modo offline aún no está listo. Esperá la carga completa y volvé a intentarlo.",
    );
  try {
    await registration.update();
  } catch {
    throw Error(
      "No se pudo comprobar la versión. Revisá la conexión; tus datos se conservan.",
    );
  }
  const worker = registration.installing;
  if (worker)
    await new Promise((resolve) => {
      const done = () => {
        if (["installed", "activated", "redundant"].includes(worker.state)) {
          clearTimeout(timer);
          worker.removeEventListener("statechange", done);
          resolve();
        }
      };
      const timer = setTimeout(() => {
        worker.removeEventListener("statechange", done);
        resolve();
      }, 12000);
      worker.addEventListener("statechange", done);
      done();
    });
  const response = await fetch(manifestUrl, { cache: "no-store" });
  if (
    !response.ok ||
    response.headers.get("X-CAPO-Manifest-Source") === "cache"
  )
    throw Error(
      "Sin conexión verificable para buscar actualizaciones. La aplicación y los datos offline se conservan.",
    );
  const manifest = validateManifest(await response.json(), manifestUrl);
  const icons = await Promise.all(
    manifest.icons.map(async (icon) => {
      const url = new URL(icon.src, manifestUrl).href,
        response = await fetch(url, { cache: "reload" });
      if (!response.ok)
        throw Error(
          "Todavía no está disponible el icono nuevo. Intentá de nuevo más tarde.",
        );
      const blob = await response.blob();
      const digest = [
        ...new Uint8Array(
          await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()),
        ),
      ]
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
      const bitmap = await createImageBitmap(blob);
      const [width, height] = icon.sizes.split("x").map(Number),
        valid = bitmap.width === width && bitmap.height === height;
      bitmap.close();
      if (!valid || digest !== ICON_DIGESTS[width])
        throw Error("El tamaño del icono no coincide con el manifiesto.");
      return url;
    }),
  );
  // Reprocess the canonical manifest link. Neither the installation URL nor id changes.
  const current = document.querySelector("link[rel=manifest]"),
    replacement = current.cloneNode();
  current.replaceWith(replacement);
  return { waiting: !!registration.waiting, manifest, icons };
}
