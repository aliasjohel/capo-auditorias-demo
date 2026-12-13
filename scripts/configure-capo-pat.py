"""CAPO only. Encrypted Windows PAT + read-only API/MCP acceptance.

Never pass a token as an argument. --headers is an internal, piped Codex helper.
"""
import argparse
import ctypes
import http.client
from datetime import datetime, timezone
import getpass
import importlib.util
import json
import os
from pathlib import Path
import re
import ssl
import subprocess
import sys
import tempfile
import time
import unicodedata
import urllib.error
import urllib.request
import warnings

REF = 'pvbrrjaceohzievqhqjp'
ORG = 'htwovomlnqzstbedmrsr'
NAME = 'supabase-capo'
MCP = f'https://mcp.supabase.com/mcp?project_ref={REF}&read_only=true&features=database,docs'
MCP_DEVELOPMENT = f'https://mcp.supabase.com/mcp?project_ref={REF}'
PROJECT_API = f'https://api.supabase.com/v1/projects/{REF}'
QUERY_API = PROJECT_API + '/database/query'
PRIVATE = Path(os.environ.get('LOCALAPPDATA', str(Path.home() / 'AppData/Local'))) / 'CAPO-Codex'
TOKEN_FILE = PRIVATE / 'capo-desarrollo.dpapi'
PYTHON = Path(sys.executable).resolve()
CONFIG = Path.home() / '.codex/config.toml'
STEP_HASH = '3fb9844eb30a3d1c64ef3aa0d09dc099940fda3b75ce8c51fb8c29771879f245'
STEP_DATE = datetime.fromisoformat('2026-12-12T19:32:15.981555+00:00')
METADATA_SQL = """select jsonb_build_object(
 'step_01',(select jsonb_build_object('step',i.step,'project_ref',i.project_ref,'code_sha256',i.code_sha256,'applied_at',i.applied_at) from capo_private.install_steps i where i.step='01'),
 'steps',(select jsonb_agg(i.step order by i.step) from capo_private.install_steps i),
 'rls',(select jsonb_object_agg(c.relname,c.relrowsecurity) from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in ('capo_activity','capo_branch_access','capo_members','capo_operations','capo_records')),
 'counts',jsonb_build_object('members',(select count(*) from public.capo_members),'records',(select count(*) from public.capo_records),'operations',(select count(*) from public.capo_operations),'activity',(select count(*) from public.capo_activity))
) as verification"""


class SafeError(Exception):
    pass


class DiagnosticError(SafeError):
    pass


def at_stage(stage, operation):
    try:
        return operation()
    except DiagnosticError:
        raise
    except (Exception, KeyboardInterrupt) as error:
        diagnostic = {'stage': stage, 'exception_type': type(error).__name__,
                      'recorded_at': datetime.now(timezone.utc).isoformat(),
                      'credential_contents_recorded': False}
        code = getattr(error, 'errno', None)
        if isinstance(code, int):
            diagnostic['system_code'] = code
        try:
            if PRIVATE.is_dir() and not PRIVATE.is_symlink():
                atomic_private(PRIVATE / 'last-diagnostic.json', json.dumps(diagnostic, indent=2).encode('utf-8'))
        except Exception:
            pass
        # Our SafeError messages are constants/sanitized codes. Never emit raw
        # exceptions: JSONDecodeError and transport errors may embed responses.
        detail = str(error) if isinstance(error, SafeError) else ('Operación cancelada.' if isinstance(error, KeyboardInterrupt) else f'Fallo {type(error).__name__}; detalle sensible omitido.')
        raise DiagnosticError(f'Etapa {stage}: {detail}') from None


class PrivateArgumentParser(argparse.ArgumentParser):
    def error(self, message):
        # argparse's default echoes unknown arguments, which might be credentials.
        raise SafeError('Argumentos no admitidos. No colocar credenciales en el comando; usar la entrada privada o --configure --clipboard.')


def backend():
    here = Path(__file__).resolve().parent
    source = here / 'capo_config_private.py'
    if not source.exists():
        source = here / 'configure-capo-mcp.py'
    spec = importlib.util.spec_from_file_location('capo_config_private', source)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def validate_token(token):
    # Prefix rejects legacy/global PAT format, but project scope is confirmed in Dashboard.
    if not token:
        raise SafeError('La entrada quedó vacía. Usar --configure --clipboard para evitar el pegado en la consola.')
    if not token.startswith('sbp_fc'):
        raise SafeError('La entrada no tiene el prefijo oficial sbp_fc de un PAT restringido. No se mostrará su contenido.')
    # Supabase documents the prefix, not a fixed suffix length/encoding. Accept
    # opaque Bearer syntax (RFC 6750), not the previous guessed alphabet/length.
    if len(token) > 8192 or not re.fullmatch(r'sbp_fc[A-Za-z0-9._~+/\-]+=*', token) or token[6:] in ('.', '..', '...'):
        raise SafeError('El formato recibido está incompleto o contiene caracteres incompatibles. Usar --configure --clipboard; no enviar el valor por chat.')


