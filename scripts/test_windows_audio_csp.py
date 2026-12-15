"""Check the Windows audio media policy against the shared Tauri policy."""
import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def directives(path):
    config = json.loads(path.read_text(encoding="utf-8"))
    csp = config["app"]["security"]["csp"]
    return {parts[0]: parts[1:] for directive in csp.split(";") if (parts := directive.split())}


class WindowsAudioCspTests(unittest.TestCase):
    def test_windows_adds_only_the_audio_media_origin(self):
        common = directives(ROOT / "src-tauri/tauri.conf.json")
        windows = directives(ROOT / "src-tauri/tauri.windows.conf.json")
        self.assertEqual(set(common), set(windows))
        for name in common:
            expected = common[name] + (["http://lyrical-audio.localhost"] if name == "media-src" else [])
            self.assertEqual(windows[name], expected, name)


if __name__ == "__main__":
    unittest.main()
