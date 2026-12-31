"""Check the offline notice bundled by both the app and the installer."""

from pathlib import Path
import re
import unittest


class LicenseInventoryTest(unittest.TestCase):
    def test_includes_both_desktop_targets_and_resolves_notice_ids(self):
        desktop = Path(__file__).resolve().parents[1] / "apps/desktop"
        inventory = (desktop / "DEPENDENCY_LICENSES.txt").read_text(encoding="utf-8")
        index, notices = inventory.split("\n[1]\n", 1)
        for package in ("react", "objc2-core-text", "webview2-com", "windows-core"):
            self.assertRegex(index, rf"(?m)^{re.escape(package)} [0-9].+ \| \[\d+\]")
        used = set(re.findall(r"\[(\d+)\]", index))
        available = {"1", *re.findall(r"(?m)^\[(\d+)\]$", notices)}
        self.assertFalse(used - available)


if __name__ == "__main__":
    unittest.main()
