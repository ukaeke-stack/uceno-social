import hashlib
import struct
import io
import json
import tempfile
import unittest
from unittest.mock import patch
from pathlib import Path

from scripts.download_uceno_building_candidate import (
    SameHostHTTPSRedirectHandler,
    download_candidate,
)


def valid_glb():
    ktx2_identifier = bytes((0xAB, 0x4B, 0x54, 0x58, 0x20, 0x32, 0x30, 0xBB, 0x0D, 0x0A, 0x1A, 0x0A))
    ktx2_header = struct.pack("<12s13I2Q", ktx2_identifier, 37, 1, 4, 4, 0, 0, 1, 1, 0, 104, 28, 0, 0, 0, 0)
    ktx2_level = struct.pack("<QQQ", 132, 4, 4)
    ktx2_dfd = struct.pack("<I", 28) + bytes(24)
    ktx2 = ktx2_header + ktx2_level + ktx2_dfd + bytes((1, 2, 3, 4))
    binary = bytes(36) + ktx2
    document = {
        "asset": {"version": "2.0"},
        "buffers": [{"byteLength": len(binary)}],
        "bufferViews": [
            {"buffer": 0, "byteLength": 36},
            {"buffer": 0, "byteOffset": 36, "byteLength": len(ktx2)},
        ],
        "accessors": [{"bufferView": 0, "componentType": 5126, "count": 3, "type": "VEC3"}],
        "meshes": [{"primitives": [{"attributes": {"POSITION": 0}}]}],
        "images": [{"bufferView": 1, "mimeType": "image/ktx2"}],
        "textures": [{"extensions": {"KHR_texture_basisu": {"source": 0}}}],
        "extensionsUsed": ["KHR_texture_basisu"],
    }
    encoded = json.dumps(document, separators=(",", ":")).encode()
    encoded += b" " * ((4 - len(encoded) % 4) % 4)
    chunks = struct.pack("<II", len(encoded), 0x4E4F534A) + encoded
    chunks += struct.pack("<II", len(binary), 0x004E4942) + binary
    return struct.pack("<4sII", b"glTF", 2, 12 + len(chunks)) + chunks


class FakeResponse:
    def __init__(self, data, url, content_type):
        self.data = io.BytesIO(data)
        self.url = url
        self.headers = {"Content-Type": content_type, "Content-Length": str(len(data))}

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False

    def geturl(self):
        return self.url

    def read(self, size=-1):
        return self.data.read(size)


class FakeOpener:
    def __init__(self, data, metadata_override=None, content_type="model/gltf-binary"):
        self.data = data
        self.metadata_override = metadata_override
        self.content_type = content_type

    def open(self, request, timeout=30):
        if request.full_url.endswith(".json"):
            pinned_v1 = {
                "lod": 0,
                "path": "/models/house/v1/lod0.glb",
                "bytes": len(self.data),
                "sha256": hashlib.sha256(self.data).hexdigest(),
            }
            latest_v2 = {
                "lod": 0,
                "path": "/models/house/v2/lod0.glb",
                "bytes": len(self.data) + 1,
                "sha256": "f" * 64,
            }
            metadata = {
                "schema": 1,
                "slug": "house",
                "version": 2,
                "files": [latest_v2],
                "versions": [
                    {"version": 2, "files": [latest_v2]},
                    {"version": 1, "files": [pinned_v1]},
                ],
            }
            if self.metadata_override:
                metadata.update(self.metadata_override)
            return FakeResponse(json.dumps(metadata).encode(), request.full_url, "application/json")
        return FakeResponse(self.data, "https://tevy.dev/models/house/v1/lod0.glb", self.content_type)


def fake_factory(data, content_type="model/gltf-binary", metadata_override=None):
    return lambda handler: FakeOpener(data, metadata_override, content_type)


def candidate(**updates):
    value = {
        "id": "tevy-house-v1",
        "provider": "tevy",
        "title": "Modern house",
        "state": "candidate",
        "review_status": "not_reviewed",
        "license": "CC0-1.0",
        "license_url": "https://tevy.dev/models/house",
        "source_url": "https://tevy.dev/models/house",
        "metadata_url": "https://tevy.dev/models/house.json",
        "download_url": "https://tevy.dev/models/house/v1/lod0.glb",
    }
    value.update(updates)
    return value


