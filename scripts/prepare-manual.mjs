import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
const root = "manual-supabase";
const project = "pvbrrjaceohzievqhqjp";
const canonical = "supabase/migrations/20261212160552_capo_multiuser.sql";
const sql = await readFile(canonical, "utf8");
const section = (name) => {
  const start = sql.indexOf(`-- SECTION ${name}:`);
  if (start < 0) throw Error("Sección no encontrada: " + name);
  const next = sql.indexOf("-- SECTION ", start + 12);
  return sql.slice(start, next < 0 ? undefined : next).trim();
};
const sha = (v) => createHash("sha256").update(v).digest("hex");
const privateDeny =
  "revoke all on all functions in schema capo_private from public,anon,authenticated;";
const publicDeny = `revoke all on function public.capo_commit(uuid,text,uuid,uuid,jsonb,bigint,boolean),public.capo_set_member(uuid,text,text,boolean,jsonb),public.capo_snapshot(),public.capo_usage(),public.capo_check_report(uuid[]) from public,anon,authenticated;`;
const supportGrants = `grant execute on function capo_private.snapshot(),capo_private.usage(),capo_private.check_report(uuid[]),public.capo_snapshot(),public.capo_usage(),public.capo_check_report(uuid[]) to authenticated;`;
const bodies = {
  "01": section("01"),
  "02": [section("02"), section("02B"), privateDeny, publicDeny].join("\n\n"),
  "03": [section("03"), privateDeny, publicDeny].join("\n\n"),
  "04": [section("04"), supportGrants, "notify pgrst,'reload schema';"].join(
    "\n\n",
  ),
  "05": `-- Completar estos valores en SQL Editor, nunca enviar contraseñas ni tokens.
do $bootstrap$
declare account_text text := 'PEGAR_UUID_AUTH_DE_ALEJANDRO';
 expected_email text := 'PEGAR_CORREO_AUTH_DE_ALEJANDRO';
 account uuid;
begin
 if account_text !~ '^[0-9a-fA-F-]{36}$' or expected_email like 'PEGAR_%' then raise exception 'Completar UUID y correo del primer administrador creado en Auth Users'; end if;
 account:=account_text::uuid;
 if not exists(select 1 from auth.users where id=account and lower(email)=lower(expected_email) and email_confirmed_at is not null and deleted_at is null and coalesce(is_anonymous,false)=false and (banned_until is null or banned_until<now())) then raise exception 'La cuenta no existe, no coincide, no está confirmada o está bloqueada'; end if;
 if exists(select 1 from public.capo_members where role='admin' and active and user_id<>account) then raise exception 'Ya hay otro administrador; usar la administración de CAPO, no este bootstrap'; end if;
 insert into public.capo_members(user_id,display_name,role,active) values(account,'Alejandro','admin',true) on conflict(user_id) do update set display_name=excluded.display_name,role='admin',active=true,updated_at=now();
 insert into public.capo_activity(actor,action,detail) values(account,'bootstrap_admin',jsonb_build_object('channel','manual SQL Editor','database_role',current_user));
end;$bootstrap$;`,
};
const output = new Map();
const guard = `
 -- Confirmación humana, no una prueba criptográfica de identidad del servidor.
 -- Copiar AQUÍ la URL visible de SQL Editor del proyecto CAPO, sin parámetros.
 if dashboard_url !~ '^https://supabase\\.com/dashboard/project/${project}/sql(/[^?#]*)?$' then
  raise exception 'Confirmar primero la URL del SQL Editor de CAPO: ${project}';
 end if;
 server_ref=nullif(current_setting('supabase.project_ref',true),'');
 if server_ref is not null and server_ref<>'${project}' then raise exception 'El servidor informa otro proyecto'; end if;
 if to_regclass('auth.sessions') is null or to_regclass('storage.objects') is null then raise exception 'No es el esquema Supabase esperado'; end if;
 perform pg_advisory_xact_lock(hashtextextended('capo-install-${project}',0));
`;
function wrap(step, body, previous, { initial = false, repeat = false } = {}) {
  const hash = sha(body);
  const prepare = initial
    ? `
 if to_regclass('capo_private.install_steps') is null then
  if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where (n.nspname='public' and c.relname like 'capo\\_%' escape '\\') or n.nspname='capo_private')
   or exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where (n.nspname='public' and p.proname like 'capo\\_%' escape '\\') or n.nspname='capo_private') then raise exception 'Hay objetos CAPO previos sin registro: detenerse y revisar 00; no borrar'; end if;
  create schema if not exists capo_private;
  revoke all on schema capo_private from public,anon,authenticated;
  create table capo_private.install_steps(step text primary key,project_ref text not null check(project_ref='${project}'),code_sha256 text not null,applied_at timestamptz not null default now(),database_role text not null default current_user);
  alter table capo_private.install_steps enable row level security;
  revoke all on capo_private.install_steps from public,anon,authenticated;
 end if;
`
    : `if to_regclass('capo_private.install_steps') is null then raise exception 'Ejecutar y verificar 01 primero'; end if;`;
  const dependency = previous
    ? `if not exists(select 1 from capo_private.install_steps where step='${previous}' and project_ref='${project}' and code_sha256='${sha(bodies[previous])}') then raise exception 'Falta el paso ${previous} de esta misma versión del paquete'; end if;`
    : "";
  return `-- CAPO ${project} exclusivamente. Paquete manual v1. Leer README.md.
-- No ejecutar contra otro proyecto. Rellenar solo dashboard_url, sin secretos.
begin;
set local lock_timeout='5s';
set local statement_timeout='90s';
do $capo_install$
declare dashboard_url text := 'PEGAR_URL_ACTUAL_DEL_SQL_EDITOR'; server_ref text; previous_hash text;
begin
${guard}
${prepare}
 if exists(select 1 from capo_private.install_steps where project_ref<>'${project}') then raise exception 'Registro ligado a otro proyecto'; end if;
${dependency}
 select code_sha256 into previous_hash from capo_private.install_steps where step='${step}';
 if previous_hash is not null and previous_hash<>'${hash}' then raise exception 'El paso ${step} fue aplicado con otro contenido: no sobrescribir; revisar migración de actualización'; end if;
${repeat ? "" : `if previous_hash='${hash}' then raise notice 'Paso ${step} ya aplicado: no se repite'; return; end if;`}
 execute $capo_body_${step}$
${body}
$capo_body_${step}$;
 insert into capo_private.install_steps(step,project_ref,code_sha256) values('${step}','${project}','${hash}') on conflict(step) do update set applied_at=now(),database_role=current_user;
end;$capo_install$;
commit;
select step,project_ref,code_sha256,applied_at from capo_private.install_steps where step='${step}';
`;
}
for (const [step, label] of [
  ["01", "esquema"],
  ["02", "seguridad_rpc"],
  ["03", "politicas_storage"],
  ["04", "permisos_realtime"],
  ["05", "primer_administrador"],
])
  output.set(
    `${step}_${label}.sql`,
    wrap(
      step,
      bodies[step],
      step === "01" ? null : String(Number(step) - 1).padStart(2, "0"),
      { initial: step === "01" },
    ),
  );
