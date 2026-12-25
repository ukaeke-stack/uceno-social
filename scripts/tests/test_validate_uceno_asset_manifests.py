import hashlib
import json
import tempfile
import unittest
from pathlib import Path

from scripts.validate_uceno_asset_manifests import validate

ROOT = Path(__file__).resolve().parents[2]
SCHEMA = ROOT / "schemas" / "uceno-asset-manifest.schema.json"
SOURCE_PATH = "Assets/Source/tower.glb"
SOURCE_BYTES = b"UCENO verified source asset bytes"


def valid_manifest():
    return {
        "schema_version": 1,
        "asset_id": "uceno-meridian-tower-001",
        "name": "Meridian Prime Signature Tower",
        "asset_type": "architecture",
        "asset_role": "complete_building",
        "city_ids": ["MeridianPrime"],
        "source": {
            "provider": "UCENO Original Production",
            "source_page_url": "https://example.org/assets/meridian-tower",
            "licence_name": "Work-for-hire agreement",
            "licence_url": "https://example.org/licence",
            "commercial_use_verified": True,
            "acquired_at": "2026-11-28T12:00:00Z"
        },
        "file": {
            "original_filename": "meridian-tower.glb",
            "format": "glb",
            "bytes": 4096,
            "sha256": "a" * 64
        },
        "pipeline": {"status": "discovered"}
    }


def attach_source(manifest, content=SOURCE_BYTES):
    manifest["file"]["source_path"] = SOURCE_PATH
    manifest["file"]["bytes"] = len(content)
    manifest["file"]["sha256"] = hashlib.sha256(content).hexdigest()
    return {SOURCE_PATH: content}


