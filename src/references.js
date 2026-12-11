const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
// Codificación reversible de los 128 bits del UUID: sin contador ni truncamiento.
export function auditReference(auditOrId) {
  const id = typeof auditOrId === "string" ? auditOrId : auditOrId?.id;
  if (
    !/^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(id || "")
  )
    return "Referencia no disponible";
  let n = BigInt("0x" + id.replaceAll("-", ""));
  let result = "";
  while (n) {
    result = alphabet[Number(n % 58n)] + result;
    n /= 58n;
  }
  return "CA-" + result.padStart(22, "1");
}
export function formatDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return "Fecha no disponible";
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}
export const brief = (value) =>
  String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 140);