output.set(
  "05_verificar_solo_lectura.sql",
  `-- Esperado: exactamente un administrador activo y ningún permiso de sucursal necesario para él.\nselect user_id,display_name,role,active from public.capo_members where role='admin';\nselect count(*) as administradores_activos from public.capo_members where role='admin' and active;\nselect step,project_ref,applied_at from capo_private.install_steps where step='05';\n`,
);
const inventory = `select step,project_ref,applied_at from capo_private.install_steps order by step;`;
const rls = `select c.relname,c.relrowsecurity as rls from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in ('capo_members','capo_branch_access','capo_records','capo_operations','capo_activity') order by c.relname;`;
const functions = `select n.nspname as esquema,p.proname,p.prosecdef as security_definer,has_function_privilege('anon',p.oid,'execute') as anon_execute,has_function_privilege('authenticated',p.oid,'execute') as authenticated_execute,coalesce(p.proconfig @> array['search_path=""'],false) as search_path_fijo from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='capo_private' or (n.nspname='public' and p.proname like 'capo\\_%' escape '\\') order by 1,2;`;
output.set(
  "01_verificar_solo_lectura.sql",
  `-- Esperado: cinco tablas con rls=true; cero filas de negocio.\n${inventory}\n${rls}\nselect 'members' as tabla,count(*) from public.capo_members union all select 'records',count(*) from public.capo_records union all select 'operations',count(*) from public.capo_operations union all select 'activity',count(*) from public.capo_activity;\n`,
);
output.set(
  "02_verificar_solo_lectura.sql",
  `-- Esperado: 9 funciones privadas, 5 públicas, anon_execute=false y authenticated_execute=false en todas.\n${inventory}\n${functions}\nselect schemaname,tablename,policyname,roles,cmd from pg_policies where schemaname='public' and tablename like 'capo\\_%' escape '\\' order by tablename,policyname;\n`,
);
output.set(
  "03_verificar_solo_lectura.sql",
  `-- Esperado: bucket PRIVADO, 20971520 bytes, 8 MIME; dos políticas CAPO SELECT/INSERT.\n${inventory}\nselect id,public,file_size_limit,allowed_mime_types from storage.buckets where id='capo-evidence';\nselect policyname,roles,cmd,qual,with_check from pg_policies where schemaname='storage' and tablename='objects' and policyname in ('capo_evidence_read','capo_evidence_insert') order by policyname;\n`,
);
output.set(
  "04_verificar_solo_lectura.sql",
  `-- Esperado: las cinco tablas con RLS, anon_execute=false; helpers/RPC autenticados habilitados.\n${inventory}\n${rls}\n${functions}\nselect schemaname,tablename from pg_publication_tables where pubname='supabase_realtime' and tablename='capo_records';\nselect has_table_privilege('anon','public.capo_records','SELECT') as anon_select,has_table_privilege('authenticated','public.capo_records','SELECT') as authenticated_select,has_table_privilege('authenticated','public.capo_records','INSERT') as authenticated_insert,has_table_privilege('authenticated','public.capo_members','UPDATE') as puede_autopromoverse,has_table_privilege('authenticated','capo_private.install_steps','SELECT') as puede_ver_registro_privado;\n`,
);
const lock = `revoke all on public.capo_members,public.capo_branch_access,public.capo_records,public.capo_operations,public.capo_activity from public,anon,authenticated;
revoke usage on schema capo_private from public,anon,authenticated;
${privateDeny}
${publicDeny}`;
const resume = `do $check$ begin if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in ('capo_members','capo_branch_access','capo_records','capo_operations','capo_activity') and not c.relrowsecurity) then raise exception 'No reabrir: RLS deshabilitado'; end if; end;$check$;
do $bucket$ begin if not exists(select 1 from storage.buckets where id='capo-evidence' and public=false and file_size_limit=20971520 and allowed_mime_types @> array['image/jpeg','image/png','image/webp','video/mp4','video/webm','video/quicktime','video/3gpp','video/ogg']::text[] and cardinality(allowed_mime_types)=8) then raise exception 'No reabrir: revisar bucket privado y límites'; end if; end;$bucket$;
grant usage on schema capo_private to authenticated;
grant select on public.capo_members,public.capo_branch_access,public.capo_records,public.capo_activity to authenticated;
${section("04")}
${supportGrants}`;
output.set(
  "recuperacion/90_bloquear_acceso_conservar_datos.sql",
  wrap("90", lock, "04", { repeat: true }),
);
output.set(
  "recuperacion/91_reabrir_tras_revision.sql",
  wrap("91", resume, "04", { repeat: true }),
);
let handler = await readFile(
  "supabase/functions/capo-admin/handler.js",
  "utf8",
);
handler = handler
  .replace(/^import[^\n]+capo-project[^\n]+\n/, "")
  .replace("export function makeAdminHandler", "function makeAdminHandler");