def normalize_token_input(raw):
    if not isinstance(raw, str):
        raise SafeError('No se recibió texto de credencial.')
    if '\x16' in raw:
        raise SafeError('La consola capturó Ctrl+V como carácter de control, no como pegado. Usar --configure --clipboard.')
    # Whitespace from wrapping/copying is not part of an opaque Bearer token.
    # Do not remove quotes, labels, punctuation or other invisible characters.
    token = ''.join(c for c in raw if not c.isspace()).strip('\ufeff')
    if len(re.findall(r'(?:^|\s)sbp_fc', raw)) > 1:
        raise SafeError('La entrada parece contener más de una credencial; copiar solamente el PAT de CAPO.')
    validate_token(token)
    return token


def read_clipboard_text(api=None):
    """Read Unicode text and empty the current clipboard while holding its lock.

    Nothing is emitted to stdout, written to disk, passed in argv or put in env.
    Clipboard history/cloud copies are outside EmptyClipboard's guarantees.
    """
    if api is None:
        if os.name != 'nt':
            raise SafeError('El modo portapapeles requiere Windows.')
        user = ctypes.WinDLL('user32', use_last_error=True)
        kernel = ctypes.WinDLL('kernel32', use_last_error=True)
    else:
        user, kernel = api
    signatures = [
        (user.OpenClipboard, [ctypes.c_void_p], ctypes.c_int),
        (user.CloseClipboard, [], ctypes.c_int),
        (user.IsClipboardFormatAvailable, [ctypes.c_uint], ctypes.c_int),
        (user.GetClipboardData, [ctypes.c_uint], ctypes.c_void_p),
        (user.EmptyClipboard, [], ctypes.c_int),
        (kernel.GlobalSize, [ctypes.c_void_p], ctypes.c_size_t),
        (kernel.GlobalLock, [ctypes.c_void_p], ctypes.c_void_p),
        (kernel.GlobalUnlock, [ctypes.c_void_p], ctypes.c_int),
    ]
    for function, arguments, result in signatures:
        function.argtypes, function.restype = arguments, result
    for attempt in range(10):
        if user.OpenClipboard(None):
            break
        if attempt == 9:
            raise SafeError('El portapapeles está ocupado; no se leyó ni guardó ninguna credencial.')
        time.sleep(0.05)
    should_clear = False
    try:
        if not user.IsClipboardFormatAvailable(13):  # CF_UNICODETEXT
            raise SafeError('El portapapeles no contiene texto. Copiar el PAT existente cuando aparezca la indicación.')
        handle = user.GetClipboardData(13)
        if not handle:
            raise SafeError('Windows no permitió leer texto del portapapeles.')
        should_clear = True
        size = kernel.GlobalSize(handle)
        if size < 2 or size > 65536 or size % 2:
            raise SafeError('El contenido del portapapeles no tiene el tamaño esperado para una credencial.')
        pointer = kernel.GlobalLock(handle)
        if not pointer:
            raise SafeError('No se pudo bloquear la memoria del portapapeles.')
        try:
            text = ctypes.wstring_at(pointer, size // ctypes.sizeof(ctypes.c_wchar))
            if '\0' not in text:
                raise SafeError('El texto del portapapeles está incompleto.')
            return text.split('\0', 1)[0]
        finally:
            kernel.GlobalUnlock(handle)
    finally:
        cleared = user.EmptyClipboard() if should_clear else True
        closed = user.CloseClipboard()
        if not cleared or not closed:
            raise SafeError('No se pudo completar la limpieza del portapapeles; no se continuará con la credencial.')


def acquire_token(from_clipboard=False):
    if from_clipboard:
        input('Copiá ahora el PAT existente desde su fuente segura; volvé aquí y presioná Enter SIN pegarlo: ')
        raw = read_clipboard_text()
        print('Portapapeles actual leído y vaciado; la credencial no se muestra.')
    else:
        try:
            # Refuse getpass's fallback that might echo or read a pipeline.
            with warnings.catch_warnings():
                warnings.simplefilter('error', getpass.GetPassWarning)
                raw = getpass.getpass('PAT CAPO-desarrollo (oculto; si Ctrl+V falla, usar --clipboard): ')
        except getpass.GetPassWarning:
            raise SafeError('La consola no ofrece entrada oculta segura. Usar --configure --clipboard en una terminal local.') from None
    return normalize_token_input(raw)


def powershell_private(command, extra_env):
    env = dict(os.environ, **extra_env)
    env['PSModulePath'] = str(Path(os.environ['SystemRoot']) / 'System32/WindowsPowerShell/v1.0/Modules')
    executable = Path(os.environ['SystemRoot']) / 'System32/WindowsPowerShell/v1.0/powershell.exe'
    wrapped = """$ErrorActionPreference='Stop'
[Console]::OutputEncoding=New-Object System.Text.UTF8Encoding($false)
try {
""" + command + """
} catch {
 $safe=@{stage='CAPO_DACL';exception=$_.Exception.GetType().FullName;hresult=$_.Exception.HResult;ps=$PSVersionTable.PSVersion.ToString();culture=[System.Globalization.CultureInfo]::CurrentCulture.Name}
 [Console]::Error.WriteLine(($safe | ConvertTo-Json -Compress))
 exit 1
}
"""
    result = subprocess.run([str(executable), '-NoProfile', '-NonInteractive', '-Command', wrapped],
                            env=env, capture_output=True, timeout=30, creationflags=0x08000000)
    if result.returncode:
        detail = ''
        try:
            diagnostic = json.loads(result.stderr.decode('utf-8').strip())
            if diagnostic.get('stage') == 'CAPO_DACL':
                # Report codes only, never commands, paths, environment or credentials.
                detail = f" Código {int(diagnostic['hresult'])}; PowerShell {diagnostic['ps']}; cultura {diagnostic['culture']}."
        except (ValueError, KeyError, TypeError, UnicodeError):
            pass
        raise SafeError('No se pudo verificar la DACL privada; no se solicitará el PAT ni se usará texto plano.' + detail)


def protect_private_directory(directory):
    if directory.is_symlink():
        raise SafeError('La carpeta privada no puede ser un enlace.')
    directory.mkdir(parents=True, exist_ok=True)
    powershell_private("""
$path=$env:CAPO_PRIVATE_DIRECTORY
$sid=[System.Security.Principal.WindowsIdentity]::GetCurrent().User
$owner=[System.IO.Directory]::GetAccessControl($path,[System.Security.AccessControl.AccessControlSections]::Owner).GetOwner([System.Security.Principal.SecurityIdentifier])
if ($owner.Value -ne $sid.Value) { throw 'CAPO_OWNER_MISMATCH' }
# Access loads only the DACL. Never load/write SACL, owner or group.
$acl=[System.IO.Directory]::GetAccessControl($path,[System.Security.AccessControl.AccessControlSections]::Access)
$system=New-Object System.Security.Principal.SecurityIdentifier('S-1-5-18')
$inherit=[System.Security.AccessControl.InheritanceFlags]'ContainerInherit,ObjectInherit'
$propagate=[System.Security.AccessControl.PropagationFlags]::None
$full=[System.Security.AccessControl.FileSystemRights]::FullControl
function Test-CapoDacl($candidate) {
 if (-not $candidate.AreAccessRulesProtected) { return $false }
 $rules=@($candidate.GetAccessRules($true,$true,[System.Security.Principal.SecurityIdentifier]))
 if ($rules.Count -ne 2) { return $false }
 $identities=@()
 foreach ($entry in $rules) {
  if ($entry.IsInherited -or $entry.AccessControlType -ne 'Allow' -or $entry.FileSystemRights -ne $full -or $entry.InheritanceFlags -ne $inherit -or $entry.PropagationFlags -ne $propagate) { return $false }
  $identities+=$entry.IdentityReference.Value
 }
 return ($identities -contains $sid.Value -and $identities -contains $system.Value)
}
if (Test-CapoDacl $acl) { return }
$acl.SetAccessRuleProtection($true,$false)
foreach ($entry in @($acl.GetAccessRules($true,$false,[System.Security.Principal.SecurityIdentifier]))) { $acl.RemoveAccessRuleSpecific($entry) }
$rule=New-Object System.Security.AccessControl.FileSystemAccessRule($sid,$full,$inherit,$propagate,'Allow')
$acl.AddAccessRule($rule)
$rule=New-Object System.Security.AccessControl.FileSystemAccessRule($system,$full,$inherit,$propagate,'Allow')
$acl.AddAccessRule($rule)
[System.IO.Directory]::SetAccessControl($path,$acl)
$check=[System.IO.Directory]::GetAccessControl($path,[System.Security.AccessControl.AccessControlSections]::Access)
if (-not (Test-CapoDacl $check)) { throw 'CAPO_DACL_VERIFICATION_FAILED' }
""", {'CAPO_PRIVATE_DIRECTORY': str(directory)})


def atomic_private(path, content):
    if path.is_symlink():
        raise SafeError('No se reemplazan enlaces en la carpeta privada.')
    fd, temporary = tempfile.mkstemp(prefix='.capo-', dir=path.parent)
    try:
        with os.fdopen(fd, 'wb') as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temporary, path)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


