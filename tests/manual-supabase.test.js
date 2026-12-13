import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { PGlite } from "@electric-sql/pglite";
const root = "manual-supabase/",
  url = "https://supabase.com/dashboard/project/pvbrrjaceohzievqhqjp/sql/new";
const names = [
  "01_esquema.sql",
  "02_seguridad_rpc.sql",
  "03_politicas_storage.sql",
  "04_permisos_realtime.sql",
  "05_primer_administrador.sql",
];
const admin = "10000000-0000-4000-8000-000000000001";
const load = async (name) =>
  (await readFile(root + name, "utf8"))
    .replace("PEGAR_URL_ACTUAL_DEL_SQL_EDITOR", url)
    .replace("PEGAR_UUID_AUTH_DE_ALEJANDRO", admin)
    .replace("PEGAR_CORREO_AUTH_DE_ALEJANDRO", "owner@example.test");
const fixture = `create role anon;create role authenticated;create schema auth;create schema storage;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,deleted_at timestamptz,is_anonymous boolean default false,banned_until timestamptz);
create table auth.sessions(id uuid primary key,user_id uuid);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}')$$;
grant usage on schema auth to authenticated;grant execute on all functions in schema auth to authenticated;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text,metadata jsonb);alter table storage.objects enable row level security;
grant usage on schema storage to authenticated;grant select,insert,update,delete on storage.objects to authenticated;
create publication supabase_realtime;
alter default privileges in schema public grant all on tables to anon,authenticated;
alter default privileges in schema public grant execute on functions to anon,authenticated;`;
const bucket = `insert into storage.buckets values('capo-evidence','capo-evidence',false,20971520,array['image/jpeg','image/png','image/webp','video/mp4','video/webm','video/quicktime','video/3gpp','video/ogg']);`;
async function rejectRollback(db, sql, pattern) {
  await assert.rejects(db.exec(sql), pattern);
  await db.exec("rollback");
}
test("paquete manual: generación reproducible, fases atómicas, RLS cerrada, reintento y recuperación sin borrar", async () => {
  execFileSync(process.execPath, ["scripts/prepare-manual.mjs", "--check"]);
  const db = new PGlite();
  try {
    await db.exec(fixture);
    await rejectRollback(
      db,
      (await load(names[0])).replace(
        url,
        url.replace("pvbrrjaceohzievqhqjp", "otroproyecto"),
      ),
      /Confirmar primero/,
    );
    assert.equal(
      (await db.query("select to_regclass('public.capo_members') as t")).rows[0]
        .t,
      null,
    );
    await db.exec(await load(names[0]));
    await db.exec(await load(names[0]));
    await db.exec(
      await readFile(root + "01_verificar_solo_lectura.sql", "utf8"),
    );
    const patSource = await readFile("scripts/configure-capo-pat.py", "utf8");
    const metadataSql = patSource.match(/METADATA_SQL = """([\s\S]*?)"""/)[1];
    await db.exec("begin read only");
    const metadata = (await db.query(metadataSql)).rows[0].verification;
    assert.equal(metadata.step_01.step, "01");
    assert.equal(metadata.step_01.project_ref, "pvbrrjaceohzievqhqjp");
    assert.deepEqual(metadata.steps, ["01"]);
    assert.equal(Object.keys(metadata.rls).length, 5);
    assert.ok(Object.values(metadata.rls).every(value => value === true));
    assert.deepEqual(metadata.counts, {members: 0, records: 0, operations: 0, activity: 0});
    await db.exec("rollback");
    // A failure at the end must undo even functions created earlier in this phase.
    await rejectRollback(
      db,
      (await load(names[1])).replace(
        "$capo_body_02$;",
        "select definitely_missing_function();\n$capo_body_02$;",
      ),
      /definitely_missing_function/,
    );
    assert.equal(
      (
        await db.query(
          "select count(*)::int n from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='capo_private'",
        )
      ).rows[0].n,
      0,
    );
    await db.exec(await load(names[1]));
    const intermediate = await db.query(
      "select bool_or(has_function_privilege('anon',p.oid,'execute') or has_function_privilege('authenticated',p.oid,'execute')) unsafe from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='capo_private' or (n.nspname='public' and p.proname like 'capo_%')",
    );
    assert.equal(intermediate.rows[0].unsafe, false);
    const phase2 = await db.exec(
      await readFile(root + "02_verificar_solo_lectura.sql", "utf8"),
    );
    assert.equal(
      phase2[1].rows.filter((r) => r.esquema === "capo_private").length,
      9,
    );
    assert.equal(
      phase2[1].rows.filter((r) => r.esquema === "public").length,
      5,
    );
    assert.ok(
      phase2[1].rows.every(
        (r) =>
          r.search_path_fijo &&
          !r.anon_execute &&
          !r.authenticated_execute &&
          r.security_definer === (r.esquema === "capo_private"),
      ),
    );
    await rejectRollback(db, await load(names[2]), /bucket|Storage/i);
    assert.equal(
      (
        await db.query(
          "select count(*)::int n from capo_private.install_steps where step='03'",
        )
      ).rows[0].n,
      0,
    );
    await db.exec(bucket); // Dashboard/API emulated only inside the embedded test database.
    await db.exec(await load(names[2]));
    await db.exec(
      await readFile(root + "03_verificar_solo_lectura.sql", "utf8"),
    );
    await db.exec(await load(names[3]));
    // Forward review preserves phase 01 and the platform event trigger while
    // preventing it from being exposed as a client RPC.
    await db.exec("create function public.rls_auto_enable() returns event_trigger language plpgsql security definer set search_path=pg_catalog as $$begin null; end;$$; grant execute on function public.rls_auto_enable() to public,anon,authenticated;");
    const firstPhase = (await db.query("select * from capo_private.install_steps where step='01'")).rows[0];
    const review = await readFile('supabase/migrations/20261213014256_capo_security_review.sql', 'utf8');
    await db.exec(review);
    await db.exec(review);
    assert.deepEqual((await db.query("select * from capo_private.install_steps where step='01'")).rows[0], firstPhase);
    assert.equal((await db.query("select has_function_privilege('anon','public.rls_auto_enable()','execute') allowed")).rows[0].allowed, false);
    assert.equal((await db.query("select count(*)::int n from pg_indexes where schemaname='public' and indexname in ('capo_activity_actor','capo_operations_actor','capo_records_created_by','capo_records_updated_by')")).rows[0].n, 4);
    const verify = await db.exec(
      await readFile(root + "04_verificar_solo_lectura.sql", "utf8"),
    );
    assert.deepEqual(verify.at(-1).rows[0], {
      anon_select: false,
      authenticated_select: true,
      authenticated_insert: false,
      puede_autopromoverse: false,
      puede_ver_registro_privado: false,
    });
    await rejectRollback(db, await load(names[4]), /cuenta/);
    await db.query(
      "insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())",
      [admin, "owner@example.test"],
    );
    await db.exec(await load(names[4]));
    for (const name of names) await db.exec(await load(name));
    assert.equal(
      (await db.query("select count(*)::int n from public.capo_members"))
        .rows[0].n,
      1,
    );
    assert.equal(
      (await db.query("select count(*)::int n from public.capo_activity"))
        .rows[0].n,
      1,
    );
    await db.exec(
      await readFile(root + "05_verificar_solo_lectura.sql", "utf8"),
    );
    const outsider = "10000000-0000-4000-8000-000000000004";
    await db.query(
      "insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())",
      [outsider, "outsider@example.test"],
    );
    for (const id of [admin, outsider]) {
      await db.query("insert into auth.sessions values($1,$1)", [id]);
      await db.exec(
        (await readFile(root + "06_verificar_sesion_rls_rollback.sql", "utf8"))
          .replace("PEGAR_URL_ACTUAL_DEL_SQL_EDITOR", url)
          .replace("PEGAR_UUID_AUTH_CUENTA_DE_PRUEBA", id),
      );
    }
    await db.exec(
      await load("recuperacion/90_bloquear_acceso_conservar_datos.sql"),
    );
    assert.equal(
      (
        await db.query(
          "select has_table_privilege('authenticated','public.capo_records','select') allowed",
        )
      ).rows[0].allowed,
      false,
    );
    await db.exec(
      "update storage.buckets set public=true where id='capo-evidence'",
    );
    await rejectRollback(
      db,
      await load("recuperacion/91_reabrir_tras_revision.sql"),
      /bucket/,
    );
    await db.exec(
      "update storage.buckets set public=false where id='capo-evidence'",
    );
    await db.exec(await load("recuperacion/91_reabrir_tras_revision.sql"));
    assert.equal(
      (
        await db.query(
          "select has_table_privilege('authenticated','public.capo_records','select') allowed",
        )
      ).rows[0].allowed,
      true,
    );
    assert.equal(
      (await db.query("select count(*)::int n from public.capo_members"))
        .rows[0].n,
      1,
    );
  } finally {
    await db.close();
  }
});
test("instalación manual se detiene ante objetos CAPO previos desconocidos", async () => {
  const db = new PGlite();
  try {
    await db.exec(fixture);
    await db.exec(
      "create table public.capo_legacy(id int);insert into public.capo_legacy values(42)",
    );
    await rejectRollback(db, await load(names[0]), /objetos CAPO previos/);
    assert.equal(
      (await db.query("select id from public.capo_legacy")).rows[0].id,
      42,
    );
  } finally {
    await db.close();
  }
});
