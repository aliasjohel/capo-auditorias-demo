import { cleanData, changesOf, canWrite, keyOf, dataOf, recordsOf, equal } from "./model.js";
import { accountDatabaseName } from "../../supabase/functions/_shared/capo-project.js";
import {recoverableAudits} from './rejected.js';
import {
  createRecovery,
  validateRecovery,
  canRestoreRead,
} from "./recovery.js";
const request = (r) =>
  new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
export class AccountStore {
  constructor(project, user, profile) {
    this.name = accountDatabaseName(project, user);
    this.project = project;
    this.user = user;
    this.profile = profile;
    this.locked = false;
    // Per-window views, never shared authorization. A sync refresh can change
    // the persisted token while this window is still editing its prior view.
    this.views = new Map();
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
    const workspace=await this.get();this.cachedBase=workspace.base;this.cachedPending=workspace.pending;
    const data = workspace.data;
    this.remember(data);
    return data;
  }
  remember(data) {
    const token = data.token ?? null;
    this.views.delete(token);
    this.views.set(token, structuredClone(data));
    while (this.views.size > 8) this.views.delete(this.views.keys().next().value);
  }
  async recovery() {
    return createRecovery(this.project, this.user, await this.get());
  }
  async transitionStatus() {
    // Even a revoked/locked account may inspect queue counts to sign out safely.
    // Never return its data or cached permissions through this path.
    if (!this.locked) {
      const value=await this.get();
      return {pending:value.pending.length,conflicts:value.conflicts.length};
    }
    const db=await request(indexedDB.open(this.name,1));
    try {
      const value=await request(db.transaction('vault').objectStore('vault').get('workspace'));
      return {pending:value?.pending?.length||0,conflicts:value?.conflicts?.length||0};
    } finally { db.close(); }
  }
  async restoreRecovery(archive) {
    const restored = await validateRecovery(archive, this.project, this.user);
    await this.mutate((v) => {
      for (const r of restored.pending) {
        const existing = v.pending.find(
          (p) => p.operation_id === r.operation_id,
        );
        if (existing) {
          if (
            keyOf(existing) !== keyOf(r) ||
            JSON.stringify(existing.payload) !== JSON.stringify(r.payload) ||
            !!existing.deleted !== !!r.deleted
          )
            throw Error(
              "La operación existente difiere del respaldo. Revisá el conflicto antes de restaurar.",
            );
          continue;
        }
        if (v.pending.some((p) => keyOf(p) === keyOf(r)))
          throw Error(
            "Hay cambios pendientes para el mismo registro. Resolvelos antes de restaurar esa cola.",
          );
      }
      const currentIds = new Set(v.pending.map((p) => p.operation_id));
      for (const r of restored.pending)
        if (!currentIds.has(r.operation_id)) {
          v.pending.push(r);
          currentIds.add(r.operation_id);
        }
      for (const r of Object.values(restored.base))
        if (
          r &&
          keyOf(r) in restored.base &&
          !v.base[keyOf(r)] &&
          canRestoreRead(this.profile, r)
        )
          v.base[keyOf(r)] = r;
      for (const c of restored.conflicts)
        if (
          !v.conflicts.some(
            (x) => x.operation.operation_id === c.operation.operation_id,
          )
        )
          v.conflicts.push(c);
      const previous = new Set(
        (v.resolutions || []).map((r) => JSON.stringify(r)),
      );
      for (const r of restored.resolutions)
        if (!previous.has(JSON.stringify(r))) {
          v.resolutions = [...(v.resolutions || []), r];
          previous.add(JSON.stringify(r));
        }
      const rows = new Map(
        Object.values(v.base)
          .filter((r) => canRestoreRead(this.profile, r))
          .map((r) => [keyOf(r), r]),
      );
      for (const r of v.pending)
        if (canRestoreRead(this.profile, r)) rows.set(keyOf(r), r);
      v.data = {
        ...dataOf([...rows.values()]),
        token: crypto.randomUUID(),
        savedAt: new Date().toISOString(),
      };
      // Never import cached roles, session tokens or authorization timestamps.
      v.profile = this.profile;
    });
    this.onchange?.();
  }
  async write(data, expectedToken) {
    const value = await this.mutate((v) => {
      const stale = (v.data.token ?? null) !== (expectedToken ?? null);
      const view = this.views.get(expectedToken ?? null);
      const changes = changesOf(view || v.data, data, v.base);
      const current = new Map(recordsOf(v.data).map((r) => [keyOf(r), r]));
      const before = view && new Map(recordsOf(view).map((r) => [keyOf(r), r]));
      // Rebase only edits whose original record is still intact. Unrelated
      // synchronized rows remain in the current workspace. A real concurrent
      // edit of the same row still fails; server revisions remain authoritative.
      const sameRecordChanged = changes.some((r) => !equal(current.get(keyOf(r)), before?.get(keyOf(r))));
      const staleNoopChanged = !changes.length && before && [...before].some(([key,r]) => !equal(current.get(key),r));
      if (stale && (!view || sameRecordChanged || staleNoopChanged))
        throw Error(
          "Otra ventana modificó la cuenta. Recargá y conservá un respaldo de tus cambios.",
        );
      if (
        data.videoLimits &&
        changes.some((r) => r.kind === "config") &&
        (data.videoLimits.megabytes < 1 ||
          data.videoLimits.megabytes > 20 ||
          data.videoLimits.seconds < 1 ||
          data.videoLimits.seconds > 300)
      )
        throw Error(
          "Configurá de 1 a 20 MB y de 1 a 300 segundos. Los originales existentes se conservan.",
        );
      const rejected=changes.filter(r=>!canWrite(this.profile,r)||(this.profile.role==='auditor'&&v.base[keyOf(r)]?.created_by&&v.base[keyOf(r)].created_by!==this.user));
      if(rejected.length)throw Object.assign(Error('No tenés permiso para modificar estos datos.'),{code:'CAPO_FORBIDDEN',rejected:rejected.map(operation=>({operation,record:current.get(keyOf(operation))||null}))});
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
      for (const r of changes) {
        if (r.deleted) current.delete(keyOf(r));
        else current.set(keyOf(r), r);
      }
      v.data = dataOf([...current.values()]);
      v.data.token = crypto.randomUUID();
      v.data.savedAt = new Date().toISOString();
      v.profile = this.profile;
    });
    this.cachedBase=value.base;this.cachedPending=value.pending;
    // The editor still displays its submitted view, not unrelated remote rows.
    // Remember that exact baseline so its next save cannot delete those rows.
    const viewToken = changesOf(value.data, data).length ? crypto.randomUUID() : value.data.token;
    this.remember({...data, token:viewToken, savedAt:value.data.savedAt});
    this.onchange?.();
    return viewToken;
  }
  async accept(operation, remote, { equivalent = false } = {}) {
    let accepted=false;
    await this.mutate((v) => {
      const queued=v.pending.find(p=>p.operation_id===operation.operation_id);
      // Responses can arrive in a different order in two windows. An old
      // idempotent receipt must never roll back a newer confirmed revision.
      if(!v.base[keyOf(remote)] || v.base[keyOf(remote)].revision<remote.revision)
        v.base[keyOf(remote)] = remote;
      if(!queued)return;
      if(equivalent && (!equal(queued.payload,operation.payload) || !!queued.deleted!==!!operation.deleted))return;
      accepted=true;
      if(equivalent){
        v.resolutions=[...(v.resolutions||[]),{operation:structuredClone(queued),remote:structuredClone(remote),choice:'identical',at:new Date().toISOString()}];
        v.conflicts=v.conflicts.filter(c=>c.operation.operation_id!==operation.operation_id);
      }
      v.pending = v.pending.filter(
        (p) => p.operation_id !== operation.operation_id,
      );
      for (const next of v.pending.filter(
        (p) => p.after === operation.operation_id,
      )) {
        next.expected_revision = remote.revision;
        delete next.after;
      }
    });
    return accepted;
  }
  async preserveRejected(rejected,reason){
    await this.mutate(v=>{v.resolutions=[...(v.resolutions||[]),...rejected.map(r=>({...structuredClone(r),choice:'rejected',reason,at:new Date().toISOString()}))];});
  }
  async reject(operation,reason){
    await this.mutate(v=>{
      const key=keyOf(operation),related=v.pending.filter(p=>keyOf(p)===key);
      v.resolutions=[...(v.resolutions||[]),{operation,related,remote:v.base[key]||null,choice:'rejected',reason,at:new Date().toISOString()}];
      v.pending=v.pending.filter(p=>keyOf(p)!==key);
      v.conflicts=v.conflicts.filter(c=>keyOf(c.operation)!==key);
    });
  }
  async retryRejectedAudit(id) {
    await this.mutate(v=>{
      const resolution=recoverableAudits(v).find(r=>r.operation.operation_id===id);
      if(!resolution)throw Error('No hay una auditoría conservada disponible para reintentar.');
      const key=keyOf(resolution.operation),operations=resolution.related?.length?resolution.related:[resolution.operation];
      if(v.pending.some(p=>keyOf(p)===key)||v.conflicts.some(c=>keyOf(c.operation)===key))
        throw Error('Ya hay cambios o conflictos para esta auditoría. Revisalos antes de recuperar otra versión.');
      const owner=v.base[key]?.created_by||resolution.remote?.created_by;
      if(operations.some(p=>!canWrite(this.profile,p))||(this.profile.role==='auditor'&&owner&&owner!==this.user))
        throw Error('La sucursal todavía no permite editar esta auditoría. El administrador debe revisar la asignación.');
      // Keep original operation IDs, revisions, dependencies and bytes. Server
      // receipts/CAS either confirm the exact request or retain both versions.
      v.pending.push(...structuredClone(operations));
      resolution.retriedAt=new Date().toISOString();
    });
    this.onchange?.();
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
      // A second worker may have acknowledged this operation already.
      if(!v.pending.some(p=>p.operation_id===operation.operation_id))return;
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
    this.views.clear();
  }
}