def install_runtime():
    protect_private_directory(PRIVATE)
    module = backend()
    atomic_private(PRIVATE / 'capo_config_private.py', Path(module.__file__).read_bytes())
    source = Path(__file__).resolve()
    target = PRIVATE / 'pat_runtime.py'
    if source != target.resolve():
        atomic_private(target, source.read_bytes())


def verify_windows_crypto():
    # Exercise current-user DPAPI before asking for any real credential.
    module = backend()
    probe = b'CAPO local crypto preflight:' + os.urandom(32)
    try:
        encrypted = module.dpapi(probe)
        restored = module.dpapi(encrypted, decrypt=True)
    except Exception:
        raise SafeError('DPAPI no pudo completar la prueba local. No se solicitará el PAT ni se usará texto plano.') from None
    if restored != probe or encrypted == probe:
        raise SafeError('La prueba de integridad DPAPI falló; no se solicitará el PAT.')


def store_token(token, label='CAPO-desarrollo'):
    validate_token(token)
    module = backend()
    payload = json.dumps({'project_ref': REF, 'token': token, 'label': label,
                          'saved_at': datetime.now(timezone.utc).isoformat(),
                          'reported_lifetime_days': 90}).encode('utf-8')
    cipher = module.dpapi(payload)
    if module.dpapi(cipher, decrypt=True) != payload:
        raise SafeError('No se pudo comprobar el cifrado; no se guardó el PAT.')
    if TOKEN_FILE.exists():
        stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
        atomic_private(PRIVATE / f'previous-pat-{stamp}.dpapi', TOKEN_FILE.read_bytes())
    atomic_private(TOKEN_FILE, cipher)


