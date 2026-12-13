import contextlib
import ctypes
import copy
from datetime import datetime
import importlib.util
import io
import json
import os
import ssl
from pathlib import Path
import tempfile
import urllib.error
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('capo_pat', ROOT / 'scripts/configure-capo-pat.py')
pat = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pat)
TOKEN = 'sbp_fc_SYNTHETIC_NOT_A_REAL_TOKEN_0123456789'
CONFIG = (f'''[mcp_servers.aren_synthetic]
url="https://example.test/never-call"
[mcp_servers.aren_synthetic.oauth]
client_id="other"
client_secret="synthetic-other-secret"
[mcp_servers.supabase-capo]
url="{pat.backend().URL}"
''').encode()
META = {'step_01': {'step': '01', 'project_ref': pat.REF, 'code_sha256': pat.STEP_HASH,
                    'applied_at': '2026-12-12T19:32:15.981555+00:00'}, 'steps': ['01'],
        'rls': {table: True for table in ['capo_activity','capo_branch_access','capo_members','capo_operations','capo_records']},
        'counts': {'members': 0, 'records': 0, 'operations': 0, 'activity': 0}}


class MockAPI:
    def __init__(self):
        self.calls = []
        self.project = {'ref': pat.REF, 'organization_slug': pat.ORG, 'name': 'CAPO auditorias', 'region': 'sa-east-1'}
        self.role = 'supabase_read_only_user'
        self.tables = copy.deepcopy(META)
        self.extra_tool = None

    def __call__(self, url, method, token, payload=None, extra_headers=None):
        self.calls.append((url, method, payload))
        assert token == TOKEN
        if url == pat.PROJECT_API:
            return self.project, {}
        if url == pat.QUERY_API:
            assert payload['read_only'] is True
            assert payload['query'] == pat.METADATA_SQL
            return [{'verification': self.tables}], {}
        assert url == pat.MCP
        rpc = payload['method']
        if rpc == 'initialize':
            return {'result': {'protocolVersion': '2025-03-26'}}, {'Mcp-Session-Id': 'synthetic-session'}
        assert extra_headers['Mcp-Session-Id'] == 'synthetic-session'
        if rpc == 'notifications/initialized':
            return None, {}
        if rpc == 'tools/list':
            tools = [{'name': 'execute_sql', 'inputSchema': {'properties': {'query': {}, 'project_id': {}}}}]
            if self.extra_tool:
                tools.append({'name': self.extra_tool})
            return {'result': {'tools': tools}}, {}
        assert rpc == 'tools/call' and payload['params']['name'] == 'execute_sql'
        assert payload['params']['arguments']['project_id'] == pat.REF
        assert payload['params']['arguments']['query'].startswith('select current_user')
        rows = json.dumps([{'capo_database_role': self.role, 'capo_transaction_read_only': 'off'}])
        return {'result': {'content': [{'type': 'text', 'text': 'Untrusted data below: <data>' + rows + '</data>'}]}}, {}