output.set(
  "edge/capo-admin.ts",
  `// Generado desde el handler probado. Solo CAPO. No contiene secretos.\nimport {createClient} from 'npm:@supabase/supabase-js@2.120.0';\nconst PROJECT_URL='https://${project}.supabase.co';\n${handler}\nDeno.serve(makeAdminHandler({getEnv:key=>Deno.env.get(key) ?? ({CAPO_ALLOWED_ORIGIN:'https://aliasjohel.github.io',CAPO_APP_URL:'https://aliasjohel.github.io/capo-auditorias-candidata/'})[key],createClient}));\n`,
);
const check = process.argv.includes("--check");
for (const [name, content] of output) {
  const path = `${root}/${name}`;
  if (check) {
    if ((await readFile(path, "utf8")) !== content)
      throw Error("Paquete desactualizado: " + path);
  } else {
    await mkdir(path.slice(0, path.lastIndexOf("/")), { recursive: true });
    await writeFile(path, content);
  }
}
const staticNames = [
  "00_preflight_solo_lectura.sql",
  "06_verificar_sesion_rls_rollback.sql",
  "README.md",
  "CONFIGURACION.md",
  "PRUEBAS-REALES.md",
  "RESULTADOS-LOCALES.md",
];
const staticEntries = await Promise.all(
  staticNames.map(async (name) => [
    name,
    sha(await readFile(`${root}/${name}`, "utf8")),
  ]),
);
const manifest = {
  package: "capo-v2-manual-v1",
  projectRef: project,
  canonical,
  canonicalSha256: sha(sql),
  files: Object.fromEntries(
    [...output].map(([k, v]) => [k, sha(v)]).concat(staticEntries),
  ),
};
const manifestText = JSON.stringify(manifest, null, 2) + "\n";
if (check) {
  if ((await readFile(`${root}/manifest.json`, "utf8")) !== manifestText)
    throw Error("Manifest desactualizado");
} else await writeFile(`${root}/manifest.json`, manifestText);
console.log(
  `${check ? "Verificado" : "Preparado"} paquete manual: ${output.size} archivos generados; proyecto ${project}. Sin conexión remota.`,
);