def load_token():
    record = json.loads(backend().dpapi(TOKEN_FILE.read_bytes(), decrypt=True))
    if record.get('project_ref') != REF:
        raise SafeError('La credencial cifrada está ligada a otro proyecto.')
    token = record.get('token', '')
    validate_token(token)
    return token


def helper_command():
    return subprocess.list2cmdline([str(PYTHON), '-X', 'utf8', str(PRIVATE / 'pat_runtime.py'), '--headers'])


def build_pat_config(original, enabled=False, development=False):
    module = backend()
    old = module.parse(original)
    previous = old.get('mcp_servers', {}).get(NAME, {})
    if previous.get('url') not in (module.URL, MCP, MCP_DEVELOPMENT):
        raise SafeError('La URL actual de supabase-capo no coincide; se requiere revisión.')
    allowed = {'url', 'enabled', 'scopes', 'oauth', 'http_headers_helper', 'enabled_tools'}
    if set(previous) - allowed:
        raise SafeError('CAPO tiene otras fuentes de credenciales o ajustes desconocidos; no se cambia nada.')
    if set(previous.get('oauth', {})) - {'client_id', 'client_secret', 'callback_url', 'callback_port'}:
        raise SafeError('Hay ajustes OAuth desconocidos; no se cambia nada.')
    text = original.decode('utf-8-sig')
    ranges = []
    for match in module.HEADER.finditer(text):
        next_header = module.ANY_HEADER.search(text, match.end())
        ranges.append((match.start(), next_header.start() if next_header else len(text)))
    if not ranges or len(ranges) > 2:
        raise SafeError('No se reconoce la entrada CAPO; se cancela sin tocar otras conexiones.')
    desired = {'url': MCP_DEVELOPMENT if development else MCP, 'enabled': enabled, 'http_headers_helper': helper_command(),
               'enabled_tools': ['execute_sql', 'list_tables', 'list_extensions', 'list_migrations', 'search_docs']}
    if development:
        desired['enabled_tools'] += ['apply_migration', 'list_edge_functions', 'get_edge_function', 'deploy_edge_function', 'get_advisors']
    nl = '\r\n' if '\r\n' in text else '\n'
    block = nl.join([f'[mcp_servers.{NAME}]'] + [f'{key} = {json.dumps(value, ensure_ascii=False)}' for key, value in desired.items()] + ['', ''])
    result = text
    for start, end in reversed(ranges):
        result = result[:start] + (block if start == ranges[0][0] else '') + result[end:]
    updated = (b'\xef\xbb\xbf' if original.startswith(b'\xef\xbb\xbf') else b'') + result.encode('utf-8')
    parsed = module.parse(updated)
    if parsed.get('mcp_servers', {}).get(NAME) != desired or module.without_capo(old) != module.without_capo(parsed):
        raise SafeError('Falló la comprobación de aislamiento; no se cambia nada.')
    return updated


