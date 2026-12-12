import { initialData, now } from "./domain.js";
const DB = "capo-auditorias-demo";
let handle;
let accountStore;
export function useAccountStore(store) {
  accountStore = store;
}
export async function openDB() {
  if (handle) return handle;
  handle = await new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore("state");
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  return handle;
}
export async function readData() {
  if (accountStore) return accountStore.read();
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const r = db.transaction("state").objectStore("state").get("main");
    r.onsuccess = () => resolve(r.result || initialData());
    r.onerror = () => reject(r.error);
  });
}
export async function writeData(data, expectedToken) {
  if (accountStore) return accountStore.write(data, expectedToken);
  const db = await openDB();
  const next = structuredClone(data);
  next.token = crypto.randomUUID();
  next.savedAt = now();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("state", "readwrite"),
      s = tx.objectStore("state");
    let conflict = false;
    const r = s.get("main");
    r.onsuccess = () => {
      if ((r.result?.token ?? null) !== (expectedToken ?? null)) {
        conflict = true;
        tx.abort();
        return;
      }
      s.put(next, "main");
    };
    tx.oncomplete = () => resolve(next.token);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () =>
      reject(
        conflict
          ? Error(
              "Otro tab o ventana modificó los datos. Recargá para continuar; exportá primero tus cambios en Copias de seguridad.",
            )
          : tx.error || Error("No se pudo guardar."),
      );
  });
}