class DownloadQuarantineTests(unittest.TestCase):
    def test_downloads_valid_glb_to_quarantine_with_provenance(self):
        blob = valid_glb()
        with tempfile.TemporaryDirectory() as tmp:
            result = download_candidate(candidate(), Path(tmp), fake_factory(blob))
            file_path = Path(result["file"]["path"])
            self.assertTrue(file_path.is_file())
            self.assertEqual(result["file"]["sha256"], hashlib.sha256(blob).hexdigest())
            self.assertEqual(result["state"], "downloaded_quarantined")
            self.assertFalse(result["checks"]["approved_prefab"])
            self.assertTrue(file_path.with_suffix(".provenance.json").is_file())

    def test_records_provider_metadata_verification(self):
        blob = valid_glb()
        with tempfile.TemporaryDirectory() as tmp:
            result = download_candidate(candidate(), Path(tmp), fake_factory(blob))
            self.assertTrue(result["checks"]["provider_metadata_verified"])
            self.assertTrue(result["checks"]["provider_size_match"])
            self.assertTrue(result["checks"]["provider_sha256_match"])

    def test_rejects_provider_byte_size_mismatch_and_cleans_temporary_file(self):
        blob = valid_glb()
        with tempfile.TemporaryDirectory() as tmp:
            override = {"versions": [{"version": 1, "files": [{"lod": 0, "path": "/models/house/v1/lod0.glb",
                "bytes": len(blob) + 1, "sha256": hashlib.sha256(blob).hexdigest()}]}]}
            with self.assertRaisesRegex(ValueError, "byte size does not match"):
                download_candidate(candidate(), Path(tmp), fake_factory(blob, metadata_override=override))
            self.assertEqual(list((Path(tmp) / "tevy-house-v1").glob("*.glb")), [])
            self.assertEqual(list((Path(tmp) / "tevy-house-v1").glob("*.part")), [])

    def test_rejects_provider_sha256_mismatch_and_cleans_temporary_file(self):
        blob = valid_glb()
        with tempfile.TemporaryDirectory() as tmp:
            override = {"versions": [{"version": 1, "files": [{"lod": 0, "path": "/models/house/v1/lod0.glb",
                "bytes": len(blob), "sha256": "0" * 64}]}]}
            with self.assertRaisesRegex(ValueError, "SHA-256 does not match"):
                download_candidate(candidate(), Path(tmp), fake_factory(blob, metadata_override=override))
            self.assertEqual(list((Path(tmp) / "tevy-house-v1").glob("*.glb")), [])
            self.assertEqual(list((Path(tmp) / "tevy-house-v1").glob("*.part")), [])

    def test_rejects_provider_metadata_version_mismatch(self):
        blob = valid_glb()
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaisesRegex(ValueError, "exactly one record for the pinned version"):
                download_candidate(candidate(), Path(tmp), fake_factory(blob, metadata_override={"versions": [{"version": 2, "files": []}]}))

    def test_manifest_write_failure_does_not_leave_orphaned_glb(self):
        blob = valid_glb()
        with tempfile.TemporaryDirectory() as tmp:
            with patch.object(Path, "write_text", side_effect=OSError("disk write failed")):
                with self.assertRaisesRegex(OSError, "disk write failed"):
                    download_candidate(candidate(), Path(tmp), fake_factory(blob))
            candidate_dir = Path(tmp) / "tevy-house-v1"
            self.assertEqual(list(candidate_dir.glob("*.glb")), [])
            self.assertEqual(list(candidate_dir.glob("*.part")), [])

    def test_reuses_existing_content_addressed_asset_only_when_hash_matches(self):
        blob = valid_glb()
        digest = hashlib.sha256(blob).hexdigest()
        with tempfile.TemporaryDirectory() as tmp:
            candidate_dir = Path(tmp) / "tevy-house-v1"
            candidate_dir.mkdir()
            existing = candidate_dir / f"{digest}.glb"
            existing.write_bytes(blob)
            result = download_candidate(candidate(), Path(tmp), fake_factory(blob))
            self.assertEqual(Path(result["file"]["path"]).read_bytes(), blob)
            self.assertTrue(Path(result["file"]["path"]).with_suffix(".provenance.json").is_file())

    def test_refuses_to_overwrite_corrupt_content_addressed_asset(self):
        blob = valid_glb()
        digest = hashlib.sha256(blob).hexdigest()
        with tempfile.TemporaryDirectory() as tmp:
            candidate_dir = Path(tmp) / "tevy-house-v1"
            candidate_dir.mkdir()
            existing = candidate_dir / f"{digest}.glb"
            existing.write_bytes(b"corrupt pre-existing content")
            with self.assertRaisesRegex(ValueError, "existing content-addressed"):
                download_candidate(candidate(), Path(tmp), fake_factory(blob))
            self.assertEqual(existing.read_bytes(), b"corrupt pre-existing content")
            self.assertEqual(list(candidate_dir.glob("*.part")), [])

    def test_rejects_non_glb_response(self):
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaisesRegex(ValueError, "failed structural validation"):
                download_candidate(candidate(), Path(tmp), fake_factory(b"<html>not a model</html>"))

    def test_rejects_wrong_content_type(self):
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaisesRegex(ValueError, "unexpected GLB content type"):
                download_candidate(candidate(), Path(tmp), fake_factory(valid_glb(), "text/html"))

    def test_rejects_download_url_on_different_host(self):
        with tempfile.TemporaryDirectory() as tmp:
            item = candidate(download_url="https://cdn.example.org/house.glb")
            with self.assertRaisesRegex(ValueError, "allowlist"):
                download_candidate(item, Path(tmp), fake_factory(valid_glb()))

    def test_rejects_nonstandard_https_download_port(self):
        with tempfile.TemporaryDirectory() as tmp:
            item = candidate(download_url="https://tevy.dev:8443/models/house/v1/lod0.glb")
            with self.assertRaisesRegex(ValueError, "standard HTTPS port"):
                download_candidate(item, Path(tmp), fake_factory(valid_glb()))

    def test_rejects_missing_license_evidence_url(self):
        with tempfile.TemporaryDirectory() as tmp:
            item = candidate(license_url=None)
            with self.assertRaisesRegex(ValueError, "source URL must be a string"):
                download_candidate(item, Path(tmp), fake_factory(valid_glb()))

    def test_rejects_license_evidence_on_different_host(self):
        with tempfile.TemporaryDirectory() as tmp:
            item = candidate(license_url="https://unrelated.example/license")
            with self.assertRaisesRegex(ValueError, "allowlist"):
                download_candidate(item, Path(tmp), fake_factory(valid_glb()))

    def test_rejects_candidate_without_cc0_claim(self):
        with tempfile.TemporaryDirectory() as tmp:
            item = candidate(license="CC-BY-4.0")
            with self.assertRaisesRegex(ValueError, "CC0-1.0"):
                download_candidate(item, Path(tmp), fake_factory(valid_glb()))

    def test_rejects_oversized_download_before_streaming(self):
        with tempfile.TemporaryDirectory() as tmp:
            class LargeResponse(FakeResponse):
                def __init__(self):
                    super().__init__(valid_glb(), "https://tevy.dev/models/house/v1/lod0.glb", "model/gltf-binary")
                    self.headers["Content-Length"] = "999999"
            class LargeOpener:
                def open(self, request, timeout=30):
                    if request.full_url.endswith(".json"):
                        return FakeOpener(valid_glb()).open(request, timeout=timeout)
                    return LargeResponse()
            with self.assertRaisesRegex(ValueError, "size limit"):
                download_candidate(candidate(), Path(tmp), lambda handler: LargeOpener(), max_bytes=1000)

    def test_redirect_handler_rejects_cross_host_redirect(self):
        handler = SameHostHTTPSRedirectHandler("tevy.dev")
        request = type("Request", (), {"full_url": "https://tevy.dev/model.glb"})()
        with self.assertRaisesRegex(ValueError, "redirect left"):
            handler.redirect_request(request, None, 302, "Found", {}, "https://evil.example/model.glb")

    def test_redirect_handler_rejects_nonstandard_https_port(self):
        handler = SameHostHTTPSRedirectHandler("tevy.dev")
        request = type("Request", (), {"full_url": "https://tevy.dev/model.glb"})()
        with self.assertRaisesRegex(ValueError, "redirect left"):
            handler.redirect_request(request, None, 302, "Found", {}, "https://tevy.dev:8443/model.glb")



    def test_rejects_duplicate_provider_lod0_records(self):
        blob = valid_glb()
        record = {"lod": 0, "path": "/models/house/v1/lod0.glb",
                  "bytes": len(blob), "sha256": hashlib.sha256(blob).hexdigest()}
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaisesRegex(ValueError, "exactly one LOD0"):
                download_candidate(candidate(), Path(tmp), fake_factory(
                    blob, metadata_override={"versions": [{"version": 1, "files": [record, record]}]}))

    def test_rejects_missing_provider_sha256(self):
        blob = valid_glb()
        record = {"lod": 0, "path": "/models/house/v1/lod0.glb", "bytes": len(blob)}
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaisesRegex(ValueError, "SHA-256"):
                download_candidate(candidate(), Path(tmp), fake_factory(
                    blob, metadata_override={"versions": [{"version": 1, "files": [record]}]}))

    def test_rejects_malformed_provider_sha256(self):
        blob = valid_glb()
        record = {"lod": 0, "path": "/models/house/v1/lod0.glb",
                  "bytes": len(blob), "sha256": "not-a-digest"}
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaisesRegex(ValueError, "SHA-256"):
                download_candidate(candidate(), Path(tmp), fake_factory(
                    blob, metadata_override={"versions": [{"version": 1, "files": [record]}]}))

    def test_rejects_provider_lod0_path_mismatch(self):
        blob = valid_glb()
        record = {"lod": 0, "path": "/models/house/v1/lod1.glb",
                  "bytes": len(blob), "sha256": hashlib.sha256(blob).hexdigest()}
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaisesRegex(ValueError, "path does not match"):
                download_candidate(candidate(), Path(tmp), fake_factory(
                    blob, metadata_override={"versions": [{"version": 1, "files": [record]}]}))

    def test_rejects_metadata_url_for_another_model_slug(self):
        blob = valid_glb()
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaisesRegex(ValueError, "match the candidate model slug"):
                download_candidate(candidate(metadata_url="https://tevy.dev/models/other.json"),
                                  Path(tmp), fake_factory(blob))

    def test_rejects_metadata_slug_mismatch(self):
        blob = valid_glb()
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaisesRegex(ValueError, "slug or pinned version"):
                download_candidate(candidate(), Path(tmp), fake_factory(
                    blob, metadata_override={"slug": "other"}))

    def test_selects_pinned_version_files_not_latest_top_level_files(self):
        blob = valid_glb()
        with tempfile.TemporaryDirectory() as tmp:
            result = download_candidate(candidate(), Path(tmp), fake_factory(blob))
            self.assertTrue(result["checks"]["provider_metadata_verified"])
            self.assertEqual(result["file"]["bytes"], len(blob))

    def test_rejects_duplicate_pinned_version_records(self):
        blob = valid_glb()
        record = {"lod": 0, "path": "/models/house/v1/lod0.glb",
                  "bytes": len(blob), "sha256": hashlib.sha256(blob).hexdigest()}
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaisesRegex(ValueError, "exactly one record for the pinned version"):
                download_candidate(candidate(), Path(tmp), fake_factory(
                    blob, metadata_override={"versions": [
                        {"version": 1, "files": [record]},
                        {"version": 1, "files": [record]},
                    ]}))

    def test_rejects_non_integer_pinned_version_number(self):
        blob = valid_glb()
        record = {"lod": 0, "path": "/models/house/v1/lod0.glb",
                  "bytes": len(blob), "sha256": hashlib.sha256(blob).hexdigest()}
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaisesRegex(ValueError, "exactly one record for the pinned version"):
                download_candidate(candidate(), Path(tmp), fake_factory(
                    blob, metadata_override={"versions": [{"version": 1.0, "files": [record]}]}))

    def test_rejects_non_integer_lod_number(self):
        blob = valid_glb()
        record = {"lod": 0.0, "path": "/models/house/v1/lod0.glb",
                  "bytes": len(blob), "sha256": hashlib.sha256(blob).hexdigest()}
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaisesRegex(ValueError, "exactly one LOD0"):
                download_candidate(candidate(), Path(tmp), fake_factory(
                    blob, metadata_override={"versions": [{"version": 1, "files": [record]}]}))

    def test_accepts_documented_version_history_without_undocumented_schema_or_slug(self):
        blob = valid_glb()
        record = {
            "lod": 0,
            "url": "https://tevy.dev/models/house/v1/lod0.glb",
            "size": len(blob),
            "sha256": hashlib.sha256(blob).hexdigest(),
        }
        override = {
            "schema": None,
            "slug": None,
            "versions": [{"version": 1, "files": [record]}],
        }
        with tempfile.TemporaryDirectory() as tmp:
            result = download_candidate(candidate(), Path(tmp),
                                        fake_factory(blob, metadata_override=override))
            self.assertTrue(result["checks"]["provider_metadata_verified"])
            self.assertEqual(result["file"]["bytes"], len(blob))

    def test_rejects_documented_metadata_file_url_for_another_asset(self):
        blob = valid_glb()
        record = {
            "lod": 0,
            "url": "https://tevy.dev/models/other/v1/lod0.glb",
            "size": len(blob),
            "sha256": hashlib.sha256(blob).hexdigest(),
        }
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaisesRegex(ValueError, "URL does not match"):
                download_candidate(candidate(), Path(tmp), fake_factory(
                    blob, metadata_override={"versions": [{"version": 1, "files": [record]}]}))

    def test_rejects_unsupported_provider_metadata_schema(self):
        blob = valid_glb()
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaisesRegex(ValueError, "schema is missing or unsupported"):
                download_candidate(candidate(), Path(tmp), fake_factory(
                    blob, metadata_override={"schema": 2}))

    def test_rejects_non_integer_provider_metadata_schema(self):
        blob = valid_glb()
        for schema in (1.0, True):
            with self.subTest(schema=schema), tempfile.TemporaryDirectory() as tmp:
                with self.assertRaisesRegex(ValueError, "schema is missing or unsupported"):
                    download_candidate(candidate(), Path(tmp), fake_factory(
                        blob, metadata_override={"schema": schema}))

if __name__ == "__main__":
    unittest.main()