class UCENOAssetManifestTests(unittest.TestCase):
    def validate_manifest(self, manifest, source_files=None):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            for relative_path, content in (source_files or {}).items():
                target = root / relative_path
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(content)
            path = root / "asset.json"
            path.write_text(json.dumps(manifest), encoding="utf-8")
            return validate(SCHEMA, [path], source_root=root)

    def test_valid_minimal_discovery_manifest_passes_without_downloaded_file(self):
        self.assertEqual(self.validate_manifest(valid_manifest()), [])

    def test_duplicate_manifest_json_keys_are_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            path = root / "duplicate.json"
            path.write_text('{"schema_version": 1, "schema_version": 1}', encoding="utf-8")
            errors = validate(SCHEMA, [path], source_root=root)
        self.assertTrue(any("duplicate JSON object key: schema_version" in error for error in errors))

    def test_duplicate_schema_json_keys_are_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            schema = root / "duplicate-schema.json"
            schema.write_text('{"type": "object", "type": "array"}', encoding="utf-8")
            manifest = root / "manifest.json"
            manifest.write_text("{}", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "duplicate JSON object key: type"):
                validate(schema, [manifest], source_root=root)

    def test_missing_licence_provenance_fails(self):
        manifest = valid_manifest()
        del manifest["source"]["licence_url"]
        errors = self.validate_manifest(manifest)
        self.assertTrue(any("licence_url" in error for error in errors))

    def test_bad_checksum_shape_fails_schema_validation(self):
        manifest = valid_manifest()
        manifest["file"]["sha256"] = "not-a-checksum"
        errors = self.validate_manifest(manifest)
        self.assertTrue(any("sha256" in error for error in errors))

    def test_source_verified_does_not_claim_a_download(self):
        manifest = valid_manifest()
        manifest["pipeline"]["status"] = "source_verified"
        self.assertEqual(self.validate_manifest(manifest), [])

    def test_downloaded_asset_requires_verified_local_source_path(self):
        manifest = valid_manifest()
        manifest["pipeline"]["status"] = "downloaded_verified"
        errors = self.validate_manifest(manifest)
        self.assertTrue(any("file.source_path" in error for error in errors))

    def test_downloaded_asset_passes_when_real_file_size_and_sha256_match(self):
        manifest = valid_manifest()
        manifest["pipeline"]["status"] = "downloaded_verified"
        source_files = attach_source(manifest)
        self.assertEqual(self.validate_manifest(manifest, source_files), [])

    def test_downloaded_asset_rejects_missing_local_source_file(self):
        manifest = valid_manifest()
        manifest["pipeline"]["status"] = "downloaded_verified"
        attach_source(manifest)
        errors = self.validate_manifest(manifest)
        self.assertTrue(any("source file does not exist" in error for error in errors))

    def test_downloaded_asset_rejects_source_file_size_mismatch(self):
        manifest = valid_manifest()
        manifest["pipeline"]["status"] = "downloaded_verified"
        source_files = attach_source(manifest)
        manifest["file"]["bytes"] += 1
        errors = self.validate_manifest(manifest, source_files)
        self.assertTrue(any("file.bytes" in error for error in errors))

    def test_downloaded_asset_rejects_source_file_checksum_mismatch(self):
        manifest = valid_manifest()
        manifest["pipeline"]["status"] = "downloaded_verified"
        source_files = attach_source(manifest)
        manifest["file"]["sha256"] = "0" * 64
        errors = self.validate_manifest(manifest, source_files)
        self.assertTrue(any("file.sha256" in error for error in errors))

    def test_downloaded_asset_rejects_parent_directory_traversal(self):
        manifest = valid_manifest()
        manifest["pipeline"]["status"] = "downloaded_verified"
        manifest["file"]["source_path"] = "../outside/tower.glb"
        errors = self.validate_manifest(manifest)
        self.assertTrue(any("parent-directory traversal" in error for error in errors))

    def test_downloaded_asset_rejects_absolute_source_paths(self):
        manifest = valid_manifest()
        manifest["pipeline"]["status"] = "downloaded_verified"
        manifest["file"]["source_path"] = str(Path("/tmp/tower.glb"))
        errors = self.validate_manifest(manifest)
        self.assertTrue(any("absolute paths" in error for error in errors))

    def test_downloaded_asset_rejects_windows_separators(self):
        manifest = valid_manifest()
        manifest["pipeline"]["status"] = "downloaded_verified"
        manifest["file"]["source_path"] = r"Assets\Source\tower.glb"
        errors = self.validate_manifest(manifest)
        self.assertTrue(any("relative POSIX path" in error for error in errors))

    def test_approved_asset_requires_human_city_fit_review(self):
        manifest = valid_manifest()
        manifest["pipeline"]["status"] = "art_review_approved"
        source_files = attach_source(manifest)
        errors = self.validate_manifest(manifest, source_files)
        self.assertTrue(any("review.art_status" in error for error in errors))
        self.assertTrue(any("review.city_fit" in error for error in errors))

    def test_technical_review_state_requires_explicit_pass(self):
        manifest = valid_manifest()
        manifest["pipeline"]["status"] = "technical_review_passed"
        source_files = attach_source(manifest)
        manifest["technical"] = {
            "real_world_dimensions_m": [10, 20, 30],
            "polygon_count": 1200,
            "has_uvs": True,
            "has_textures": True,
            "dependencies_verified": True,
        }
        manifest["review"] = {"technical_status": "pending"}
        errors = self.validate_manifest(manifest, source_files)
        self.assertTrue(any("review.technical_status" in error for error in errors))

    def test_technical_review_state_passes_only_with_recorded_technical_approval(self):
        manifest = valid_manifest()
        manifest["pipeline"]["status"] = "technical_review_passed"
        source_files = attach_source(manifest)
        manifest["technical"] = {
            "real_world_dimensions_m": [10, 20, 30],
            "polygon_count": 1200,
            "has_uvs": True,
            "has_textures": True,
            "dependencies_verified": True,
        }
        manifest["review"] = {"technical_status": "passed"}
        self.assertEqual(self.validate_manifest(manifest, source_files), [])

    def performance_ready_manifest(self):
        manifest = valid_manifest()
        manifest["pipeline"]["status"] = "performance_passed"
        source_files = attach_source(manifest)
        manifest["technical"] = {
            "real_world_dimensions_m": [10, 20, 30],
            "polygon_count": 1200,
            "has_uvs": True,
            "has_textures": True,
            "dependencies_verified": True,
        }
        manifest["review"] = {
            "technical_status": "passed",
            "art_status": "approved",
            "city_fit": "approved",
            "reviewer": "UCENO Art Review",
            "reviewed_at": "2026-11-29T12:00:00Z",
            "review_notes": "Visual and city-fit review completed.",
        }
        manifest["unity"] = {
            "import_status": "passed",
            "unity_version": "6000.3",
            "imported_asset_path": "Assets/UCENO/Cities/meridian/tower.glb",
            "prefab_path": "Assets/UCENO/Cities/meridian/tower.prefab",
            "prefab_guid": "a" * 32,
            "scene_paths": ["Assets/UCENO/Scenes/Meridian.unity"],
        }
        manifest["performance"] = {
            "status": "passed",
            "platform": "android",
            "device_tier": "low",
            "device_model": "Test Android Device",
            "measured_at": "2026-11-30T12:00:00Z",
            "reviewer": "UCENO Performance QA",
            "fps_min": 30,
            "frame_time_ms_p95": 33.3,
            "memory_mb": 512,
            "gpu_memory_mb": 128,
            "draw_calls": 80,
            "triangle_count": 250000,
            "texture_memory_mb": 96,
            "load_time_ms": 1800,
            "addressables_download_bytes": 1024,
            "test_report_url": "https://example.org/reports/android-performance",
        }
        return manifest, source_files

    def test_performance_passed_state_requires_android_measurements(self):
        manifest, source_files = self.performance_ready_manifest()
        del manifest["performance"]
        errors = self.validate_manifest(manifest, source_files)
        self.assertTrue(any("performance.status" in error for error in errors))
        self.assertTrue(any("performance.device_model" in error for error in errors))

    def test_performance_passed_state_accepts_complete_android_measurement_record(self):
        manifest, source_files = self.performance_ready_manifest()
        self.assertEqual(self.validate_manifest(manifest, source_files), [])

    def test_published_asset_passes_with_complete_release_evidence(self):
        manifest, source_files = self.performance_ready_manifest()
        manifest["pipeline"].update({
            "status": "published",
            "content_version": "uceno-city-2026.12.25.1",
            "published_at": "2026-12-25T12:00:00Z",
            "ci_run_url": "https://github.com/ukaeke-stack/uceno-social/actions/runs/123",
        })
        manifest["unity"]["addressables_group"] = "UCENO-Cities"
        manifest["unity"]["addressable_key"] = "cities/meridian/tower"
        self.assertEqual(self.validate_manifest(manifest, source_files), [])

    def test_published_asset_requires_addressables_and_release_evidence(self):
        manifest = valid_manifest()
        manifest["pipeline"]["status"] = "published"
        errors = self.validate_manifest(manifest)
        self.assertTrue(any("unity.addressable_key" in error for error in errors))
        self.assertTrue(any("pipeline.content_version" in error for error in errors))

    def test_downloaded_asset_rejects_symlink_escape_from_source_root(self):
        manifest = valid_manifest()
        manifest["pipeline"]["status"] = "downloaded_verified"
        manifest["file"]["source_path"] = "Assets/Source/linked-tower.glb"
        with tempfile.TemporaryDirectory() as directory, tempfile.TemporaryDirectory() as outside:
            root = Path(directory)
            outside_file = Path(outside) / "tower.glb"
            outside_file.write_bytes(SOURCE_BYTES)
            link = root / manifest["file"]["source_path"]
            link.parent.mkdir(parents=True, exist_ok=True)
            link.symlink_to(outside_file)
            manifest["file"]["bytes"] = len(SOURCE_BYTES)
            manifest["file"]["sha256"] = hashlib.sha256(SOURCE_BYTES).hexdigest()
            path = root / "asset.json"
            path.write_text(json.dumps(manifest), encoding="utf-8")
            errors = validate(SCHEMA, [path], source_root=root)
        self.assertTrue(any("resolved source file must remain inside" in error for error in errors))


if __name__ == "__main__":
    unittest.main()
