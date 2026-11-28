import json
import tempfile
import unittest
from pathlib import Path

from scripts.validate_uceno_asset_manifests import validate

ROOT = Path(__file__).resolve().parents[2]
SCHEMA = ROOT / "schemas" / "uceno-asset-manifest.schema.json"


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


class UCENOAssetManifestTests(unittest.TestCase):
    def test_valid_minimal_manifest_passes(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "asset.json"
            path.write_text(json.dumps(valid_manifest()), encoding="utf-8")
            self.assertEqual(validate(SCHEMA, [path]), [])

    def test_missing_licence_provenance_fails(self):
        manifest = valid_manifest()
        del manifest["source"]["licence_url"]
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "asset.json"
            path.write_text(json.dumps(manifest), encoding="utf-8")
            errors = validate(SCHEMA, [path])
            self.assertTrue(any("licence_url" in error for error in errors))

    def test_bad_checksum_fails(self):
        manifest = valid_manifest()
        manifest["file"]["sha256"] = "not-a-checksum"
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "asset.json"
            path.write_text(json.dumps(manifest), encoding="utf-8")
            errors = validate(SCHEMA, [path])
            self.assertTrue(any("sha256" in error for error in errors))


if __name__ == "__main__":
    unittest.main()
