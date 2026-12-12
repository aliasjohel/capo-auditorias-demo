import importlib.util
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('capo_setup', Path(__file__).resolve().parents[2] / 'scripts/configure-capo-mcp.py')
setup = importlib.util.module_from_spec(spec)
spec.loader.exec_module(setup)
ID = '10000000-0000-4000-8000-000000000099'
SECRET = 'synthetic-OAuth-secret-"\\-for-local-tests'
FIXTURE = '''model = "synthetic"
[mcp_servers.aren_synthetic]
url = "https://example.test/never-called"
[mcp_servers.aren_synthetic.oauth]
client_id = "other-client"
client_secret = "synthetic-other-secret"
[mcp_servers.supabase-capo]
url = "https://mcp.supabase.com/mcp?project_ref=pvbrrjaceohzievqhqjp&read_only=true"
[mcp_servers.other_synthetic]
command = "synthetic-never-run"
'''.encode()


class ConfigTests(unittest.TestCase):
    def test_only_capo_changes_and_repeat_is_stable(self):
        updated = setup.build_config(FIXTURE, ID, SECRET)
        self.assertEqual(setup.without_capo(setup.parse(FIXTURE)), setup.without_capo(setup.parse(updated)))
        for name in ['aren_synthetic', 'other_synthetic']:
            self.assertEqual(setup.parse(FIXTURE)['mcp_servers'][name], setup.parse(updated)['mcp_servers'][name])
        self.assertEqual(setup.build_config(updated, ID, SECRET), updated)
        self.assertTrue(setup.safe_summary(updated)['prepared'])
        summary = json.dumps(setup.safe_summary(updated))
        self.assertNotIn(SECRET, summary)
        self.assertNotIn('synthetic-other-secret', summary)
        self.assertFalse(setup.safe_summary(FIXTURE)['prepared'])

    def test_reject_wrong_project_unknown_settings_or_wrong_credentials(self):
        for raw, client_id, secret in [
            (FIXTURE.replace(b'pvbrrjaceohzievqhqjp', b'other-project'), ID, SECRET),
            (FIXTURE.replace(b'[mcp_servers.other_synthetic]', b'bearer_token_env_var="WRONG"\n[mcp_servers.other_synthetic]'), ID, SECRET),
            (FIXTURE, 'not-client-id', SECRET),
            (FIXTURE, ID, 'sb_secret_wrong-kind-of-key'),
            (FIXTURE, ID, 'secret\nnewline'),
        ]:
            with self.assertRaises(ValueError):
                setup.build_config(raw, client_id, secret)

    def test_bom_crlf_quoted_table(self):
        original = b'\xef\xbb\xbf' + FIXTURE.replace(b'[mcp_servers.supabase-capo]', b'[mcp_servers."supabase-capo"]').replace(b'\n', b'\r\n')
        updated = setup.build_config(original, ID, SECRET)
        self.assertTrue(updated.startswith(b'\xef\xbb\xbf'))
        self.assertEqual(setup.without_capo(setup.parse(original)), setup.without_capo(setup.parse(updated)))

    def test_configuration_refuses_noninteractive_secret_entry_before_prompt(self):
        with tempfile.TemporaryDirectory(prefix='capo-oauth-no-input-') as directory:
            path = Path(directory) / 'config.toml'
            path.write_bytes(FIXTURE)
            with patch.object(setup, 'CONFIG', path), patch('sys.argv', ['setup', '--configure']), patch('sys.stdin.isatty', return_value=False), patch('builtins.input') as prompt:
                with self.assertRaises(ValueError):
                    setup.main()
                prompt.assert_not_called()
            self.assertEqual(path.read_bytes(), FIXTURE)

    @unittest.skipUnless(os.name == 'nt', 'DPAPI/ACL are Windows-only')
    def test_encrypted_backup_and_write_with_real_windows_acl_on_fixture_only(self):
        with tempfile.TemporaryDirectory(prefix='capo-oauth-fixture-') as directory:
            path = Path(directory) / 'config.toml'
            path.write_bytes(FIXTURE)
            updated = setup.build_config(FIXTURE, ID, SECRET)
            backup = setup.save_config(path, FIXTURE, updated)
            self.assertEqual(path.read_bytes(), updated)
            self.assertNotIn(b'synthetic-other-secret', backup.read_bytes())
            self.assertEqual(setup.dpapi(backup.read_bytes(), decrypt=True), FIXTURE)
            self.assertEqual(list(path.parent.glob('.capo-config-*.tmp')), [])
            with self.assertRaises(ValueError):
                setup.save_config(path, FIXTURE, updated)


if __name__ == '__main__':
    unittest.main()
