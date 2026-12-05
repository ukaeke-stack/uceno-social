import hashlib
import json
import tempfile
import unittest
from pathlib import Path

from scripts.validate_uceno_building_intake import validate_candidate, validate_file


def candidate(**updates):
    value = {
        "id": "tevy-house-001",
        "provider": "tevy",
        "source_url": "https://example.org/assets/house",
        "license": "CC0-1.0",
        "license_url": "https://example.org/license",
        "title": "Modern residential house",
        "category": "architecture/buildings/residential",
        "state": "candidate",
    }
    value.update(updates)
    return value


class BuildingIntakeTests(unittest.TestCase):
    def test_valid_whole_building_candidate_passes(self):
        self.assertEqual(validate_candidate(candidate(), Path.cwd()), [])

    def test_accepts_cottage_as_building_type(self):
        item = candidate(title="Village Cottage")
        self.assertEqual(validate_candidate(item, Path.cwd()), [])

    def test_accepts_rail_island_provider(self):
        item = candidate(provider="rail island", source_url="https://factory.railisland.com/model/proc-building-hospital/", license_url="https://factory.railisland.com/category/building/")
        self.assertEqual(validate_candidate(item, Path.cwd()), [])

    def test_rejects_missing_license_evidence(self):
        item = candidate(license_url="")
        self.assertTrue(any("license_url" in error for error in validate_candidate(item, Path.cwd())))

    def test_rejects_non_cc0_license(self):
        item = candidate(license="CC-BY-4.0")
        self.assertTrue(any("license" in error for error in validate_candidate(item, Path.cwd())))

    def test_rejects_modular_facade(self):
        item = candidate(title="Modern modular facade building")
        self.assertTrue(any("components" in error for error in validate_candidate(item, Path.cwd())))

    def test_rejects_office_furniture_mislabelled_as_building(self):
        item = candidate(title="Modern office desk building")
        self.assertTrue(any("components" in error for error in validate_candidate(item, Path.cwd())))

    def test_rejects_building_part_category(self):
        item = candidate(category="architecture/buildings/components")
        self.assertTrue(any("category" in error for error in validate_candidate(item, Path.cwd())))

    def test_rejects_description_only_building_signal(self):
        item = candidate(title="Concrete modular kit", description="A complete office building")
        self.assertTrue(any("title" in error for error in validate_candidate(item, Path.cwd())))

    def test_downloaded_state_requires_real_file_and_integrity(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "house.glb").write_bytes(b"verified model")
            item = candidate(
                state="downloaded_verified",
                file={
                    "path": "house.glb",
                    "bytes": len(b"verified model"),
                    "sha256": hashlib.sha256(b"verified model").hexdigest(),
                },
                technical={"dimensions_m": [12, 8, 6], "polygon_count": 12000},
            )
            self.assertEqual(validate_candidate(item, root), [])

    def test_rejects_false_download_claim(self):
        with tempfile.TemporaryDirectory() as tmp:
            item = candidate(state="downloaded_verified", file={"path": "missing.glb"})
            errors = validate_candidate(item, Path(tmp))
            self.assertTrue(any("source file does not exist" in error for error in errors))

    def test_rejects_path_traversal(self):
        with tempfile.TemporaryDirectory() as tmp:
            item = candidate(
                state="downloaded_verified",
                file={"path": "../outside.glb", "bytes": 1, "sha256": "0" * 64},
                technical={"dimensions_m": [1, 1, 1], "polygon_count": 1},
            )
            self.assertTrue(any("traversal" in error for error in validate_candidate(item, Path(tmp))))

    def test_rejects_duplicate_ids_in_inventory(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "candidates.json"
            path.write_text(json.dumps([candidate(), candidate()]), encoding="utf-8")
            errors = validate_file(path, Path(tmp))
            self.assertTrue(any("duplicate candidate id" in error for error in errors))


if ( __name__ == "__main__"):
    unittest.main()
