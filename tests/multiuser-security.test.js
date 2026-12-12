import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
const admin = "10000000-0000-4000-8000-000000000001",
  auditor = "10000000-0000-4000-8000-000000000002",
  direction = "10000000-0000-4000-8000-000000000003",
  outsider = "10000000-0000-4000-8000-000000000004";
const branch = "20000000-0000-4000-8000-000000000001",
  other = "20000000-0000-4000-8000-000000000002",
  audit = "30000000-0000-4000-8000-000000000001";
test("Postgres real local: RLS, roles, sucursales, CAS, idempotencia, Storage, revocación y permisos propios", async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth; create schema storage;
 create table auth.users(id uuid primary key,deleted_at timestamptz,is_anonymous boolean default false,email_confirmed_at timestamptz default now(),banned_until timestamptz);create table auth.sessions(id uuid primary key,user_id uuid);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('session_id',current_setting('request.jwt.claim.sub',true))$$;
 grant usage on schema auth to authenticated;grant execute on all functions in schema auth to authenticated;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text,metadata jsonb);alter table storage.objects enable row level security;grant usage on schema storage to authenticated;grant select,insert,update,delete on storage.objects to authenticated;
 insert into storage.buckets values('capo-evidence','capo-evidence',false,20971520,array['image/jpeg','image/png','image/webp','video/mp4','video/webm','video/quicktime','video/3gpp','video/ogg']);
 create publication supabase_realtime;`);
    await db.exec(
      await readFile(
        "supabase/migrations/20261212160552_capo_multiuser.sql",
        "utf8",
      ),
    );
    for (const [id, role] of [
      [admin, "admin"],
      [auditor, "auditor"],
      [direction, "direction"],
    ]) {
      await db.query("insert into auth.users values($1)", [id]);
      await db.query("insert into auth.sessions values($1,$1)", [id]);
    }
    await db.query("insert into auth.users values($1)", [outsider]);
    await db.query("insert into auth.sessions values($1,$1)", [outsider]);
    for (const [id, role] of [
      [admin, "admin"],
      [auditor, "auditor"],
      [direction, "direction"],
    ])
      await db.query(
        "insert into public.capo_members(user_id,display_name,role) values($1,$2,$3)",
        [id, role, role],
      );
    for (const id of [auditor, direction])
      await db.query(
        "insert into public.capo_branch_access values($1,$2,$3,true)",
        [id, branch, id === auditor],
      );
    const as = async (id) => {
      await db.exec("reset role");
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
        id || "",
      ]);
      await db.exec("set role authenticated");
    };
    const commit = async (
      kind,
      id,
      b,
      p,
      expected = 0,
      op = crypto.randomUUID(),
      deleted = false,
    ) =>
      (
        await db.query(
          "select public.capo_commit($1,$2,$3,$4,$5,$6,$7) result",
          [op, kind, id, b, p, expected, deleted],
        )
      ).rows[0].result;
    await as(admin);
    await commit("branch", branch, null, { id: branch, name: "Sintética A" });
    await commit("branch", other, null, { id: other, name: "Sintética B" });
    await as(auditor);
    assert.equal(
      (await db.query("select * from public.capo_records")).rows.length,
      1,
    );
    const payload = { id: audit, branchId: branch, status: "draft", items: [] },
      op = crypto.randomUUID();
    const first = await commit("audit", audit, branch, payload, 0, op);
    assert.equal(first.record.revision, 1);
    assert.deepEqual(
      await commit("audit", audit, branch, payload, 0, op),
      first,
    );
    await assert.rejects(
      commit(
        "audit",
        audit,
        branch,
        { ...payload, general: "cambiado" },
        0,
        op,
      ),
      /otro contenido/,
    );
    assert.equal(
      (
        await commit(
          "audit",
          audit,
          branch,
          { ...payload, general: "conflicto" },
          0,
        )
      ).conflict,
      true,
    );
    assert.equal(
      (
        await commit(
          "audit",
          audit,
          branch,
          { ...payload, general: "nuevo" },
          1,
        )
      ).record.revision,
      2,
    );
    await assert.rejects(
      commit("audit", crypto.randomUUID(), other, {
        ...payload,
        branchId: other,
      }),
    );
    await assert.rejects(
      db.query("update public.capo_records set revision=99"),
    );
    await assert.rejects(
      db.query("update public.capo_members set role='admin'"),
    );
    await assert.rejects(
      db.query("select public.capo_set_member($1,$2,$3,true,$4)", [
        auditor,
        "auto",
        "admin",
        [],
      ]),
    );
    await db.query(
      "insert into storage.objects(bucket_id,name) values('capo-evidence',$1)",
      [audit + "/" + "a".repeat(64)],
    );
    await assert.rejects(
      db.query(
        "insert into storage.objects(bucket_id,name) values('capo-evidence',$1)",
        [crypto.randomUUID() + "/" + "b".repeat(64)],
      ),
    );
    await assert.rejects(
      db.query(
        "insert into storage.objects(bucket_id,name) values('capo-evidence','invalido/archivo')",
      ),
    );
    await as(direction);
    await assert.rejects(commit("audit", audit, branch, payload, 0, op));
    assert.equal(
      (await db.query("select public.capo_check_report($1) allowed", [[audit]]))
        .rows[0].allowed,
      true,
    );
    await assert.rejects(
      db.query("select public.capo_check_report($1)", [[crypto.randomUUID()]]),
    );
    assert.equal(
      (await db.query("select * from public.capo_records")).rows.length,
      2,
    );
    assert.equal(
      (await db.query("select * from storage.objects")).rows.length,
      1,
    );
    await assert.rejects(commit("audit", audit, branch, payload, 2));
    await assert.rejects(
      db.query(
        "insert into storage.objects(bucket_id,name) values('capo-evidence',$1)",
        [audit + "/" + "c".repeat(64)],
      ),
    );
    await as(outsider);
    assert.equal(
      (await db.query("select * from public.capo_records")).rows.length,
      0,
    );
    assert.equal(
      (await db.query("select * from storage.objects")).rows.length,
      0,
    );
    await assert.rejects(commit("audit", audit, branch, payload, 2));
    for (const condition of ["is_anonymous=true", "email_confirmed_at=null", "banned_until=now()+interval '1 day'", "deleted_at=now()"]) {
      await db.exec("reset role");
      await db.query(`update auth.users set ${condition} where id=$1`, [auditor]);
      await as(auditor);
      assert.equal((await db.query("select * from public.capo_records")).rows.length, 0);
      assert.equal((await db.query("select * from storage.objects")).rows.length, 0);
      await assert.rejects(commit("audit", audit, branch, payload, 0, op));
      await db.exec("reset role");
      await db.query("update auth.users set is_anonymous=false,email_confirmed_at=now(),banned_until=null,deleted_at=null where id=$1", [auditor]);
    }
    await as(admin);
    const snapshot = (await db.query("select public.capo_snapshot() value"))
      .rows[0].value;
    assert.equal(snapshot.members.length, 3);
    assert.equal(snapshot.records.length, 3);
    await db.query("select public.capo_set_member($1,$2,$3,true,$4)", [
      direction,
      "Lectura sin informes",
      "direction",
      [{ branch_id: branch, can_audit: false, can_report: false }],
    ]);
    await as(direction);
    assert.equal(
      (await db.query("select * from public.capo_records")).rows.length,
      2,
    );
    await assert.rejects(
      db.query("select public.capo_check_report($1)", [[audit]]),
    );
    await as(admin);
    await assert.rejects(
      db.query("select public.capo_set_member($1,$2,$3,true,$4)", [
        admin,
        "yo",
        "admin",
        [],
      ]),
    );
    await db.query("select public.capo_set_member($1,$2,$3,false,$4)", [
      auditor,
      "desactivado",
      "auditor",
      [],
    ]);
    await as(auditor);
    assert.equal(
      (await db.query("select * from public.capo_records")).rows.length,
      0,
    );
    assert.equal(
      (await db.query("select * from storage.objects")).rows.length,
      0,
    );
    await assert.rejects(commit("audit", audit, branch, payload, 2));
    await db.exec("reset role");
    assert.equal(
      (await db.query("select public from storage.buckets")).rows[0].public,
      false,
    );
    const rls = (
      await db.query(
        "select relname,relrowsecurity from pg_class where relname like 'capo_%' and relkind='r'",
      )
    ).rows;
    assert.ok(rls.every((r) => r.relrowsecurity));
    await db.exec("set role anon");
    await assert.rejects(db.query("select * from public.capo_records"));
    await assert.rejects(commit("audit", audit, branch, payload, 2));
  } finally {
    await db.close();
  }
});
