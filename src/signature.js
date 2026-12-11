// Coordenadas relativas: se conserva el trazo al cambiar el tamaño de pantalla.
export function signaturePad(canvas) {
  const ctx = canvas.getContext("2d");
  let drawing = false,
    ink = false;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#202938";
  ctx.fillStyle = "#202938";
  ctx.lineWidth = 4;
  const point = (e) => {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) * canvas.width) / r.width,
      y: ((e.clientY - r.top) * canvas.height) / r.height,
    };
  };
  canvas.onpointerdown = (e) => {
    e.preventDefault();
    drawing = true;
    ink = true;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* WebViews sin captura de puntero siguen dibujando dentro del lienzo. */
    }
    const p = point(e);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
  };
  canvas.onpointermove = (e) => {
    if (!drawing) return;
    e.preventDefault();
    const p = point(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  };
  const end = () => (drawing = false);
  canvas.onpointerup = end;
  canvas.onpointercancel = end;
  return {
    clear() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ink = false;
    },
    capture() {
      if (!ink) throw Error("Dibujá la firma antes de confirmarla.");
      return canvas.toDataURL("image/png");
    },
  };
}