def configure_connection(enabled=False, development=False):
    module = backend()
    original = CONFIG.read_bytes()
    updated = build_pat_config(original, enabled, development)
    if updated != original:
        module.save_config(CONFIG, original, updated)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def request_json(url, method, token, payload=None, extra_headers=None):
    if url not in (MCP, PROJECT_API, QUERY_API):
        raise SafeError('Destino no autorizado: se bloqueó la petición.')
    headers = {'Authorization': 'Bearer ' + token, 'Accept': 'application/json, text/event-stream',
               'Content-Type': 'application/json', 'User-Agent': 'CAPO-local-readonly-check/1'}
    if extra_headers:
        # Only MCP transport metadata, never a new origin or authentication source.
        headers.update({k: v for k, v in extra_headers.items() if k in ('Mcp-Session-Id', 'MCP-Protocol-Version')})
    data = json.dumps(payload).encode('utf-8') if payload is not None else None
    request = urllib.request.Request(url, data=data, headers=headers, method=method)
    opener = urllib.request.build_opener(NoRedirect(), urllib.request.HTTPSHandler(context=ssl.create_default_context()))
    try:
        with opener.open(request, timeout=40) as response:
            raw = response.read(2_000_001)
            response_headers = dict(response.headers)
    except urllib.error.HTTPError as error:
        if url == PROJECT_API and error.code == 403:
            raise SafeError('HTTP 403 al verificar identidad: revisar Project settings / Read only para CAPO, sin ampliar el alcance.') from None
        raise SafeError(f'HTTP {error.code} en una comprobación de lectura de CAPO; no se muestran respuestas ni credenciales.') from None
    except (OSError, urllib.error.URLError) as error:
        cause = error.reason if isinstance(error, urllib.error.URLError) else error
        if isinstance(cause, ssl.SSLCertVerificationError):
            raise SafeError('TLS_CERTIFICATE: Windows/Python no pudo verificar el certificado HTTPS; no se omitirá la validación.') from None
        if isinstance(cause, ssl.SSLError):
            raise SafeError('TLS_HANDSHAKE: falló la negociación HTTPS; no se usará una conexión insegura.') from None
        if isinstance(cause, TimeoutError):
            raise SafeError('NETWORK_TIMEOUT: se agotó el tiempo de conexión/lectura de CAPO.') from None
        raise SafeError('NETWORK_CONNECTION: falló la conexión; no se cambió de destino ni se desactivaron protecciones.') from None
    except http.client.HTTPException:
        raise SafeError('HTTP_TRANSPORT: respuesta HTTP incompleta o incompatible; no se mostrarán encabezados ni cuerpos.') from None
    if len(raw) > 2_000_000:
        raise SafeError('La respuesta superó el límite de lectura esperado.')
    if not raw:
        return None, response_headers
    text = raw.decode('utf-8')
    if text.lstrip().startswith(('data:', 'event:', ':')):
        packets = []
        for chunk in text.replace('\r\n', '\n').split('\n\n'):
            value = '\n'.join(line[5:].lstrip() for line in chunk.splitlines() if line.startswith('data:'))
            if value:
                packets.append(json.loads(value))
        if not packets:
            raise SafeError('No se recibió una respuesta MCP válida.')
        return packets[-1], response_headers
    try:
        return json.loads(text), response_headers
    except ValueError:
        raise SafeError('HTTP_RESPONSE_JSON: el servidor no devolvió JSON válido; cuerpo omitido.') from None


def project_identity(token, request=request_json):
    project, _ = request(PROJECT_API, 'GET', token)
    project_ref = project.get('ref') or project.get('id')
    org = project.get('organization_slug') or project.get('organization_id')
    title = ''.join(c for c in unicodedata.normalize('NFKD', project.get('name', '').lower()) if not unicodedata.combining(c))
    if project_ref != REF or org != ORG or title.strip() not in ('capo auditorias', 'capo auditorios'):
        raise SafeError('La identidad del proyecto u organización no coincide. Se bloqueó la conexión.')
    return {'project_ref': REF, 'organization_slug': org, 'project_name': project['name'],
            'region': project.get('region'), 'identity_verified': True}


def sql_rows(result):
    def unpack(value, depth=0):
        if depth > 6:
            return None
        if isinstance(value, list) and all(isinstance(row, dict) for row in value):
            return value
        if isinstance(value, dict):
            for key in ('rows', 'result', 'data', 'output'):
                if key in value:
                    rows = unpack(value[key], depth + 1)
                    if rows is not None:
                        return rows
        if isinstance(value, str):
            try:
                decoded = json.loads(value)
            except ValueError:
                decoded = None
            if decoded is not None:
                return unpack(decoded, depth + 1)
            # JSON rows can be surrounded by untrusted-data delimiters. Decode
            # data only; never interpret surrounding server prose as instructions.
            decoder = json.JSONDecoder()
            for match in list(re.finditer(r'\[', value))[:64]:
                try:
                    candidate, _ = decoder.raw_decode(value, match.start())
                except ValueError:
                    continue
                if isinstance(candidate, list) and all(isinstance(row, dict) for row in candidate):
                    return candidate
        return None
    rows = unpack(result.get('structuredContent')) if isinstance(result, dict) else None
    if rows is not None:
        return rows
    for content in result.get('content', []):
        if content.get('type') == 'text':
            rows = unpack(content.get('text', ''))
            if rows is not None:
                return rows
    raise SafeError('La respuesta SQL MCP no tiene el formato de metadatos esperado.')


