import json
from pathlib import Path
import tempfile
import unittest
from tools.drive import download


class DriveTest(unittest.TestCase):
    def test_scoped_read_and_google_export(self):
        def fetch(path, **params):
            if path == "/abcde/export":
                self.assertEqual(params, {"mimeType": "text/plain"})
                return b"WL-008"
            if path == "/file2":
                return b"WL-007"
            self.assertEqual(path, "")
            if "'sub01' in parents" in params["q"]:
                return json.dumps({"files": [{"id":"file2","name":"../../file.txt","mimeType":"text/plain"}]})
            self.assertIn("'root1' in parents", params["q"])
            if params.get("pageToken"):
                return json.dumps({"files": [{"id":"sub01","mimeType":"application/vnd.google-apps.folder"}]})
            return json.dumps({"files": [{"id":"abcde","mimeType":"application/vnd.google-apps.document"}],
                               "nextPageToken":"continue"})
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp)/"docs"
            self.assertEqual(download("root1",path,fetch),2)
            self.assertEqual((path/"abcde.txt").read_bytes(),b"WL-008")
            self.assertEqual((path/"file2.txt").read_bytes(),b"WL-007")
            with self.assertRaises(ValueError):
                download("root1",path,fetch)
            with self.assertRaises(ValueError):
                download("../../other",Path(temp)/"new",fetch)
            with self.assertRaises(ValueError):
                download("root1",Path(__file__).parent/"docs",fetch)
