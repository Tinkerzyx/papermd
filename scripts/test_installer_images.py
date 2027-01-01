"""Exercise the labels drawn on the installer panels without relying on host fonts."""

import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from PIL import Image

import generate_installer_images as images


class InstallerImagesTest(unittest.TestCase):
    def test_sidebar_and_dialog_use_the_configured_identity(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            config = root / "tauri.conf.json"
            config.write_text(json.dumps({"productName": "Test Paper", "version": "2.3.4"}))
            with (
                patch.object(images, "TAURI_CONF", config),
                patch.object(images, "OUT_DIR", root),
                patch.object(images, "draw_centered_text", wraps=images.draw_centered_text) as draw,
            ):
                images.main()
            self.assertEqual([call.args[1] for call in draw.call_args_list], ["Test Paper", "v2.3.4"])
            with Image.open(root / "nsis-sidebar.bmp") as sidebar, Image.open(root / "wix-dialog.bmp") as dialog:
                region = (0, 0, sidebar.width, dialog.height)
                self.assertEqual(sidebar.crop(region).tobytes(), dialog.crop(region).tobytes())


if __name__ == "__main__":
    unittest.main()