def check_mcp(token, request=request_json):
    initialize, response_headers = at_stage('MCP_INITIALIZE', lambda: request(MCP, 'POST', token, {
        'jsonrpc': '2.0', 'id': 1, 'method': 'initialize',
        'params': {'protocolVersion': '2025-03-26', 'capabilities': {},
                   'clientInfo': {'name': 'capo-readonly-verification', 'version': '1.0'}}}))
    if not isinstance(initialize, dict) or 'result' not in initialize:
        raise SafeError('No se pudo inicializar el MCP de CAPO.')
    transport = {'MCP-Protocol-Version': initialize['result'].get('protocolVersion', '2025-03-26')}
    for key, value in response_headers.items():
        if key.lower() == 'mcp-session-id':
            transport['Mcp-Session-Id'] = value
    at_stage('MCP_SESSION', lambda: request(MCP, 'POST', token, {'jsonrpc': '2.0', 'method': 'notifications/initialized'}, transport))
    listing, _ = at_stage('MCP_TOOL_LIST', lambda: request(MCP, 'POST', token, {'jsonrpc': '2.0', 'id': 2, 'method': 'tools/list', 'params': {}}, transport))
    tools = listing.get('result', {}).get('tools', [])
    names = [tool.get('name') for tool in tools]
    if set(names) & {'apply_migration', 'deploy_edge_function', 'create_project', 'update_storage_config', 'run_notebook'}:
        raise SafeError('El MCP expuso herramientas fuera del modo de lectura esperado.')
    execute = next((tool for tool in tools if tool.get('name') == 'execute_sql'), None)
    if execute is None:
        raise SafeError('MCP no habilitó execute_sql para comprobar lectura.')
    arguments = {'query': "select current_user as capo_database_role, current_setting('transaction_read_only') as capo_transaction_read_only"}
    properties = execute.get('inputSchema', {}).get('properties', {})
    for key in ('project_id', 'project_ref'):
        if key in properties:
            arguments[key] = REF
    result, _ = at_stage('MCP_SQL_SELECT', lambda: request(MCP, 'POST', token, {'jsonrpc': '2.0', 'id': 3, 'method': 'tools/call',
                        'params': {'name': 'execute_sql', 'arguments': arguments}}, transport))
    if result.get('error') or result.get('result', {}).get('isError'):
        raise SafeError('Falló la consulta SELECT de comprobación MCP.')
    rows = at_stage('MCP_SQL_RESPONSE_PARSE', lambda: sql_rows(result.get('result', {})))
    if len(rows) != 1:
        raise SafeError('La consulta MCP devolvió un resultado inesperado.')
    role = rows[0].get('capo_database_role', '')
    transaction = rows[0].get('capo_transaction_read_only')
    if role != 'supabase_read_only_user' and transaction != 'on':
        raise SafeError('No se confirmó un contexto SQL de solo lectura; conexión deshabilitada.')
    return {'mcp_read_only_verified': True, 'database_role': role,
            'transaction_read_only': transaction, 'write_tools_exposed': False}


def validate_checkpoint(value):
    step = value.get('step_01') or {}
    expected_tables = {'capo_activity', 'capo_branch_access', 'capo_members', 'capo_operations', 'capo_records'}
    try:
        applied = datetime.fromisoformat(step.get('applied_at', '').replace('Z', '+00:00'))
    except ValueError:
        raise SafeError('No se pudo comprobar la fecha del paso 01.') from None
    if (step.get('step') != '01' or step.get('project_ref') != REF or step.get('code_sha256') != STEP_HASH
            or applied != STEP_DATE or value.get('steps') != ['01']):
        raise SafeError('El registro de instalación no coincide con el paso 01 confirmado; no se repetirá ninguna migración.')
    rls, counts = value.get('rls', {}), value.get('counts', {})
    if set(rls) != expected_tables or not all(v is True for v in rls.values()):
        raise SafeError('Las cinco tablas no presentan el RLS esperado.')
    if counts != {'members': 0, 'records': 0, 'operations': 0, 'activity': 0}:
        raise SafeError('Los conteos cambiaron respecto del punto inicial confirmado; revisar sin borrar datos.')
    return {'step_01_verified': True, 'applied_at': applied.isoformat(), 'rls_tables': 5, 'counts': counts}


