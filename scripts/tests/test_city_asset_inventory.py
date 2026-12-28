import unittest

from scripts.city_asset_inventory import (
    InventoryError, reconcile_observation, transition_record, validate_inventory,
)

STAMP = "2026-12-28T10:00:00Z"
LICENCE = {"name": "CC0 1.0", "evidence_url": "https://example.org/licence",
           "review_status": "verified"}


def base_inventory(records=None):
    return {"schema_version": 1, "updated_at": STAMP, "records": records or []}


def observation(provider="provider-a", source="model-1", **extra):
    return {"provider_id": provider, "source_model_id": source,
            "source_url": "https://example.org/model", "observed_at": STAMP, **extra}


class CityAssetInventoryTests(unittest.TestCase):
    def test_repeated_provider_source_identity_updates_one_record(self):
        first = reconcile_observation(base_inventory(), observation(city="SolsticeBay"))
        second = reconcile_observation(first, observation(city="SolsticeBay", source_revision="rev-2"))
        self.assertEqual(len(second["records"]), 1)
        self.assertEqual(len(second["records"][0]["observations"]), 2)

    def test_same_slug_from_different_providers_is_distinct(self):
        result = reconcile_observation(base_inventory(), observation("provider-a", "same-slug"))
        result = reconcile_observation(result, observation("provider-b", "same-slug"))
        self.assertEqual(len(result["records"]), 2)

    def test_city_reassignment_preserves_allocation_history(self):
        result = reconcile_observation(base_inventory(), observation(city="SolsticeBay"))
        result = reconcile_observation(result, observation(city="MonsoonHarbour"))
        record = result["records"][0]
        self.assertEqual(record["city"], "MonsoonHarbour")
        self.assertEqual([x["city"] for x in record["allocation_history"]],
                         ["SolsticeBay", "MonsoonHarbour"])

    def test_cross_provider_same_binary_hash_is_reported_as_duplicate(self):
        digest = "a" * 64
        records = []
        for provider in ("provider-a", "provider-b"):
            records.append({"provider_id": provider, "source_model_id": "id",
                "source_url": "https://example.org/model", "state": "acquired",
                "licence": LICENCE, "binary": {"sha256": digest, "bytes": 9, "path": "x.glb"},
                "acquisition_history": [{"sha256": digest, "bytes": 9, "path": "x.glb", "acquired_at": STAMP}]})
        report = validate_inventory(base_inventory(records))
        self.assertEqual(len(report["duplicate_binary_groups"]), 1)

    def test_changed_binary_hash_is_preserved_as_acquisition_revision(self):
        item = observation(licence=LICENCE, binary={"sha256": "a" * 64, "bytes": 10,
             "path": "model.glb"}, acquired_at=STAMP)
        result = reconcile_observation(base_inventory(), item)
        item["binary"] = {"sha256": "b" * 64, "bytes": 11, "path": "model-v2.glb"}
        result = reconcile_observation(result, item)
        record = result["records"][0]
        self.assertEqual(len(record["acquisition_history"]), 2)
        self.assertEqual(record["acquisition_history"][0]["sha256"], "a" * 64)
        self.assertEqual(record["acquisition_history"][1]["sha256"], "b" * 64)

    def test_licence_conflict_moves_record_to_held(self):
        result = reconcile_observation(base_inventory(), observation(licence=LICENCE))
        changed = {"name": "CC BY-SA 4.0", "evidence_url": "https://example.org/other",
                   "review_status": "unverified"}
        result = reconcile_observation(result, observation(licence=changed))
        self.assertEqual(result["records"][0]["state"], "held")

    def test_conflicting_licence_claim_does_not_overwrite_canonical_claim(self):
        result = reconcile_observation(base_inventory(), observation(licence=LICENCE))
        conflicting = {"name": "CC BY-SA 4.0", "evidence_url": "https://example.org/other",
                       "review_status": "unverified"}
        result = reconcile_observation(result, observation(licence=conflicting))
        record = result["records"][0]
        self.assertEqual(record["state"], "held")
        self.assertEqual(record["licence"], LICENCE)
        self.assertEqual(len(record["licence_claims"]), 2)

    def test_conflicting_licence_claim_history_requires_held_state(self):
        record = {"provider_id": "p", "source_model_id": "m",
            "source_url": "https://example.org/m", "state": "discovered",
            "licence": {"review_status": "unverified"},
            "licence_claims": [
                {"name": "CC0 1.0", "evidence_url": "https://example.org/a"},
                {"name": "CC BY-SA 4.0", "evidence_url": "https://example.org/b"},
            ]}
        with self.assertRaisesRegex(InventoryError, "conflicting licence claims require held review"):
            validate_inventory(base_inventory([record]))

    def test_missing_or_malformed_hash_is_rejected(self):
        for digest in (None, "not-a-hash", "A" * 64):
            with self.subTest(digest=digest):
                with self.assertRaises(InventoryError):
                    reconcile_observation(base_inventory(), observation(
                        licence=LICENCE, binary={"sha256": digest, "bytes": 3, "path": "a.glb"},
                        acquired_at=STAMP))

    def test_tampered_payload_is_detected_by_registry_hash_mismatch(self):
        record = {"provider_id": "p", "source_model_id": "m",
            "source_url": "https://example.org/m", "state": "acquired", "licence": LICENCE,
            "binary": {"sha256": "a" * 64, "bytes": 4, "path": "m.glb"}}
        with self.assertRaises(InventoryError):
            validate_inventory(base_inventory([record | {"binary": {"sha256": "bad", "bytes": 4, "path": "m.glb"}}]))

    def test_multiple_distinct_models_can_be_allocated_to_one_city(self):
        records = []
        for source in ("a", "b"):
            records.append({"provider_id": "p", "source_model_id": source,
                "source_url": "https://example.org/m", "state": "discovered",
                "licence": {"review_status": "unverified"}, "city": "SolsticeBay",
                "allocation_history": [{"city": "SolsticeBay", "assigned_at": STAMP}]})
        self.assertEqual(validate_inventory(base_inventory(records))["record_count"], 2)

    def test_discovered_record_cannot_skip_screening_or_acquisition(self):
        result = reconcile_observation(base_inventory(), observation())
        with self.assertRaisesRegex(InventoryError, "invalid transition"):
            transition_record(result, "provider-a", "model-1", "imported", {"evidence_ref": "x"})

    def test_cannot_promote_to_acquired_without_verified_licence(self):
        result = reconcile_observation(base_inventory(), observation())
        screened = transition_record(result, "provider-a", "model-1", "screened",
                                     {"screening_ref": "review-1"})
        with self.assertRaisesRegex(InventoryError, "verified licence"):
            transition_record(screened, "provider-a", "model-1", "acquired",
                {"sha256": "a" * 64, "bytes": 4, "path": "a.glb"})

    def test_imported_state_requires_import_evidence(self):
        record = {"provider_id": "p", "source_model_id": "m",
            "source_url": "https://example.org/m", "state": "imported",
            "licence": LICENCE, "binary": {"sha256": "a" * 64, "bytes": 4, "path": "m.glb"}}
        with self.assertRaisesRegex(InventoryError, "Unity import evidence"):
            validate_inventory(base_inventory([record]))

    def test_visual_acceptance_requires_review_evidence(self):
        record = {"provider_id": "p", "source_model_id": "m",
            "source_url": "https://example.org/m", "state": "visually_accepted",
            "licence": LICENCE, "binary": {"sha256": "a" * 64, "bytes": 4, "path": "m.glb"},
            "unity_import": {"project_version": "6.3", "evidence_ref": "import-log"}}
        with self.assertRaisesRegex(InventoryError, "visual review evidence"):
            validate_inventory(base_inventory([record]))

    def test_held_and_rejected_records_cannot_be_promoted(self):
        for state in ("held", "rejected"):
            record = {"provider_id": "p", "source_model_id": "m",
                "source_url": "https://example.org/m", "state": state,
                "licence": {"review_status": "unverified"}}
            inventory = base_inventory([record])
            with self.assertRaisesRegex(InventoryError, "require an explicit reviewed remediation"):
                transition_record(inventory, "p", "m", "screened", {"screening_ref": "x"})

    def test_observation_does_not_promote_a_discovered_record_without_evidence(self):
        result = reconcile_observation(base_inventory(), observation())
        self.assertEqual(result["records"][0]["state"], "discovered")

    def test_state_history_rejects_skipped_transition(self):
        record = {"provider_id": "p", "source_model_id": "m",
            "source_url": "https://example.org/m", "state": "acquired",
            "licence": LICENCE,
            "binary": {"sha256": "a" * 64, "bytes": 4, "path": "m.glb"},
            "acquisition_history": [{"sha256": "a" * 64, "bytes": 4,
                "path": "m.glb", "acquired_at": STAMP}],
            "state_history": [
                {"state": "discovered", "at": STAMP, "evidence": {}},
                {"state": "acquired", "at": STAMP, "evidence": {}},
            ]}
        with self.assertRaisesRegex(InventoryError, "invalid state transition"):
            validate_inventory(base_inventory([record]))

    def test_state_history_rejects_non_chronological_events(self):
        earlier = "2026-12-27T10:00:00Z"
        later = "2026-12-28T10:00:00Z"
        record = {"provider_id": "p", "source_model_id": "m",
            "source_url": "https://example.org/m", "state": "screened",
            "licence": {"review_status": "unverified"},
            "state_history": [
                {"state": "discovered", "at": later, "evidence": {}},
                {"state": "screened", "at": earlier, "evidence": {}},
            ]}
        with self.assertRaisesRegex(InventoryError, "chronological"):
            validate_inventory(base_inventory([record]))

    def test_acquired_record_requires_current_binary_in_history(self):
        record = {"provider_id": "p", "source_model_id": "m",
            "source_url": "https://example.org/m", "state": "acquired",
            "licence": LICENCE,
            "binary": {"sha256": "a" * 64, "bytes": 4, "path": "m.glb"},
            "acquisition_history": [{"sha256": "b" * 64, "bytes": 4,
                "path": "old.glb", "acquired_at": STAMP}]}
        with self.assertRaisesRegex(InventoryError, "current binary must be represented"):
            validate_inventory(base_inventory([record]))

    def test_observation_history_rejects_non_chronological_events(self):
        earlier = "2026-12-27T10:00:00Z"
        later = "2026-12-28T10:00:00Z"
        record = {"provider_id": "p", "source_model_id": "m",
            "source_url": "https://example.org/m", "state": "discovered",
            "licence": {"review_status": "unverified"},
            "observations": [
                {"observed_at": later},
                {"observed_at": earlier},
            ]}
        with self.assertRaisesRegex(InventoryError, "observation timestamps must be chronological"):
            validate_inventory(base_inventory([record]))

    def test_same_acquisition_hash_cannot_claim_conflicting_byte_counts(self):
        record = {"provider_id": "p", "source_model_id": "m",
            "source_url": "https://example.org/m", "state": "acquired",
            "licence": LICENCE,
            "binary": {"sha256": "a" * 64, "bytes": 4, "path": "m.glb"},
            "acquisition_history": [
                {"sha256": "a" * 64, "bytes": 4, "path": "m.glb", "acquired_at": STAMP},
                {"sha256": "a" * 64, "bytes": 5, "path": "copy.glb", "acquired_at": STAMP},
            ]}
        with self.assertRaisesRegex(InventoryError, "conflicting byte counts"):
            validate_inventory(base_inventory([record]))

    def test_acquisition_history_rejects_non_chronological_revisions(self):
        earlier = "2026-12-27T10:00:00Z"
        later = "2026-12-28T10:00:00Z"
        record = {"provider_id": "p", "source_model_id": "m",
            "source_url": "https://example.org/m", "state": "acquired",
            "licence": LICENCE,
            "binary": {"sha256": "b" * 64, "bytes": 5, "path": "new.glb"},
            "acquisition_history": [
                {"sha256": "a" * 64, "bytes": 4, "path": "old.glb", "acquired_at": later},
                {"sha256": "b" * 64, "bytes": 5, "path": "new.glb", "acquired_at": earlier},
            ]}
        with self.assertRaisesRegex(InventoryError, "acquisition history timestamps must be chronological"):
            validate_inventory(base_inventory([record]))

    def test_city_must_match_latest_allocation_event(self):
        record = {"provider_id": "p", "source_model_id": "m",
            "source_url": "https://example.org/m", "state": "discovered",
            "licence": {"review_status": "unverified"}, "city": "MonsoonHarbour",
            "allocation_history": [{"city": "SolsticeBay", "assigned_at": STAMP}]}
        with self.assertRaisesRegex(InventoryError, "latest allocation history city"):
            validate_inventory(base_inventory([record]))

    def test_complete_evidence_chain_can_reach_visual_acceptance(self):
        result = reconcile_observation(base_inventory(), observation(licence=LICENCE))
        result = transition_record(result, "provider-a", "model-1", "screened",
                                   {"screening_ref": "screen-1"})
        result = transition_record(result, "provider-a", "model-1", "acquired",
            {"sha256": "a" * 64, "bytes": 128, "path": "SolsticeBay/model.glb"})
        result = transition_record(result, "provider-a", "model-1", "imported",
            {"project_version": "6000.3", "evidence_ref": "unity-import-report"})
        result = transition_record(result, "provider-a", "model-1", "visually_accepted",
            {"reviewer": "reviewer-1", "evidence_ref": "city-visual-review",
             "reviewed_at": STAMP})
        record = result["records"][0]
        self.assertEqual(record["state"], "visually_accepted")
        self.assertEqual(len(record["state_history"]), 5)
        self.assertEqual(len(record["acquisition_history"]), 1)
        self.assertEqual(validate_inventory(result)["unique_binary_count"], 1)


if __name__ == "__main__":
    unittest.main()
