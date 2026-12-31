"""Run on Windows after installing the current-user NSIS package."""

import json
from pathlib import Path
import sys
import unittest

if sys.platform == "win32":
    import winreg


@unittest.skipUnless(sys.platform == "win32", "requires a Windows NSIS installation")
class WindowsAssociationsTest(unittest.TestCase):
    def test_open_with_registrations_use_the_installed_papermd_binary(self):
        tauri = Path(__file__).resolve().parents[1] / "apps/desktop/src-tauri"
        config = json.loads((tauri / "tauri.conf.json").read_text(encoding="utf-8"))
        prog_id = "PaperMd.Markdown"
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Classes") as classes:
            command = winreg.QueryValue(classes, prog_id + r"\shell\open\command")
            self.assertTrue(command.endswith('\\PaperMd.exe" "%1"'))
            self.assertTrue(Path(command.split('"')[1]).is_file())
            for ext in config["bundle"]["fileAssociations"][0]["ext"]:
                with self.subTest(extension=ext):
                    with winreg.OpenKey(classes, rf".{ext}\OpenWithProgids") as key:
                        self.assertEqual(winreg.QueryValueEx(key, prog_id)[0], "")
            try:
                other = winreg.QueryValue(classes, r"Markdown Document\shell\open\command")
            except FileNotFoundError:
                return
            self.assertNotEqual(other, command)


if __name__ == "__main__":
    unittest.main()
