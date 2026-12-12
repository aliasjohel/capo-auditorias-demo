import { cleanData, changesOf, canWrite, keyOf, dataOf } from "./model.js";
const request = (r) =>
  new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
export class AccountStore {
  constructor(project, user, profile) {
    this.name = `capo-v2-${project}-${user}`;
    this.user = user;
    this.profile = profile;
    this.locked = false;
  }
  async open() {
    if (this.locked) throw Error("Sesión cerrada.");
    if (!this.db) {
      const r = indexedDB.open(this.name, 1);
      r.onupgradeneeded = () => r.result.createObjectStore("vault");
      this.db = await request(r);
    }
    return this.db;
  }
  async get() {
    const db = await this.open();
    return (
      (await request(
        db.transaction("vault").objectStore("vault").get("workspace"),
      )) || {
        data: cleanData(),
        base: {},
        pending: [],
        conflicts: [],
        profile: this.profile,
      }
    );
  }
  async mutate(fn) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("vault", "readwrite"),
        s = tx.objectStore("vault");
      let value, error;
      const r = s.get("workspace");
      r.onsuccess = () => {
        try {
          value = r.result || {
            data: cleanData(),
            base: {},
            pending: [],
            conflicts: [],
            profile: this.profile,
          };
          fn(value);
          s.put(value, "workspace");
        } catch (e) {
          error = e;
          tx.abort();
        }
      };
      tx.oncomplete = () => resolve(value);
      tx.onabort = () => reject(error || tx.error);
      tx.onerror = () => reject(tx.error);
    });
  }
  async read() {
    return (await this.get()).data;
  }
  async write(data, expectedToken) {
    const value = await this.mutate((v) => {
      if ((v.data.token ?? null) !== (expectedToken ?? null))
        throw Error(
          "Otra ventana modificó la cuenta. Recargá y conservá un respaldo de tus cambios.",
        );
      const changes = changesOf(v.data, data, v.base);
      if (
        data.videoLimits &&
        changes.some((r) => r.kind === "config") &&
        (data.videoLimits.megabytes < 1 ||
          data.videoLimits.megabytes > 20 ||
          data.videoLimits.seconds < 1 ||
          data.videoLimits.seconds > 300)
      )
        throw Error(
          "En la candidata 2.0 configurá de 1 a 20 MB y de 1 a 300 segundos. Los originales existentes se conservan.",
        );
      for (const r of changes) {
        const owner = v.base[keyOf(r)]?.created_by;
        if (
          !canWrite(this.profile, r) ||
          (this.profile.role === "auditor" && owner && owner !== this.user)
        )
          throw Error("No tenés permiso para modificar estos datos.");
      }
      // Coalesce edits that were never attempted. Claimed requests are immutable,
      // including after a crash, so a lost response can always be retried safely.
      for (const r of changes) {
        const previous = [...v.pending]
          .reverse()
          .find((p) => keyOf(p) === keyOf(r));
        if (previous && !previous.attempted) {
          Object.assign(previous, {
            payload: r.payload,
            deleted: r.deleted,
            queuedAt: r.queuedAt,
          });
          continue;
        }
        if (previous) r.after = previous.operation_id;
        v.pending.push(r);
      }
      v.data = structuredClone(data);
      v.data.token = crypto.randomUUID();
      v.data.savedAt = new Date().toISOString();
      v.profile = this.profile;
    });
    this.onchange?.();
    return value.data.token;
  }
  async accept(operation, remote) {
    await this.mutate((v) => {
      v.pending = v.pending.filter(
        (p) => p.operation_id !== operation.operation_id,
      );
      v.base[keyOf(remote)] = remote;
      for (const next of v.pending.filter(
        (p) => p.after === operation.operation_id,
      )) {
        next.expected_revision = remote.revision;
        delete next.after;
      }
    });
  }
  async claim(id) {
    const value = await this.mutate((v) => {
      const p = v.pending.find((p) => p.operation_id === id);
      if (
        p &&
        !p.after &&
        !v.conflicts.some((c) => keyOf(c.operation) === keyOf(p))
      )
        p.attempted = true;
    });
    const p = value.pending.find((p) => p.operation_id === id);
    return p?.attempted && !p.after ? structuredClone(p) : null;
  }
  async reconcile(remote) {
    await this.mutate((v) => {
      const held = this.hold && v.base[this.hold];
      const heldLocal =
        this.hold &&
        changesOf(cleanData(), v.data, {}).find((r) => keyOf(r) === this.hold);
      const rows = new Map(Object.values(v.base).map((r) => [keyOf(r), r]));
      // Full authorized snapshot: revoked records stop being displayed. Pending
      // work remains quarantined in this account's queue, never in another account.
      rows.clear();
      for (const r of remote) rows.set(keyOf(r), r);
      v.base = Object.fromEntries(rows);
      if (held && canWrite(this.profile, held)) {
        v.base[this.hold] = held;
        if (heldLocal) rows.set(this.hold, heldLocal);
      }
      for (const r of v.pending) {
        if (canWrite(this.profile, r)) rows.set(keyOf(r), r);
      }
      const old = v.data;
      v.data = {
        ...dataOf([...rows.values()]),
        token: crypto.randomUUID(),
        savedAt: old.savedAt,
      };
    });
  }
  async conflict(operation, remote) {
    await this.mutate((v) => {
      if (
        !v.conflicts.some(
          (c) => c.operation.operation_id === operation.operation_id,
        )
      )
        v.conflicts.push({ operation, remote, at: new Date().toISOString() });
    });
  }
  async resolve(id, choice) {
    await this.mutate((v) => {
      const c = v.conflicts.find((c) => c.operation.operation_id === id);
      if (!c) throw Error("Conflicto inexistente.");
      const key = keyOf(c.operation),
        related = v.pending.filter((p) => keyOf(p) === key);
      if (choice === "local") {
        const last = related.at(-1);
        last.expected_revision = c.remote?.revision || 0;
        delete last.after;
        last.operation_id = crypto.randomUUID();
        delete last.attempted;
        delete last.reserve_id;
        v.pending = v.pending.filter((p) => keyOf(p) !== key);
        v.pending.push(last);
      } else if (choice === "remote")
        v.pending = v.pending.filter((p) => keyOf(p) !== key);
      else
        throw Error(
          "Elegí la versión que querés conservar después de exportar el respaldo.",
        );
      // Keep both versions even after resolution for recovery.
      v.resolutions = [
        ...(v.resolutions || []),
        { ...c, related, choice, at: new Date().toISOString() },
      ];
      v.conflicts = v.conflicts.filter((x) => keyOf(x.operation) !== key);
    });
  }
  lock() {
    this.locked = true;
    this.db?.close();
    this.db = null;
    this.onchange = null;
  }
}
