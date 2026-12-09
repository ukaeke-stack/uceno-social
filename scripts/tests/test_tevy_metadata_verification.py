import io
import json
import unittest
from scripts.tevy_metadata_verification import _find_exact_file, fetch_expected_file_metadata

def metadata(version="v2", path="lod0.glb", sha="a"*64, size=123):
    return {"versions":[{"version":version,"files":[{"path":path,"sha256":sha,"bytes":size}]}]}

class Response:
    def __init__(self, body):
        self.body=io.BytesIO(body)
        self.headers={"Content-Length":str(len(body))}
    def __enter__(self): return self
    def __exit__(self,*args): return False
    def geturl(self): return "https://tevy.dev/models/example.json"
    def read(self,n=-1): return self.body.read(n)

class Opener:
    def __init__(self,body): self.body=body
    def open(self,request,timeout=30): return Response(self.body)

class TevyMetadataTests(unittest.TestCase):
    def test_exact_pinned_lod0_metadata_is_returned(self):
        self.assertEqual(_find_exact_file(metadata(),"v2","lod0.glb"),("a"*64,123))
    def test_wrong_version_rejected(self):
        with self.assertRaisesRegex(ValueError,"exactly one"):
            _find_exact_file(metadata(version="v3"),"v2","lod0.glb")
    def test_wrong_file_rejected(self):
        with self.assertRaisesRegex(ValueError,"exactly one"):
            _find_exact_file(metadata(path="lod1.glb"),"v2","lod0.glb")
    def test_missing_hash_rejected(self):
        doc=metadata(); del doc["versions"][0]["files"][0]["sha256"]
        with self.assertRaisesRegex(ValueError,"exactly one"):
            _find_exact_file(doc,"v2","lod0.glb")
    def test_malformed_hash_rejected(self):
        with self.assertRaisesRegex(ValueError,"exactly one"):
            _find_exact_file(metadata(sha="bad"),"v2","lod0.glb")
    def test_missing_size_rejected(self):
        doc=metadata(); del doc["versions"][0]["files"][0]["bytes"]
        with self.assertRaisesRegex(ValueError,"exactly one"):
            _find_exact_file(doc,"v2","lod0.glb")
    def test_duplicate_lod0_rejected(self):
        doc=metadata(); doc["versions"][0]["files"].append(doc["versions"][0]["files"][0])
        with self.assertRaisesRegex(ValueError,"exactly one"):
            _find_exact_file(doc,"v2","lod0.glb")
    def test_nonpositive_size_rejected(self):
        with self.assertRaisesRegex(ValueError,"exactly one"):
            _find_exact_file(metadata(size=0),"v2","lod0.glb")
    def test_metadata_fetch_is_pinned_and_records_provider_values(self):
        body=json.dumps(metadata()).encode()
        result=fetch_expected_file_metadata(
            "https://tevy.dev/models/example.json","v2",
            opener_factory=lambda handler: Opener(body))
        self.assertEqual(result["sha256"],"a"*64)
        self.assertEqual(result["bytes"],123)
        self.assertEqual(result["pinned_version"],"v2")
    def test_rejects_untrusted_metadata_host(self):
        with self.assertRaisesRegex(ValueError,"approved Tevy"):
            fetch_expected_file_metadata("https://evil.example/model.json","v2")
    def test_rejects_latest_alias_as_version(self):
        with self.assertRaisesRegex(ValueError,"explicit version"):
            fetch_expected_file_metadata("https://tevy.dev/models/example.json","latest")
    def test_rejects_wrong_redirect_host(self):
        class RedirectResponse(Response):
            def geturl(self): return "https://evil.example/model.json"
        class RedirectOpener:
            def open(self,request,timeout=30): return RedirectResponse(b"{}")
        with self.assertRaisesRegex(ValueError,"approved Tevy"):
            fetch_expected_file_metadata("https://tevy.dev/models/example.json","v2",
                opener_factory=lambda handler: RedirectOpener())

if __name__ == "__main__":
    unittest.main()
