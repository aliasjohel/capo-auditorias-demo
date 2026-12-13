"""Read-only verification after CAPO phases 02-04; never reconfigures MCP.

Loads the existing DPAPI credential in memory. No token arguments or exports.
"""
import importlib.util
import json
from pathlib import Path
import sys

spec = importlib.util.spec_from_file_location('capo_pat', Path(__file__).with_name('configure-capo-pat.py'))
pat = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pat)

EXPECTED = {
    '01': pat.STEP_HASH,
    '02': '79b4cbf016432251c0122faaa5ff0523db8103b3aa95f1f7efb7828593a9394b',
    '03': '5798a76efa77d7086822a655e492cad8a40988448dcb851116c70423eda3c4a7',
    '04': '16a2442e465675ba1cb0238fe371ac0a0baf958f7bfe6125db6ed79f0d5206da',
    'security_review_01': 'capo-security-review-v1',
}
SQL = """select jsonb_build_object(
 'steps',(select jsonb_agg(to_jsonb(i) order by i.step) from capo_private.install_steps i),
 'rls',(select jsonb_object_agg(c.relname,c.relrowsecurity) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in ('capo_activity','capo_branch_access','capo_members','capo_operations','capo_records')),
 'private_bucket',exists(select 1 from storage.buckets where id='capo-evidence' and public=false and file_size_limit=20971520),
 'realtime',exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='capo_records'),
 'direct_writes',exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in ('capo_activity','capo_branch_access','capo_members','capo_operations','capo_records') and (has_table_privilege('authenticated',c.oid,'INSERT') or has_table_privilege('authenticated',c.oid,'UPDATE') or has_table_privilege('authenticated',c.oid,'DELETE')))
) as verification"""


def verify(token, request=pat.request_json):
    identity = pat.project_identity(token, request)
    rows, _ = request(pat.QUERY_API, 'POST', token, {'query': SQL, 'read_only': True})
    if not isinstance(rows, list) or len(rows) != 1 or not isinstance(rows[0], dict):
        raise pat.SafeError('Formato de verificación inesperado; no se realizó ninguna escritura.')
    value = rows[0].get('verification')
    if not isinstance(value, dict):
        raise pat.SafeError('Metadatos de verificación incompletos.')
    steps = value.get('steps') or []
    by_step = {s.get('step'): s for s in steps}
    if len(by_step) != len(steps) or set(by_step) != set(EXPECTED):
        raise pat.SafeError('Las fases cambiaron; revisar el registro sin repetir migraciones.')
    for name, digest in EXPECTED.items():
        row = by_step[name]
        if row.get('project_ref') != pat.REF or row.get('code_sha256') != digest:
            raise pat.SafeError('Identidad o huella de una fase incorrecta; revisar sin modificar datos.')
    from datetime import datetime
    if datetime.fromisoformat(by_step['01'].get('applied_at', '').replace('Z', '+00:00')) != pat.STEP_DATE:
        raise pat.SafeError('La fecha original del paso 01 cambió.')
    if set(value.get('rls', {})) != {'capo_activity','capo_branch_access','capo_members','capo_operations','capo_records'} or not all(v is True for v in value['rls'].values()):
        raise pat.SafeError('RLS no coincide con las cinco tablas esperadas.')
    if value.get('private_bucket') is not True or value.get('realtime') is not True or value.get('direct_writes') is not False:
        raise pat.SafeError('Revisar Storage privado, Realtime o permisos directos; no se modificó nada.')
    return dict(identity, phases_verified=list(EXPECTED), step_01_unchanged=True,
                rls_tables=5, private_bucket=True, realtime=True, direct_client_writes=False,
                remote_writes=False, mcp_config_changed=False)


if __name__ == '__main__':
    try:
        if len(sys.argv) != 1:
            raise pat.SafeError('Este verificador no acepta argumentos ni credenciales en el comando.')
        report = pat.at_stage('CURRENT_DEVELOPMENT_VERIFY', lambda: verify(pat.load_token()))
        print(json.dumps(report, ensure_ascii=False, indent=2))
    except pat.SafeError as error:
        print(str(error), file=sys.stderr)
        sys.exit(1)
