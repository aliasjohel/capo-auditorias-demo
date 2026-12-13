"""Local-only CAPO OAuth setup. Never accepts secrets in argv or prints config."""
import argparse
import ctypes
import getpass
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import tomllib
import uuid
from datetime import datetime, timezone

NAME = 'supabase-capo'
URL = 'https://mcp.supabase.com/mcp?project_ref=pvbrrjaceohzievqhqjp&read_only=true'
CALLBACK = 'http://127.0.0.1:55432/callback'
SCOPES = ['projects:read', 'database:read']
CONFIG = Path.home() / '.codex' / 'config.toml'
HEADER = re.compile(r"(?m)^[ \t]*\[(mcp_servers\.(?:supabase-capo|\"supabase-capo\"|'supabase-capo')(?:\.oauth)?)\][ \t]*(?:#[^\r\n]*)?(?:\r?\n|$)")
ANY_HEADER = re.compile(r'(?m)^[ \t]*\[[^\r\n]+\][ \t]*(?:#[^\r\n]*)?(?:\r?\n|$)')


def parse(raw):
    return tomllib.loads(raw.decode('utf-8-sig'))


def without_capo(config):
    clone = dict(config)
    clone['mcp_servers'] = dict(clone.get('mcp_servers', {}))
    clone['mcp_servers'].pop(NAME, None)
    return clone


def build_config(raw, client_id, client_secret):
    try:
        uuid.UUID(client_id)
    except (ValueError, AttributeError):
        raise ValueError('El Client ID debe ser el UUID de la aplicación OAuth.') from None
    if (len(client_secret) < 8 or any(ord(c) < 33 or ord(c) > 126 for c in client_secret)
            or client_secret.startswith(('sb_', 'eyJ'))):
        raise ValueError('Usar el Client Secret OAuth, sin espacios; no una clave API o JWT.')
    old = parse(raw)
    previous = old.get('mcp_servers', {}).get(NAME)
    if not isinstance(previous, dict) or previous.get('url') != URL:
        raise ValueError('Falta la conexión CAPO esperada o su URL no coincide; no se cambia nada.')
    if set(previous) - {'url', 'scopes', 'enabled', 'oauth'}:
        raise ValueError('CAPO tiene ajustes adicionales: requieren revisión previa.')
    if set(previous.get('oauth', {})) - {'client_id', 'client_secret', 'callback_url', 'callback_port'}:
        raise ValueError('CAPO tiene ajustes OAuth adicionales: requieren revisión previa.')
    text = raw.decode('utf-8-sig')
    ranges = []
    for match in HEADER.finditer(text):
        next_header = ANY_HEADER.search(text, match.end())
        ranges.append((match.start(), next_header.start() if next_header else len(text)))
    if not ranges or len(ranges) > 2:
        raise ValueError('Formato de la entrada CAPO no reconocido; no se cambia nada.')
    desired = {'url': URL, 'enabled': True, 'scopes': SCOPES,
               'oauth': {'client_id': client_id, 'client_secret': client_secret,
                         'callback_url': CALLBACK, 'callback_port': 55432}}
    q = lambda value: json.dumps(value, ensure_ascii=False)
    nl = '\r\n' if '\r\n' in text else '\n'
    block = nl.join([
        f'[mcp_servers.{NAME}]', f'url = {q(URL)}', 'enabled = true',
        f'scopes = {q(SCOPES)}', '', f'[mcp_servers.{NAME}.oauth]',
        f'client_id = {q(client_id)}', f'client_secret = {q(client_secret)}',
        f'callback_url = {q(CALLBACK)}', 'callback_port = 55432', '', '',
    ])
    result = text
    for start, end in reversed(ranges):
        result = result[:start] + (block if start == ranges[0][0] else '') + result[end:]
    updated = result.encode('utf-8')
    if raw.startswith(b'\xef\xbb\xbf'):
        updated = b'\xef\xbb\xbf' + updated
    parsed = parse(updated)
    if parsed.get('mcp_servers', {}).get(NAME) != desired or without_capo(old) != without_capo(parsed):
        raise ValueError('Falló la comprobación de aislamiento; no se cambia nada.')
    return updated


def dpapi(data, decrypt=False):
    """Windows current-user encryption, with UI disabled. No plaintext backup."""
    if os.name != 'nt':
        raise ValueError('La configuración está habilitada solo en Windows con DPAPI.')
    class Blob(ctypes.Structure):
        _fields_ = [('size', ctypes.c_ulong), ('data', ctypes.POINTER(ctypes.c_ubyte))]
    buf = (ctypes.c_ubyte * len(data)).from_buffer_copy(data)
    source, target = Blob(len(data), buf), Blob()
    crypt = ctypes.WinDLL('crypt32', use_last_error=True)
    kernel = ctypes.WinDLL('kernel32', use_last_error=True)
    operation = crypt.CryptUnprotectData if decrypt else crypt.CryptProtectData
    operation.argtypes = [ctypes.POINTER(Blob), ctypes.c_void_p, ctypes.c_void_p,
                         ctypes.c_void_p, ctypes.c_void_p, ctypes.c_ulong, ctypes.POINTER(Blob)]
    operation.restype = ctypes.c_int
    kernel.LocalFree.argtypes = [ctypes.c_void_p]
    kernel.LocalFree.restype = ctypes.c_void_p
    if not operation(ctypes.byref(source), None, None, None, None, 1, ctypes.byref(target)):
        raise ValueError('No se pudo cifrar/verificar el respaldo privado.')
    try:
        return ctypes.string_at(target.data, target.size)
    finally:
        kernel.LocalFree(target.data)