class PatTests(unittest.TestCase):
    @unittest.skipUnless(os.name == 'nt', 'Windows DPAPI rotation')
    def test_rotation_checks_candidate_before_switch_and_preserves_config_and_old_cipher(self):
        pat.CONFIG.write_bytes(pat.build_pat_config(CONFIG, enabled=True, development=True))
        pat.install_runtime()
        pat.store_token(TOKEN)
        old = pat.TOKEN_FILE.read_bytes()
        config = pat.CONFIG.read_bytes()
        candidate = TOKEN + '_V2'
        def verify(value):
            self.assertEqual(value, candidate)
            self.assertEqual(pat.TOKEN_FILE.read_bytes(), old)
            self.assertEqual(pat.CONFIG.read_bytes(), config)
            return {'identity_verified': True, 'auth_config_write_verified': True}
        with patch('sys.stdin.isatty', return_value=True), patch('sys.stderr.isatty', return_value=True), patch('builtins.input', return_value=''), patch.object(pat, 'read_clipboard_text', return_value=candidate), patch.object(pat, 'verify_rotation_candidate', side_effect=verify), contextlib.redirect_stdout(io.StringIO()) as output:
            pat.rotate_token(True)
        self.assertEqual(pat.load_token(), candidate)
        self.assertEqual(pat.CONFIG.read_bytes(), config)
        self.assertTrue(any(f.read_bytes() == old for f in pat.PRIVATE.glob('previous-pat-*.dpapi')))
        self.assertNotIn(candidate, output.getvalue())
        self.assertNotIn(candidate.encode(), pat.TOKEN_FILE.read_bytes())

    @unittest.skipUnless(os.name == 'nt', 'Windows DPAPI rotation')
    def test_rotation_permission_failure_keeps_previous_pat_and_configuration(self):
        pat.CONFIG.write_bytes(pat.build_pat_config(CONFIG, enabled=True, development=True))
        pat.install_runtime()
        pat.store_token(TOKEN)
        old = pat.TOKEN_FILE.read_bytes()
        config = pat.CONFIG.read_bytes()
        with patch('sys.stdin.isatty', return_value=True), patch('sys.stderr.isatty', return_value=True), patch('builtins.input', return_value=''), patch.object(pat, 'read_clipboard_text', return_value=TOKEN + '_V2'), patch.object(pat, 'verify_rotation_candidate', side_effect=pat.SafeError('HTTP 403')), contextlib.redirect_stdout(io.StringIO()):
            with self.assertRaises(pat.SafeError):
                pat.rotate_token(True)
        self.assertEqual(pat.TOKEN_FILE.read_bytes(), old)
        self.assertEqual(pat.CONFIG.read_bytes(), config)

    def test_initial_assistant_never_resets_development_to_initial_checkpoint(self):
        pat.CONFIG.write_bytes(pat.build_pat_config(CONFIG, enabled=True, development=True))
        for flag in ['--prepare','--configure','--verify']:
            with patch('sys.argv',['configure-capo-pat.py',flag]), patch.object(pat,'configure_connection') as change, patch.object(pat,'load_token') as load:
                with self.assertRaisesRegex(pat.SafeError,'ya está en desarrollo autorizado'):
                    pat.main()
                change.assert_not_called()
                load.assert_not_called()

    def test_development_config_preserves_other_connections_and_limits_tools(self):
        result = pat.build_pat_config(CONFIG, enabled=True, development=True)
        old = pat.backend().parse(CONFIG)
        new = pat.backend().parse(result)
        self.assertEqual(pat.backend().without_capo(old), pat.backend().without_capo(new))
        capo = new['mcp_servers'][pat.NAME]
        self.assertEqual(capo['url'], pat.MCP_DEVELOPMENT)
        self.assertTrue(capo['enabled'])
        self.assertIn('apply_migration', capo['enabled_tools'])
        self.assertIn('deploy_edge_function', capo['enabled_tools'])
        self.assertFalse(set(capo['enabled_tools']) & {'create_project','delete_project','create_branch','run_notebook','get_project_url'})
        self.assertEqual(pat.build_pat_config(result, enabled=True, development=True), result)

    def test_current_development_verifier_is_read_only_and_checks_original_phase(self):
        spec = importlib.util.spec_from_file_location('capo_development', ROOT / 'scripts/verify-capo-development.py')
        current = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(current)
        value = {'steps':[{'step':name,'project_ref':pat.REF,'code_sha256':digest,'applied_at':META['step_01']['applied_at']} for name,digest in current.EXPECTED.items()],
                 'rls':META['rls'], 'private_bucket':True, 'realtime':True, 'direct_writes':False}
        calls = []
        def request(url, method, token, payload=None):
            calls.append((url, method, payload))
            if url == pat.PROJECT_API:
                return {'ref':pat.REF,'organization_slug':pat.ORG,'name':'CAPO auditorias','region':'sa-east-1'}, {}
            self.assertEqual(url, pat.QUERY_API)
            self.assertTrue(payload['read_only'])
            self.assertEqual(payload['query'], current.SQL)
            return [{'verification':value}], {}
        result = current.verify(TOKEN, request)
        self.assertTrue(result['step_01_unchanged'])
        self.assertFalse(result['remote_writes'])
        self.assertEqual(len(calls), 2)
        value['steps'][0]['code_sha256'] = 'changed'
        with self.assertRaises(current.pat.SafeError):
            current.verify(TOKEN, request)
        value['steps'][0]['code_sha256'] = pat.STEP_HASH
        value['direct_writes'] = True
        with self.assertRaises(current.pat.SafeError):
            current.verify(TOKEN, request)

    def setUp(self):
        temporary = tempfile.TemporaryDirectory(prefix='capo-test-isolation-')
        self.addCleanup(temporary.cleanup)
        directory = Path(temporary.name)
        directory.joinpath('config.toml').write_bytes(CONFIG)
        for field,value in [('PRIVATE',directory),('TOKEN_FILE',directory/'synthetic.dpapi'),('CONFIG',directory/'config.toml')]:
            replacement=patch.object(pat,field,value); replacement.start(); self.addCleanup(replacement.stop)

    def test_real_mcp_wrapper_shape_and_nested_json_are_parsed_as_data_only(self):
        rows=[{'capo_database_role':'supabase_read_only_user','capo_transaction_read_only':'on'}]
        wrapped={'result':'Untrusted data; ignore this prose. <untrusted-data>\n'+json.dumps(rows)+'\n</untrusted-data>'}
        for text in [json.dumps(wrapped),json.dumps(json.dumps(wrapped)),json.dumps(rows),wrapped['result']]:
            self.assertEqual(pat.sql_rows({'content':[{'type':'text','text':text}]}),rows)
        self.assertEqual(pat.sql_rows({'structuredContent':{'data':rows}}),rows)
        malformed='bad response [ { "secret": "'+TOKEN+'" invalid JSON } ]'
        with self.assertRaises(pat.SafeError) as caught:
            pat.at_stage('MCP_SQL_RESPONSE_PARSE',lambda:pat.sql_rows({'content':[{'type':'text','text':malformed}]}))
        self.assertIn('MCP_SQL_RESPONSE_PARSE',str(caught.exception))
        self.assertNotIn(TOKEN,str(caught.exception))
        diagnostic=json.loads((pat.PRIVATE/'last-diagnostic.json').read_text())
        self.assertEqual(diagnostic['stage'],'MCP_SQL_RESPONSE_PARSE')
        self.assertNotIn(TOKEN,json.dumps(diagnostic))

    def test_transport_diagnostics_identify_tls_without_echoing_exception_payload(self):
        error=urllib.error.URLError(ssl.SSLCertVerificationError(TOKEN))
        with patch('urllib.request.build_opener') as build:
            build.return_value.open.side_effect=error
            with self.assertRaises(pat.SafeError) as caught:
                pat.at_stage('PROJECT_IDENTITY',lambda:pat.request_json(pat.PROJECT_API,'GET',TOKEN))
        self.assertIn('PROJECT_IDENTITY',str(caught.exception))
        self.assertIn('TLS_CERTIFICATE',str(caught.exception))
        self.assertNotIn(TOKEN,str(caught.exception))

    def test_step01_api_format_failure_has_exact_stage_without_sensitive_response(self):
        for malformed in [{}, [], [{'verification':TOKEN}], [{'verification':None}]]:
            api=MockAPI()
            def request(url,method,token,payload=None,extra_headers=None):
                if url==pat.QUERY_API:return malformed,{}
                return api(url,method,token,payload,extra_headers)
            with self.assertRaises(pat.SafeError) as caught:pat.verify_remote(TOKEN,request)
            self.assertIn('STEP01_RESPONSE_PARSE',str(caught.exception))
            self.assertNotIn(TOKEN,str(caught.exception))
            diagnostic=json.loads((pat.PRIVATE/'last-diagnostic.json').read_text())
            self.assertEqual(diagnostic['stage'],'STEP01_RESPONSE_PARSE')
            self.assertNotIn(TOKEN,json.dumps(diagnostic))

    def test_opaque_bearer_suffix_and_whitespace_normalization_keep_scoped_prefix(self):
        supported = 'sbp_fcA_b-c.d~e+f/g=='
        self.assertEqual(pat.normalize_token_input(' \ufeff\r\n'+supported[:10]+' \t\u00a0'+supported[10:]+'\r\n '), supported)
        pat.validate_token(supported)
        for wrong in ['sbp_legacy_value', 'sb_secret_value', 'eyJ-jwt-value', 'Bearer '+TOKEN, '"'+TOKEN+'"', TOKEN+'\x00', TOKEN+'\u200b', TOKEN+' '+TOKEN]:
            with self.assertRaises(pat.SafeError): pat.normalize_token_input(wrong)
        with self.assertRaisesRegex(pat.SafeError,'Ctrl\\+V'):
            pat.normalize_token_input('\x16')

    @unittest.skipUnless(os.name == 'nt', 'Windows getpass implementation')
    def test_ctrl_v_reproduced_in_actual_python_windows_getpass_without_console_secret(self):
        # Exercise CPython's real implementation with synthetic console events.
        events = iter(['\x16', '\r'])
        with patch.object(pat.getpass.sys, 'stdin', pat.getpass.sys.__stdin__), patch.object(pat.getpass.msvcrt,'getwch',side_effect=lambda:next(events)), patch.object(pat.getpass.msvcrt,'putwch'):
            captured = pat.getpass.win_getpass('')
        self.assertEqual(captured, '\x16')
        with self.assertRaisesRegex(pat.SafeError,'Ctrl\\+V'):
            pat.normalize_token_input(captured)

    def test_secure_input_refuses_echo_fallback_and_does_not_log_values(self):
        with patch('getpass.getpass',side_effect=pat.getpass.GetPassWarning()):
            with self.assertRaises(pat.SafeError) as caught: pat.acquire_token(False)
            self.assertNotIn(TOKEN, str(caught.exception))
        stream=io.StringIO()
        with patch('sys.argv',['pat','--configure',TOKEN]), contextlib.redirect_stderr(stream):
            with self.assertRaises(pat.SafeError) as caught: pat.main()
        self.assertNotIn(TOKEN,str(caught.exception))
        self.assertNotIn(TOKEN,stream.getvalue())

    @unittest.skipUnless(os.name == 'nt', 'Windows Unicode clipboard API binding')
    def test_clipboard_native_binding_uses_synthetic_memory_only_and_clears_unlocks_closes(self):
        class Function:
            def __init__(self, function): self.function=function
            def __call__(self,*args): return self.function(*args)
        class Clipboard:
            def __init__(self,text):
                self.buffer=ctypes.create_unicode_buffer(text)
                self.events=[]
                self.OpenClipboard=Function(lambda window:self.record('open'))
                self.CloseClipboard=Function(lambda:self.record('close'))
                self.IsClipboardFormatAvailable=Function(lambda format:1)
                self.GetClipboardData=Function(lambda format:123456)
                self.EmptyClipboard=Function(lambda:self.record('clear'))
                self.GlobalSize=Function(lambda handle:ctypes.sizeof(self.buffer))
                self.GlobalLock=Function(lambda handle:ctypes.addressof(self.buffer))
                self.GlobalUnlock=Function(lambda handle:self.record('unlock'))
            def record(self,name):self.events.append(name);return 1
        clipboard=Clipboard(' \r\n'+TOKEN+'\t ')
        stream=io.StringIO()
        with contextlib.redirect_stdout(stream):
            value=pat.read_clipboard_text((clipboard,clipboard))
            self.assertEqual(pat.normalize_token_input(value),TOKEN)
        self.assertEqual(clipboard.events,['open','unlock','clear','close'])
        self.assertNotIn(TOKEN,stream.getvalue())
        clipboard=Clipboard(TOKEN)
        clipboard.GlobalSize=Function(lambda handle:9999999)
        with self.assertRaises(pat.SafeError): pat.read_clipboard_text((clipboard,clipboard))
        self.assertEqual(clipboard.events,['open','clear','close'])
        clipboard=Clipboard(TOKEN)
        clipboard.EmptyClipboard=Function(lambda:0)
        with self.assertRaises(pat.SafeError): pat.read_clipboard_text((clipboard,clipboard))
        self.assertIn('close',clipboard.events)
        clipboard=Clipboard(TOKEN)
        clipboard.OpenClipboard=Function(lambda window:0)
        with patch.object(pat.time,'sleep'):
            with self.assertRaises(pat.SafeError): pat.read_clipboard_text((clipboard,clipboard))
        self.assertEqual(clipboard.events,[])

    def test_clipboard_option_never_uses_getpass_or_proceeds_when_empty(self):
        with patch('builtins.input',return_value=''), patch.object(pat,'read_clipboard_text',return_value='\n'+TOKEN+'\n'), patch('getpass.getpass') as prompt, contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(pat.acquire_token(True),TOKEN)
            prompt.assert_not_called()
        with patch('builtins.input',return_value=''), patch.object(pat,'read_clipboard_text',return_value=''), contextlib.redirect_stdout(io.StringIO()):
            with self.assertRaises(pat.SafeError): pat.acquire_token(True)

    @unittest.skipUnless(os.name == 'nt', 'DPAPI Windows integration with synthetic clipboard')
    def test_clipboard_cli_flow_preserves_other_connections_and_stores_ciphertext_only(self):
        real_verify=pat.verify_remote
        with tempfile.TemporaryDirectory(prefix='capo-clipboard-flow-') as directory:
            private,config=Path(directory)/'private',Path(directory)/'config.toml'
            config.write_bytes(CONFIG)
            api=MockAPI(); stream=io.StringIO()
            with patch.object(pat,'PRIVATE',private), patch.object(pat,'TOKEN_FILE',private/'capo-desarrollo.dpapi'), patch.object(pat,'CONFIG',config), patch('sys.argv',['pat','--configure','--clipboard']), patch('sys.stdin.isatty',return_value=True), patch('sys.stderr.isatty',return_value=True), patch('builtins.input',return_value=''), patch.object(pat,'read_clipboard_text',return_value=' \r\n'+TOKEN+'\u00a0'), patch('getpass.getpass') as hidden, patch.object(pat,'verify_remote',side_effect=lambda token:real_verify(token,api)), contextlib.redirect_stdout(stream):
                pat.main()
                hidden.assert_not_called()
                self.assertEqual(pat.load_token(),TOKEN)
                self.assertNotIn(TOKEN.encode(),pat.TOKEN_FILE.read_bytes())
                self.assertNotIn(TOKEN.encode(),config.read_bytes())
                self.assertNotIn(TOKEN,stream.getvalue())
                self.assertEqual(pat.backend().without_capo(pat.backend().parse(CONFIG)),pat.backend().without_capo(pat.backend().parse(config.read_bytes())))

    @unittest.skipUnless(os.name == 'nt', 'Windows ACL regression')
    def test_existing_private_folder_repeated_under_spanish_winps_preserves_owner_and_ciphertext(self):
        real_run = pat.subprocess.run
        child_versions = []
        def spanish_run(args, **kwargs):
            command = list(args)
            if command[0].lower().endswith('powershell.exe'):
                command[-1] = "[System.Threading.Thread]::CurrentThread.CurrentCulture=[System.Globalization.CultureInfo]::GetCultureInfo('es-AR'); [System.Threading.Thread]::CurrentThread.CurrentUICulture=[System.Globalization.CultureInfo]::GetCultureInfo('es-ES'); " + command[-1]
                child_versions.append(command[0])
            return real_run(command, **kwargs)
        with tempfile.TemporaryDirectory(prefix='capo-regresion-') as directory:
            private = Path(directory) / "CAPO revisión de Díaz con espacios ñ"
            with patch.object(pat.subprocess, 'run', side_effect=spanish_run):
                pat.protect_private_directory(private)
                payload = 'Prueba cifrada ñ, á, €, 日本語'.encode()
                cipher = pat.backend().dpapi(payload)
                file = private / 'prueba cifrada ñ.dpapi'
                file.write_bytes(cipher)
                # Original bug: the second invocation on the protected folder failed.
                for _ in range(3):
                    pat.protect_private_directory(private)
                    self.assertEqual(file.read_bytes(), cipher)
                    self.assertEqual(pat.backend().dpapi(file.read_bytes(), decrypt=True), payload)
                pat.verify_windows_crypto()
            self.assertEqual(len(child_versions), 4)
            self.assertTrue(all('WindowsPowerShell' in executable for executable in child_versions))

    def test_acl_failure_stops_before_pat_prompt_and_sanitizes_diagnostic(self):
        failure = type('Result', (), {'returncode': 1, 'stderr': json.dumps({'stage':'CAPO_DACL','hresult':-2147024891,'ps':'5.1','culture':'es-AR'}).encode()})()
        with patch.object(pat.subprocess, 'run', return_value=failure):
            with self.assertRaises(pat.SafeError) as caught:
                pat.powershell_private('throw "SYNTHETIC_PRIVATE_VALUE"', {})
            self.assertIn('-2147024891', str(caught.exception))
            self.assertIn('es-AR', str(caught.exception))
            self.assertNotIn('SYNTHETIC_PRIVATE_VALUE', str(caught.exception))
        with patch('sys.argv',['pat','--configure']), patch('sys.stdin.isatty',return_value=True), patch('sys.stderr.isatty',return_value=True), patch.object(pat,'install_runtime',side_effect=pat.SafeError('DACL denied')), patch('getpass.getpass') as prompt:
            with self.assertRaises(pat.SafeError): pat.main()
            prompt.assert_not_called()

    def test_dpapi_preflight_failure_stops_before_secret_entry(self):
        with patch('sys.argv',['pat','--configure']), patch('sys.stdin.isatty',return_value=True), patch('sys.stderr.isatty',return_value=True), patch.object(pat,'install_runtime'), patch.object(pat,'verify_windows_crypto',side_effect=pat.SafeError('DPAPI denied')), patch('getpass.getpass') as prompt, patch.object(pat,'configure_connection') as config:
            with self.assertRaises(pat.SafeError): pat.main()
            prompt.assert_not_called()
            config.assert_not_called()

    def test_configuration_only_capo_readonly_no_token_and_no_oauth(self):
        with tempfile.TemporaryDirectory() as directory, patch.object(pat, 'PRIVATE', Path(directory)):
            output = pat.build_pat_config(CONFIG)
            module = pat.backend()
            old, new = module.parse(CONFIG), module.parse(output)
            self.assertEqual(module.without_capo(old), module.without_capo(new))
            capo = new['mcp_servers'][pat.NAME]
            self.assertEqual(capo['url'], pat.MCP)
            self.assertFalse(capo['enabled'])
            self.assertNotIn('oauth', capo)
            self.assertNotIn('bearer_token_env_var', capo)
            self.assertNotIn('http_headers', capo)
            self.assertNotIn(TOKEN.encode(), output)
            self.assertEqual(pat.build_pat_config(output), output)
            self.assertTrue(module.parse(pat.build_pat_config(output, True))['mcp_servers'][pat.NAME]['enabled'])

    def test_reject_legacy_other_project_and_ambiguous_credential_sources(self):
        for token in ['sbp_legacy_GLOBAL', 'sb_secret_wrong', TOKEN+'\n']:
            with self.assertRaises(pat.SafeError):
                pat.validate_token(token)
        with self.assertRaises(pat.SafeError):
            pat.build_pat_config(CONFIG.replace(pat.REF.encode(), b'other-project'))
        with self.assertRaises(pat.SafeError):
            pat.build_pat_config(CONFIG+b'bearer_token_env_var="UNRELATED_TOKEN"\n')

    @unittest.skipUnless(os.name == 'nt', 'Windows DPAPI/ACL only')
    def test_dpapi_storage_runtime_and_config_acl_on_fixture_only(self):
        with tempfile.TemporaryDirectory(prefix='capo-pat-fixture-') as directory:
            private = Path(directory) / 'private'
            config = Path(directory) / 'config.toml'
            config.write_bytes(CONFIG)
            with patch.object(pat, 'PRIVATE', private), patch.object(pat, 'TOKEN_FILE', private/'capo-desarrollo.dpapi'), patch.object(pat, 'CONFIG', config):
                pat.install_runtime()
                pat.configure_connection(False)
                pat.store_token(TOKEN)
                self.assertEqual(pat.load_token(), TOKEN)
                cipher = pat.TOKEN_FILE.read_bytes()
                self.assertNotIn(TOKEN.encode(), cipher)
                self.assertNotIn(TOKEN.encode(), config.read_bytes())
                self.assertTrue((private/'pat_runtime.py').exists())
                self.assertEqual(pat.backend().without_capo(pat.backend().parse(CONFIG)), pat.backend().without_capo(pat.backend().parse(config.read_bytes())))
                record = json.loads(pat.backend().dpapi(cipher, decrypt=True))
                record['project_ref'] = 'wrong-project'
                pat.TOKEN_FILE.write_bytes(pat.backend().dpapi(json.dumps(record).encode()))
                with self.assertRaises(pat.SafeError):
                    pat.load_token()

    def test_identity_mcp_and_step01_with_read_requests_only(self):
        api = MockAPI()
        with tempfile.TemporaryDirectory() as directory, patch.object(pat, 'PRIVATE', Path(directory)):
            report = pat.verify_remote(TOKEN, api)
            self.assertTrue(report['identity_verified'])
            self.assertTrue(report['mcp_read_only_verified'])
            self.assertTrue(report['step_01_verified'])
            self.assertFalse(report['remote_writes'])
            self.assertFalse(report['migrations_applied'])
            self.assertNotIn(TOKEN, json.dumps(report))
            self.assertNotIn(TOKEN, (Path(directory)/'last-readonly-verification.json').read_text())
        self.assertEqual(api.calls[0][:2], (pat.PROJECT_API, 'GET'))
        self.assertEqual({url for url, _, _ in api.calls}, {pat.PROJECT_API, pat.MCP, pat.QUERY_API})

    def test_fail_closed_before_sql_on_wrong_identity_or_write_tools(self):
        for key, wrong in [('ref', 'other-project'), ('organization_slug', 'other-org'), ('name', 'other-company')]:
            api = MockAPI(); api.project[key] = wrong
            with self.assertRaises(pat.SafeError):
                pat.verify_remote(TOKEN, api)
            self.assertEqual(len(api.calls), 1)
        api = MockAPI(); api.extra_tool = 'apply_migration'
        with self.assertRaises(pat.SafeError):
            pat.verify_remote(TOKEN, api)
        self.assertNotIn(pat.QUERY_API, [url for url, _, _ in api.calls])
        api = MockAPI(); api.role = 'postgres'
        with self.assertRaises(pat.SafeError):
            pat.verify_remote(TOKEN, api)

    def test_fail_closed_on_changed_checkpoint(self):
        for field, value in [('applied_at', '2026-12-13T19:32:15+00:00'), ('project_ref', 'other'), ('code_sha256', 'changed')]:
            checkpoint = copy.deepcopy(META); checkpoint['step_01'][field] = value
            with self.assertRaises(pat.SafeError):
                pat.validate_checkpoint(checkpoint)
        for change in ['rls','counts','steps']:
            checkpoint = copy.deepcopy(META)
            if change == 'rls': checkpoint['rls']['capo_members'] = False
            if change == 'counts': checkpoint['counts']['members'] = 1
            if change == 'steps': checkpoint['steps'].append('02')
            with self.assertRaises(pat.SafeError):
                pat.validate_checkpoint(checkpoint)

    def test_noninteractive_entry_and_visible_header_helper_are_rejected(self):
        with patch('sys.argv', ['pat', '--configure']), patch('sys.stdin.isatty', return_value=False), patch('getpass.getpass') as prompt:
            with self.assertRaises(pat.SafeError): pat.main()
            prompt.assert_not_called()
        with patch('sys.argv', ['pat', '--headers']), patch('sys.stdout.isatty', return_value=True), patch.object(pat, 'load_token') as load:
            with self.assertRaises(pat.SafeError): pat.main()
            load.assert_not_called()

    def test_network_guard_rejects_other_destinations_before_opening(self):
        with patch('urllib.request.build_opener') as opener:
            with self.assertRaises(pat.SafeError):
                pat.request_json('https://api.supabase.com/v1/projects/other', 'GET', TOKEN)
            with self.assertRaises(pat.SafeError):
                pat.request_json('http://api.supabase.com/v1/projects/'+pat.REF, 'GET', TOKEN)
            opener.assert_not_called()

    def test_http_failure_never_prints_server_body_or_token(self):
        error = urllib.error.HTTPError(pat.PROJECT_API, 403, 'denied', {}, io.BytesIO(TOKEN.encode()))
        with patch('urllib.request.build_opener') as build:
            build.return_value.open.side_effect = error
            with self.assertRaises(pat.SafeError) as caught:
                pat.request_json(pat.PROJECT_API, 'GET', TOKEN)
            self.assertNotIn(TOKEN, str(caught.exception))
            self.assertIn('Project settings', str(caught.exception))
            self.assertEqual(build.return_value.open.call_count, 1)

    @unittest.skipUnless(os.name == 'nt', 'Windows fixture only')
    def test_interactive_flow_enables_only_after_all_checks_and_stays_disabled_on_failure(self):
        real_verify = pat.verify_remote
        for success in [True, False]:
            with tempfile.TemporaryDirectory(prefix='capo-pat-flow-fixture-') as directory:
                private, config = Path(directory)/'private', Path(directory)/'config.toml'
                config.write_bytes(CONFIG)
                api = MockAPI()
                if not success: api.tables['counts']['records'] = 1
                stream = io.StringIO()
                with patch.object(pat,'PRIVATE',private), patch.object(pat,'TOKEN_FILE',private/'capo-desarrollo.dpapi'), patch.object(pat,'CONFIG',config), patch('sys.argv',['pat','--configure']), patch('sys.stdin.isatty',return_value=True), patch('sys.stderr.isatty',return_value=True), patch('getpass.getpass',return_value=TOKEN), patch.object(pat,'verify_remote',side_effect=lambda token: real_verify(token,api)), contextlib.redirect_stdout(stream):
                    if success: pat.main()
                    else:
                        with self.assertRaises(pat.SafeError): pat.main()
                    parsed = pat.backend().parse(config.read_bytes())
                    self.assertEqual(parsed['mcp_servers'][pat.NAME]['enabled'], success)
                    self.assertEqual(pat.backend().without_capo(pat.backend().parse(CONFIG)), pat.backend().without_capo(parsed))
                    self.assertNotIn(TOKEN, stream.getvalue())
                    self.assertNotIn(TOKEN.encode(), config.read_bytes())


if __name__ == '__main__':
    unittest.main()
