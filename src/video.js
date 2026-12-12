export const VIDEO_DEFAULTS = { seconds: 30, megabytes: 20 };
export const VIDEO_TYPES = [
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/3gpp",
  "video/ogg",
];
export function videoLimits(data) {
  return { ...VIDEO_DEFAULTS, ...data.videoLimits };
}
export function validateVideoFile(file, duration, limits = VIDEO_DEFAULTS) {
  if (!VIDEO_TYPES.includes(file.type))
    throw Error(
      "Usá un video MP4, WebM, MOV, 3GP u Ogg compatible con este navegador.",
    );
  if (!file.size || file.size > limits.megabytes * 1024 * 1024)
    throw Error(
      `El video supera el límite de ${limits.megabytes} MB o está vacío.`,
    );
  if (!Number.isFinite(duration) || duration <= 0)
    throw Error(
      "No se pudo verificar la duración. Usá un video compatible con duración registrada.",
    );
  if (duration > limits.seconds + 0.05)
    throw Error(
      `El video dura ${duration.toFixed(1)} s; el límite es ${limits.seconds} segundos.`,
    );
}
export async function readVideo(file, limits) {
  if (file.size > limits.megabytes * 1024 * 1024)
    throw Error(`El video supera el límite de ${limits.megabytes} MB.`);
  if (!VIDEO_TYPES.includes(file.type))
    throw Error("Formato de video no admitido por CAPO.");
  const estimate = await navigator.storage?.estimate?.();
  if (estimate?.quota && estimate.quota - estimate.usage < file.size * 2.8)
    throw Error(
      "No hay espacio local suficiente. Descargá respaldos y liberá espacio antes de adjuntar el video.",
    );
  const url = URL.createObjectURL(file);
  let duration;
  try {
    duration = await new Promise((resolve, reject) => {
      const video = document.createElement("video");
      video.preload = "metadata";
      const timer = setTimeout(() => {
        video.removeAttribute("src");
        video.load();
        reject(Error("No se pudo leer el video a tiempo. Revisá su formato."));
      }, 15000);
      video.onloadedmetadata = () => {
        clearTimeout(timer);
        const value = video.duration;
        video.removeAttribute("src");
        video.load();
        resolve(value);
      };
      video.onerror = () => {
        clearTimeout(timer);
        reject(
          Error(
            "El navegador no puede reproducir este video. Usá MP4 o WebM compatible.",
          ),
        );
      };
      video.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
  validateVideoFile(file, duration, limits);
  const data = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
  const checksum = [
    ...new Uint8Array(
      await crypto.subtle.digest("SHA-256", await file.arrayBuffer()),
    ),
  ]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return {
    id: crypto.randomUUID(),
    kind: "video",
    name: file.name,
    type: file.type,
    size: file.size,
    duration,
    data,
    checksum,
    description: "",
    createdAt: new Date().toISOString(),
  };
}
export function selectedVideos(audits) {
  const seen = new Set(),
    videos = [];
  for (const a of audits)
    for (const i of a.items)
      for (const video of i.videos || [])
        if (!seen.has(video.id)) {
          seen.add(video.id);
          const index = videos.length + 1;
          const name = `CAPO-video-${String(index).padStart(2, "0")}-${video.name.replace(/[^\p{L}\p{N}._ -]/gu, "_").slice(-120)}`;
          videos.push({ video, name, audit: a, control: i });
        }
  return videos;
}
export function videoBlob(video) {
  const base64 = video.data.slice(video.data.indexOf(",") + 1),
    raw = atob(base64);
  const bytes = new Uint8Array(raw.length);
  for (let n = 0; n < raw.length; n++) bytes[n] = raw.charCodeAt(n);
  return new Blob([bytes], { type: video.type });
}
export async function verifyVideoIntegrity(data) {
  for (const a of data.audits)
    for (const i of a.items)
      for (const v of i.videos || [])
        if (v.checksum) {
          const digest = [
            ...new Uint8Array(
              await crypto.subtle.digest(
                "SHA-256",
                await videoBlob(v).arrayBuffer(),
              ),
            ),
          ]
            .map((b) => b.toString(16).padStart(2, "0"))
            .join("");
          if (digest !== v.checksum)
            throw Error(`El respaldo contiene un video dañado: ${v.name}`);
        }
}
