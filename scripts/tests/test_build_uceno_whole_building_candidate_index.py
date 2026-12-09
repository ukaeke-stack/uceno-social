import json
import tempfile
import unittest
from pathlib import Path

from scripts.build_uceno_whole_building_candidate_index import build_index, canonical_source_url


class CandidateIndexTests(unittest.TestCase):
    def write_inventory(self, root, name, provider, candidates):
        path = root / name
        path.write_text(json.dumps({"provider": provider, "candidates": candidates}), encoding="utf-8")
        return name

    def item(self, candidate_id, provider, url):
        return {
            "id": candidate_id,
            "provider": provider,
            "source_url": url,
            "state": "candidate",
            "review_status": "not_reviewed",
        }

    def test_combines_provider_inventories_without_promoting_assets(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            a = self.write_inventory(root, "a.json", "alpha", [self.item("a-1", "alpha", "https://a.test/one")])
            b = self.write_inventory(root, "b.json", "beta", [self.item("b-1", "beta", "https://b.test/two")])
            result = build_index(root, (a, b))
            self.assertEqual(result["source_record_count"], 2)
            self.assertEqual(result["unique_candidate_count"], 2)
            self.assertEqual(result["prefab_count"], 0)
            self.assertTrue(all(not item["counted_as_prefab"] for item in result["candidates"]))

    def test_deduplicates_same_source_url_and_preserves_duplicate_evidence(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            a = self.write_inventory(root, "a.json", "alpha", [self.item("a-1", "alpha", "https://assets.test/model/")])
            b = self.write_inventory(root, "b.json", "beta", [self.item("b-1", "beta", "https://assets.test/model")])
            result = build_index(root, (a, b))
            self.assertEqual(result["unique_candidate_count"], 1)
            self.assertEqual(result["duplicate_source_group_count"], 1)
            self.assertEqual(result["duplicate_groups"][0]["duplicate_candidate_ids"], ["b-1"])

    def test_rejects_duplicate_candidate_ids(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            a = self.write_inventory(root, "a.json", "alpha", [self.item("same", "alpha", "https://a.test/1")])
            b = self.write_inventory(root, "b.json", "beta", [self.item("same", "beta", "https://b.test/2")])
            with self.assertRaisesRegex(ValueError, "duplicate candidate id"):
                build_index(root, (a, b))

    def test_rejects_non_candidate_state(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            a = self.write_inventory(root, "a.json", "alpha", [dict(self.item("a-1", "alpha", "https://a.test/1"), state="approved")])
            with self.assertRaisesRegex(ValueError, "candidate state only"):
                build_index(root, (a,))

    def test_rejects_non_https_source(self):
        with self.assertRaisesRegex(ValueError, "HTTPS"):
            canonical_source_url("http://assets.test/model")

    def test_requires_canonical_tevy_metadata_endpoint(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            item = self.item("tevy-office-v2", "tevy", "https://tevy.dev/models/office-tower")
            item["metadata_url"] = "https://tevy.dev/models/office-tower.json"
            inventory = self.write_inventory(root, "tevy.json", "tevy", [item])
            result = build_index(root, (inventory,))
            self.assertEqual(
                result["candidates"][0]["canonical_metadata_url"],
                "https://tevy.dev/models/office-tower.json",
            )

    def test_rejects_tevy_metadata_endpoint_for_different_model(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            item = self.item("tevy-office-v2", "tevy", "https://tevy.dev/models/office-tower")
            item["metadata_url"] = "https://tevy.dev/models/apartment-block.json"
            inventory = self.write_inventory(root, "tevy.json", "tevy", [item])
            with self.assertRaisesRegex(ValueError, "canonical model JSON endpoint"):
                build_index(root, (inventory,))

    def test_rejects_tevy_metadata_endpoint_on_untrusted_host(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            item = self.item("tevy-office-v2", "tevy", "https://tevy.dev/models/office-tower")
            item["metadata_url"] = "https://attacker.example/models/office-tower.json"
            inventory = self.write_inventory(root, "tevy.json", "tevy", [item])
            with self.assertRaisesRegex(ValueError, "canonical model JSON endpoint"):
                build_index(root, (inventory,))


if __name__ == "__main__":
    unittest.main()
