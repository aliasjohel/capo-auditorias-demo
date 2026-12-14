const MIME = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/3gpp",
  "video/ogg",
]);
export const sha256 = async (bytes) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
export async function mediaWire(record) {
  const copy = structuredClone(record),
    files = new Map();
  async function visit(obj) {
    if (!obj || typeof obj !== "object") return;
    if (typeof obj.data === "string" && obj.data.startsWith("data:")) {
      if (record.kind !== "audit")
        throw Error("Las evidencias solo pertenecen a una auditoría.");
      const blob = await (await fetch(obj.data)).blob();
      if (!MIME.has(blob.type))
        throw Error("Formato de evidencia no admitido.");
      if (blob.size > 20 * 1024 * 1024)
        throw Error(
          "La candidata limita el envío remoto a 20 MB por evidencia. El original local se conserva.",
        );
      const hash = await sha256(await blob.arrayBuffer()),
        path = `${record.id}/${hash}`;
      files.set(path, blob);
      obj.remoteFile = { path, sha256: hash, type: blob.type, size: blob.size };
      delete obj.data;
    }
    for (const value of Object.values(obj))
      if (value && typeof value === "object") await visit(value);
  }
  await visit(copy.payload);
  return { record: copy, files };
}
export async function hydrateRecord(record, download) {
  const copy = structuredClone(record);
  async function visit(obj) {
    if (!obj || typeof obj !== "object") return;
    if (obj.remoteFile) {
      const f = obj.remoteFile;
      if (
        !new RegExp(`^${record.id}/[a-f0-9]{64}$`).test(f.path) ||
        !MIME.has(f.type)
      )
        throw Error("Referencia de evidencia inválida.");
      const blob = await download(f.path),
        bytes = await blob.arrayBuffer();
      if ((await sha256(bytes)) !== f.sha256 || blob.size !== f.size)
        throw Error("La evidencia recibida no coincide con su original.");
      const array = new Uint8Array(bytes);
      let encoded;
      if (typeof Buffer !== "undefined")
        encoded = Buffer.from(bytes).toString("base64");
      else {
        const chunks = [];
        for (let i = 0; i < array.length; i += 32768)
          chunks.push(String.fromCharCode(...array.subarray(i, i + 32768)));
        encoded = btoa(chunks.join(""));
      }
      obj.data = `data:${f.type};base64,${encoded}`;
      delete obj.remoteFile;
    }
    for (const value of Object.values(obj))
      if (value && typeof value === "object") await visit(value);
  }
  await visit(copy.payload);
  return copy;
}
export function withoutMedia(record) {
  const copy = structuredClone(record);
  for (const item of copy.payload.items || []) {
    item.photos = [];
    item.videos = [];
  }
  delete copy.payload.managerSignature;
  delete copy.payload.sectorSignatures;
  copy.payload.status = "draft";
  copy.payload.mediaPending = true;
  return copy;
}
