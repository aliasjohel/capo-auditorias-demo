import { keyOf, canWrite, equal } from "./model.js";
import { mediaWire, hydrateRecord, withoutMedia, sha256 } from "./media.js";
import {effectiveBranches} from './permissions.js';
const checked = (result) => {
  if (result.error) throw result.error;
  return result.data;
};
export class SupabaseRemote {
  constructor(client) {
    this.client = client;
    this.bucket = client.storage.from("capo-evidence");
  }
  async profile() {
    const identity = await this.client.auth.getUser();
    if (identity.error && [401, 403].includes(identity.error.status))
      throw Object.assign(
        Error("Sesión revocada. Los cambios locales se conservan."),
        { code: "CAPO_UNAUTHORIZED" },
      );
    const user = checked(identity).user;
    if(this.expectedUser && user.id!==this.expectedUser)
      throw Object.assign(Error('La sesión cambió de cuenta. Los cambios anteriores se conservan separados.'),{code:'CAPO_UNAUTHORIZED'});
    const result = await this.client
      .from("capo_members")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle();
    const profile = checked(result);
    if (!profile?.active)
      throw Object.assign(Error("Cuenta desactivada o sin autorización."), {
        code: "CAPO_UNAUTHORIZED",
      });
    const assigned = checked(await this.client.from('capo_branch_access').select('*').eq('user_id',user.id));
    const branches=[];
    if(profile.all_branches)for(let offset=0;;offset+=200){
      const page=checked(await this.client.from('capo_records').select('*').eq('kind','branch').order('id').range(offset,offset+199));
      branches.push(...page);if(page.length<200)break;
    }
    return {
      ...profile,
      branches: effectiveBranches(profile,assigned,branches),
    };
  }
  async pull() {
    // Paginate explicitly; Supabase's default 1000-row cap must not lose records.
    const rows = [];
    for (let offset = 0; ; offset += 200) {
      const page = checked(
        await this.client
          .from("capo_records")
          .select("*")
          .order("kind")
          .order("id")
          .range(offset, offset + 199),
      );
      rows.push(...page);
      if (page.length < 200) break;
    }
    const hidden=checked(await this.client.rpc('capo_hidden_test_records'));
    const keys=new Set(hidden.map(r=>keyOf(r)));
    return Promise.all(rows.map((r) => this.hydrate(keys.has(keyOf(r))?{...r,test_data:true}:r)));
  }
  async hydrate(r) {
    // Tombstones retain metadata for revisions, but archived evidence is not
    // downloadable. Never turn a correctly denied archive into a sync failure.
    if(r.deleted)return structuredClone(r);
    return hydrateRecord(r, async (path) =>
      checked(await this.bucket.download(path)),
    );
  }
  async usage() {
    return checked(await this.client.rpc("capo_usage"));
  }
  async commit(r) {
    return checked(
      await this.client.rpc("capo_commit", {
        operation_id: r.operation_id,
        kind: r.kind,
        id: r.id,
        branch_id: r.branch_id,
        payload: r.payload,
        expected_revision: r.expected_revision,
        deleted: !!r.deleted,
      }),
    );
  }
  async current(r) {
    return checked(await this.client.from('capo_records').select('*').eq('kind',r.kind).eq('id',r.id).maybeSingle());
  }
  async upload(path, blob) {
    const { error } = await this.bucket.upload(path, blob, {
      contentType: blob.type,
      upsert: false,
      cacheControl: "0",
    });
    if (error) {
      // A retry may encounter an already stored immutable object. Verify its bytes.
      const existing = await this.bucket.download(path);
      if (existing.error) throw error;
      if (
        (await sha256(await existing.data.arrayBuffer())) !== path.split("/")[1]
      )
        throw Error("Original remoto inconsistente.");
    }
  }
  subscribe(callback) {
    const channel = this.client
      .channel("capo-changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "capo_records" },
        callback,
      )
      .on('postgres_changes',{event:'*',schema:'public',table:'capo_members'},callback)
      .on('postgres_changes',{event:'*',schema:'public',table:'capo_branch_access'},callback)
      .subscribe();
    return () => this.client.removeChannel(channel);
  }
}
export class SyncEngine {
  constructor(
    store,
    remote,
    {
      online = () => navigator.onLine,
      onStatus = () => {},
      onData = () => {},
    } = {},
  ) {
    Object.assign(this, { store, remote, online, onStatus, onData });
    this.stopped = false;
    this.failures = 0;
  }
  async status(state, error = "", code = "") {
    const v = await this.store.get();
    this.onStatus({
      state,
      error,
      code,
      pending: v.pending.length,
      conflicts: v.conflicts.length,
    });
  }
  run() {
    if (this.stopped) return Promise.resolve();
    if (this.running) {
      this.again = true;
      return this.running;
    }
    // Serialize this account's workers across tabs/PWA windows. Server CAS and
    // operation receipts still protect different devices and older clients.
    const perform=()=>this.stopped?undefined:this.perform();
    this.running = (globalThis.navigator?.locks
      ? navigator.locks.request('capo-sync:'+this.store.name,perform)
      : Promise.resolve().then(perform)).finally(() => {
      this.running = null;
      if (this.again && !this.stopped) {
        this.again = false;
        queueMicrotask(() => this.run());
      }
    });
    return this.running;
  }
  async perform() {
    try {
      if (!this.online()) {
        const cached = await this.store.get();
        if (
          cached.lastAuthorizedAt &&
          Date.now() - cached.lastAuthorizedAt > 8 * 60 * 60 * 1000
        )
          throw Object.assign(
            Error(
              "Conectate para volver a verificar el acceso. Los cambios locales se conservan.",
            ),
            { code: "CAPO_UNAUTHORIZED" },
          );
        await this.status("offline");
        return;
      }
      await this.status("syncing");
      this.store.profile = await this.remote.profile();
      await this.store.mutate((v) => {
        v.profile = this.store.profile;
        v.lastAuthorizedAt = Date.now();
      });
      let v = await this.store.get();
      let retained = 0,rejected = 0,confirmed = 0,unverified = 0;
      // Old conflicts survive updates. Recheck only exact equality against a
      // fresh authorized server read; differing versions remain untouched.
      if(this.remote.current)for(const c of v.conflicts){
        if(this.stopped)return;
        if(!canWrite(this.store.profile,c.operation))continue;
        try {
        const current=await this.remote.current(c.operation);
        if(this.store.profile.role==='auditor' && current?.created_by && current.created_by!==this.store.user)continue;
        if(await this.acceptIdentical(c.operation,current))confirmed++;
        } catch(error) {
          if(error.code==='CAPO_UNAUTHORIZED')throw error;
          // Missing/unavailable evidence cannot justify acknowledging a queue.
          // Keep both versions without blocking unrelated authorized work.
          unverified++;
        }
      }
      v=await this.store.get();
      for (const queued of v.pending) {
        if (this.stopped) return;
        if (
          queued.after ||
          v.conflicts.some((c) => keyOf(c.operation) === keyOf(queued))
        )
          continue;
        const operation = await this.store.claim(queued.operation_id);
        if (!operation) continue;
        if(operation.deleted&&this.store.profile.role!=='admin'){await this.store.reject(operation,'Solo un Administrador puede eliminar auditorías.');rejected++;v=await this.store.get();continue;}
        const author = v.base[keyOf(operation)]?.created_by;
        if (
          !canWrite(this.store.profile, operation) ||
          (this.store.profile.role === "auditor" &&
            author &&
            author !== this.store.user)
        ) {
          retained++;
          continue;
        }
        try {
        const { record, files } = await mediaWire(operation);
        if (files.size && this.remote.usage) {
          const usage = await this.remote.usage();
          const bytes = [...files.values()].reduce((n, b) => n + b.size, 0);
          if (usage.storageBytes + bytes > 0.95 * 1024 ** 3)
            throw Error(
              "Se detuvo el envío antes del límite de almacenamiento gratuito. Guardá un respaldo y consultá al administrador; no se contrata espacio automáticamente.",
            );
        }
        if (
          record.kind === "audit" &&
          record.expected_revision === 0 &&
          files.size
        ) {
          // Stable reservation id survives interrupted uploads and retried requests.
          if (!operation.reserve_id) {
            operation.reserve_id = crypto.randomUUID();
            await this.store.mutate((x) => {
              x.pending.find(
                (p) => p.operation_id === operation.operation_id,
              ).reserve_id = operation.reserve_id;
            });
          }
          const reserved = await this.remote.commit({
            ...withoutMedia(record),
            operation_id: operation.reserve_id,
          });
          if (reserved.conflict) {
            await this.store.conflict(
              operation,
              await this.conflictRecord(reserved.record),
            );
            continue;
          }
          record.expected_revision = reserved.record.revision;
        }
        for (const [path, blob] of files) {
          if (this.stopped) return;
          await this.remote.upload(path, blob);
        }
        if (this.stopped) return;
        const result = await this.remote.commit(record);
        if (result.conflict) {
          if(await this.acceptIdentical(operation,result.record,record)){
            confirmed++;v=await this.store.get();continue;
          }
          await this.store.conflict(
            operation,
            await this.conflictRecord(result.record),
          );
          continue;
        }
        await this.store.accept(operation, result.record);
        v = await this.store.get();
        }catch(error){
          if(error.code!=='42501' && Number(error.statusCode??error.status)!==403)throw error;
          // Confirm the account itself is still authorized before separating a
          // rejected operation. An expired/revoked session must keep its queue.
          this.store.profile=await this.remote.profile();
          if(operation.kind==='audit' && !operation.deleted){
            // A branch grant may be restored later. Keep the same operation,
            // signature bytes and dependencies available for a safe retry.
            retained++;v=await this.store.get();
          }else{
            await this.store.reject(operation,error.message||'Operación rechazada por permisos del servidor.');
            rejected++;v=await this.store.get();
          }
        }
      }
      if (this.stopped) return;
      await this.store.reconcile(await this.remote.pull());
      this.failures = 0;
      await this.onData();
      v = await this.store.get();
      await this.status(
        v.conflicts.length
          ? "conflict"
          : v.pending.length
            ? "pending"
            : "synced",
        rejected?`${rejected} operación(es) rechazada(s) conservada(s) en la copia de recuperación. Las demás operaciones válidas continúan sincronizándose.`:retained
          ? `${retained} cambio(s) retenido(s) por permisos actuales. No se eliminaron ni se enviaron; los demás registros autorizados se procesaron.`
          : unverified?`${unverified} conflicto(s) no pudieron verificarse con sus originales. Ambas versiones y los cambios pendientes se conservan para revisión.`:confirmed?`${confirmed} operación(es) ya estaban guardadas de forma idéntica en CAPO. Se verificaron sus originales y se conservaron las copias locales, sin sobrescribir datos.`:"",
      );
    } catch (e) {
      if (!this.stopped) {
        this.failures++;
        await this.status(
          "error",
          e.message || "No se pudo sincronizar.",
          e.code,
        );
        clearTimeout(this.retry);
        if (!this.stopped)
          this.retry = setTimeout(
            () => this.run(),
            Math.min(60000, 2000 * 2 ** Math.min(this.failures, 5)),
          );
      }
    }
  }
  async conflictRecord(record) {
    return record && this.remote.hydrate ? this.remote.hydrate(record) : record;
  }
  async acceptIdentical(operation, remote, wire) {
    if(!remote || keyOf(operation)!==keyOf(remote) ||
      (operation.branch_id??null)!==(remote.branch_id??null) ||
      !!operation.deleted!==!!remote.deleted)return false;
    const record=wire||(await mediaWire(operation)).record;
    if(!equal(record.payload,remote.payload))return false;
    // No commit, no merge and no overwritten fields. Hydration verifies that
    // the remote originals exist and match their immutable hashes and sizes.
    const verified=await this.conflictRecord(remote);
    return this.store.accept(operation,verified,{equivalent:true});
  }
  start() {
    this.unsubscribe = this.remote.subscribe(() => this.run());
    this.onlineListener = () => this.run();
    window.addEventListener("online", this.onlineListener);
    window.addEventListener("offline", this.onlineListener);
    this.interval = setInterval(() => this.run(), 30000);
    this.store.onchange = () => this.run();
    return this.run();
  }
  async stop() {
    this.stopped = true;
    clearTimeout(this.retry);
    clearInterval(this.interval);
    this.unsubscribe?.();
    if (this.onlineListener) {
      window.removeEventListener("online", this.onlineListener);
      window.removeEventListener("offline", this.onlineListener);
    }
    await this.running;
  }
}