def save_config(path, original, updated):
    # Refuse a concurrent edit; backup and temporary config stay outside Git.
    if path.is_symlink() or path.read_bytes() != original:
        raise ValueError('La configuración cambió durante la operación; volver a revisar.')
    encrypted = dpapi(original)
    if dpapi(encrypted, decrypt=True) != original:
        raise ValueError('No se verificó el respaldo cifrado; se cancela.')
    backups = path.parent / 'capo-private-backups'
    backups.mkdir(exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
    backup = backups / f'config-before-capo-{stamp}.dpapi'
    with backup.open('xb') as handle:
        handle.write(encrypted)
    fd, temp_name = tempfile.mkstemp(prefix='.capo-config-', suffix='.tmp', dir=path.parent)
    try:
        # Duplicate the existing config ACL before placing any secret in the file.
        os.close(fd)
        env = dict(os.environ, CAPO_ACL_SOURCE=str(path), CAPO_ACL_TARGET=temp_name)
        # Do not load PowerShell 7 modules into Windows PowerShell 5.1.
        env['PSModulePath'] = str(Path(os.environ['SystemRoot']) / 'System32/WindowsPowerShell/v1.0/Modules')
        executable = Path(os.environ['SystemRoot']) / 'System32/WindowsPowerShell/v1.0/powershell.exe'
        result = subprocess.run([str(executable), '-NoProfile', '-NonInteractive', '-Command',
            "$ErrorActionPreference='Stop'; $acl=[System.IO.File]::GetAccessControl($env:CAPO_ACL_SOURCE,[System.Security.AccessControl.AccessControlSections]::Access); [System.IO.File]::SetAccessControl($env:CAPO_ACL_TARGET,$acl); $check=[System.IO.File]::GetAccessControl($env:CAPO_ACL_TARGET,[System.Security.AccessControl.AccessControlSections]::Access); if ($acl.GetSecurityDescriptorSddlForm([System.Security.AccessControl.AccessControlSections]::Access) -ne $check.GetSecurityDescriptorSddlForm([System.Security.AccessControl.AccessControlSections]::Access)) {throw 'CAPO_DACL_COPY_FAILED'}"],
            env=env, capture_output=True, creationflags=0x08000000, timeout=30)
        if result.returncode:
            raise ValueError('No se pudieron conservar los permisos del archivo; se cancela.')
        with open(temp_name, 'wb') as handle:
            handle.write(updated)
            handle.flush()
            os.fsync(handle.fileno())
        if path.read_bytes() != original:
            raise ValueError('Hubo otra edición de configuración; no se sobrescribe.')
        os.replace(temp_name, path)
    finally:
        if os.path.exists(temp_name):
            os.unlink(temp_name)
    if path.read_bytes() != updated or without_capo(parse(original)) != without_capo(parse(path.read_bytes())):
        raise ValueError('Revisar la configuración y el respaldo privado antes de continuar.')
    return backup


def safe_summary(raw):
    capo = parse(raw).get('mcp_servers', {}).get(NAME, {})
    oauth = capo.get('oauth', {})
    ready = (capo.get('url') == URL and capo.get('enabled', True) and capo.get('scopes') == SCOPES
             and oauth.get('callback_url') == CALLBACK and oauth.get('callback_port') == 55432
             and bool(oauth.get('client_id')) and bool(oauth.get('client_secret')))
    return {'connection': NAME, 'prepared': bool(ready), 'expected_project': 'pvbrrjaceohzievqhqjp',
            'url_matches': capo.get('url') == URL, 'scopes_match': capo.get('scopes') == SCOPES,
            'callback_matches': oauth.get('callback_url') == CALLBACK and oauth.get('callback_port') == 55432,
            'client_id_present': bool(oauth.get('client_id')), 'client_secret_present': bool(oauth.get('client_secret')),
            'oauth_authorization': 'not_checked'}


def main():
    parser = argparse.ArgumentParser(description='Preparar SOLO CAPO MCP; sin iniciar OAuth ni tocar bases.')
    parser.add_argument('--configure', action='store_true', help='Pedir credenciales exclusivamente en terminal local interactiva')
    args = parser.parse_args()
    raw = CONFIG.read_bytes()
    if args.configure:
        if not sys.stdin.isatty() or not sys.stderr.isatty():
            raise ValueError('Usar una terminal local interactiva; no enviar entradas por chat o tuberías.')
        client_id = input('Client ID de CAPO OAuth (UUID): ').strip()
        secret = getpass.getpass('Client Secret OAuth de CAPO (oculto): ')
        updated = build_config(raw, client_id, secret)
        backup = save_config(CONFIG, raw, updated)
        del secret, updated
        print('Configuración CAPO preparada. Las demás conexiones se conservaron sin cambios.')
        print(f'Respaldo cifrado con tu cuenta Windows: {backup}')
        raw = CONFIG.read_bytes()
    print(json.dumps(safe_summary(raw), ensure_ascii=False, indent=2))
    print('No se inició OAuth ni se ejecutaron operaciones remotas.')


if __name__ == '__main__':
    try:
        main()
    except (Exception, KeyboardInterrupt):
        print('Operación detenida. No se muestran credenciales. Revisar con el modo de solo comprobación antes de continuar.', file=sys.stderr)
        sys.exit(1)