def verify_remote(token, request=request_json):
    identity = at_stage('PROJECT_IDENTITY', lambda: project_identity(token, request))
    mcp = at_stage('MCP_READ_ONLY', lambda: check_mcp(token, request))
    # Fixed SELECT only, read_only=true, no user SQL and no permission-changing fallback.
    result, _ = at_stage('STEP01_API_SELECT', lambda: request(QUERY_API, 'POST', token, {'query': METADATA_SQL, 'read_only': True}))
    def checkpoint_payload():
        if not isinstance(result, list) or len(result) != 1 or not isinstance(result[0], dict) or 'verification' not in result[0]:
            raise SafeError('La API no devolvió el registro de instalación esperado.')
        value = result[0]['verification']
        if isinstance(value, str):
            value = json.loads(value)
        if not isinstance(value, dict):
            raise SafeError('Los metadatos del paso 01 no tienen el formato esperado.')
        return value
    value = at_stage('STEP01_RESPONSE_PARSE', checkpoint_payload)
    checkpoint = at_stage('STEP01_VALIDATION', lambda: validate_checkpoint(value))
    report = dict(identity, **mcp, **checkpoint, verified_at=datetime.now(timezone.utc).isoformat(),
                  remote_writes=False, migrations_applied=False, connection_write_enabled=False)
    at_stage('VERIFICATION_REPORT', lambda: atomic_private(PRIVATE / 'last-readonly-verification.json', json.dumps(report, ensure_ascii=False, indent=2).encode('utf-8')))
    return report


def summary():
    capo = backend().parse(CONFIG.read_bytes()).get('mcp_servers', {}).get(NAME, {})
    return {'connection': NAME, 'project_ref': REF, 'configured_read_only': capo.get('url') == MCP,
            'configured_development': capo.get('url') == MCP_DEVELOPMENT,
            'connection_enabled': capo.get('enabled', True), 'encrypted_pat_present': TOKEN_FILE.exists(),
            'helper_configured': capo.get('http_headers_helper') == helper_command(),
            'oauth_config_present': bool(capo.get('oauth'))}


def verify_rotation_candidate(token):
    source = Path(__file__).with_name('verify-capo-development.py')
    spec = importlib.util.spec_from_file_location('capo_current_development', source)
    current = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(current)
    report = current.verify(token)
    url = PROJECT_API + '/config/auth'
    opener = urllib.request.build_opener(NoRedirect(), urllib.request.HTTPSHandler(context=ssl.create_default_context()))

    def auth_request(method, payload=None):
        request = urllib.request.Request(url, method=method,
            data=json.dumps(payload).encode('utf-8') if payload is not None else None,
            headers={'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json'})
        try:
            with opener.open(request, timeout=40) as response:
                return json.loads(response.read(2_000_001))
        except urllib.error.HTTPError as error:
            # Only known permission identifiers may leave this private operation.
            body = error.read(4096).decode('utf-8', errors='replace')
            missing = [name for name in ('project_admin_read', 'project_admin_write', 'auth_config_read', 'auth_config_write') if name in body]
            detail = ', '.join(missing) if missing else 'revisar Project settings y Auth config'
            raise SafeError(f'Auth {method}: HTTP {error.code}; {detail}. El PAT activo se conserva.') from None

    before = auth_request('GET')
    if not isinstance(before, dict) or not isinstance(before.get('disable_signup'), bool):
        raise SafeError('Auth no devolvió la configuración esperada; el PAT activo se conserva.')
    stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
    atomic_private(PRIVATE / f'auth-before-rotation-{stamp}.dpapi', backend().dpapi(json.dumps(before).encode('utf-8')))
    # Check write permission with the existing value, without changing Auth behavior.
    auth_request('PATCH', {'disable_signup': before['disable_signup']})
    after = auth_request('GET')
    if after.get('disable_signup') != before['disable_signup']:
        raise SafeError('Auth cambió durante la comprobación; el PAT activo se conserva.')
    return dict(report, auth_config_read_verified=True, auth_config_write_verified=True,
                auth_behavior_changed=False, remote_writes=True)


def rotate_token(from_clipboard):
    if not sys.stdin.isatty() or not sys.stderr.isatty():
        raise SafeError('La sustitución requiere una terminal PowerShell local interactiva.')
    state = summary()
    if not state.get('configured_development') or not state.get('connection_enabled') or not state.get('helper_configured'):
        raise SafeError('La conexión CAPO de desarrollo no coincide; no se modificó nada.')
    config_before = CONFIG.read_bytes()
    old_cipher = TOKEN_FILE.read_bytes()
    at_stage('WINDOWS_PRIVATE_ACL', lambda: protect_private_directory(PRIVATE))
    at_stage('DPAPI_SELF_TEST', verify_windows_crypto)
    token = at_stage('PAT_INPUT', lambda: acquire_token(from_clipboard))
    report = at_stage('ROTATION_CANDIDATE_VERIFY', lambda: verify_rotation_candidate(token))
    if CONFIG.read_bytes() != config_before or TOKEN_FILE.read_bytes() != old_cipher:
        raise SafeError('La configuración o credencial cambió durante la comprobación; no se sustituye.')
    # Install the compatible helper before switching its credential; no TOML changes.
    at_stage('ROTATION_RUNTIME', install_runtime)
    at_stage('ROTATION_COMMIT', lambda: store_token(token, label='CAPO-desarrollo-v2'))
    try:
        if load_token() != token:
            raise SafeError('Falló la lectura del PAT nuevo.')
    except Exception:
        atomic_private(TOKEN_FILE, old_cipher)
        raise SafeError('No se confirmó el PAT nuevo; se restauró el anterior.') from None
    report.update(pat_replaced=True, previous_pat_encrypted_backup=True, previous_pat_revoked=False,
                  mcp_config_changed=False, migrations_applied=False,
                  verified_at=datetime.now(timezone.utc).isoformat())
    atomic_private(PRIVATE / 'last-rotation-verification.json', json.dumps(report, indent=2).encode('utf-8'))
    print(json.dumps(report, ensure_ascii=False, indent=2))
    print('PAT CAPO-desarrollo-v2 verificado y activo. PAT anterior respaldado y NO revocado. Conexiones y migraciones intactas.')


def main():
    parser = PrivateArgumentParser(description='CAPO PAT: entrada privada, cifrado Windows y verificación de lectura.')
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--prepare', action='store_true', help='Instalar helper privado y preparar SOLO CAPO deshabilitado, sin PAT/red')
    mode.add_argument('--configure', action='store_true', help='Pedir PAT oculto en terminal local, cifrarlo y verificar lectura')
    mode.add_argument('--rotate', action='store_true', help='Verificar y sustituir PAT en desarrollo, conservando configuración y respaldo anterior')
    mode.add_argument('--verify', action='store_true', help='Verificar el PAT cifrado mediante consultas de lectura únicamente')
    mode.add_argument('--self-test', action='store_true', help='Comprobar DACL/propietario y DPAPI sin leer PAT, cambiar MCP ni usar red')
    mode.add_argument('--headers', action='store_true', help=argparse.SUPPRESS)
    parser.add_argument('--clipboard', action='store_true', help='Con --configure: leer el PAT de la memoria del portapapeles y vaciarlo, sin pegar en la consola')
    args = parser.parse_args()
    if (args.prepare or args.configure or args.verify) and summary().get('configured_development'):
        raise SafeError('CAPO ya está en desarrollo autorizado. Para verificar sin cambiar permisos ni repetir el punto inicial, ejecutar scripts/verify-capo-development.py.')
    if args.clipboard and not (args.configure or args.rotate):
        raise SafeError('--clipboard se utiliza junto con --configure o --rotate.')
    if args.rotate:
        rotate_token(args.clipboard)
        return
    if args.self_test:
        protect_private_directory(PRIVATE)
        protect_private_directory(PRIVATE)
        verify_windows_crypto()
        print(json.dumps({'acl_and_owner_verified': True, 'dpapi_roundtrip_verified': True,
                          'credentials_read_or_written': False, 'remote_requests': False}, indent=2))
        return
    if args.headers:
        if sys.stdout.isatty():
            raise SafeError('El helper de credenciales no se ejecuta en pantalla.')
        token = at_stage('DPAPI_LOAD', load_token)
        at_stage('PROJECT_IDENTITY', lambda: project_identity(token))
        sys.stdout.write(json.dumps({'Authorization': 'Bearer ' + token}))
        return
    if args.configure and (not sys.stdin.isatty() or not sys.stderr.isatty()):
        raise SafeError('Introducir el PAT únicamente en una terminal local interactiva, sin tuberías ni chat.')
    if args.prepare or args.configure:
        at_stage('WINDOWS_PRIVATE_ACL', install_runtime)
        at_stage('DPAPI_SELF_TEST', verify_windows_crypto)
        # Validate and isolate the config before any interactive entry.
        at_stage('MCP_CONFIG_DISABLE', lambda: configure_connection(enabled=False))
    if args.configure:
        token = at_stage('PAT_INPUT', lambda: acquire_token(args.clipboard))
        at_stage('DPAPI_STORE', lambda: store_token(token))
    elif args.verify:
        token = at_stage('DPAPI_LOAD', load_token)
        at_stage('MCP_CONFIG_DISABLE', lambda: configure_connection(enabled=False))
    if args.configure or args.verify:
        report = verify_remote(token)
        at_stage('MCP_CONFIG_ENABLE_READ_ONLY', lambda: configure_connection(enabled=True))
        del token
        print(json.dumps(report, ensure_ascii=False, indent=2))
        print('CAPO conectado en lectura; no se habilitó escritura ni se aplicaron migraciones.')
    print(json.dumps(summary(), ensure_ascii=False, indent=2))


if __name__ == '__main__':
    try:
        at_stage('STARTUP', main)
    except SafeError as error:
        print(str(error), file=sys.stderr)
        sys.exit(1)
    except (Exception, KeyboardInterrupt):
        print('Operación detenida sin mostrar credenciales. Revisar el estado con el asistente; no adjuntar archivos privados.', file=sys.stderr)
        sys.exit(1)
