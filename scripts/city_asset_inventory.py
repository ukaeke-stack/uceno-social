#!/usr/bin/env python3
"""Deterministic, evidence-gated registry primitives for UCENO city assets.

This module performs no network or filesystem access. Callers must supply
provider observations and verified binary evidence explicitly.
"""
from __future__ import annotations

import copy
import re
from datetime import datetime, timezone

SCHEMA_VERSION = 1
STATES = {"discovered", "screened", "acquired", "imported", "visually_accepted", "rejected", "held"}
TERMINAL_REVIEW_STATES = {"rejected", "held"}
SHA256_RE = re.compile(r"^[0-9a-f]{64}$")
REQUIRED_IDENTITY = ("provider_id", "source_model_id")


class InventoryError(ValueError):
    """Raised when inventory data violates identity or evidence rules."""


def _nonempty(value, field):
    if not isinstance(value, str) or not value.strip():
        raise InventoryError(f"{field} must be a non-empty string")
    return value.strip()


def _utc(value, field):
    _nonempty(value, field)
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError as exc:
        raise InventoryError(f"{field} must be an ISO-8601 timestamp") from exc
    if parsed.tzinfo is None:
        raise InventoryError(f"{field} must include a timezone")
    return parsed.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def _digest(value, field):
    if not isinstance(value, str) or SHA256_RE.fullmatch(value) is None:
        raise InventoryError(f"{field} must be a lowercase SHA-256 digest")
    return value


def _positive_int(value, field):
    if isinstance(value, bool) or not isinstance(value, int) or value <= 0:
        raise InventoryError(f"{field} must be a positive integer")
    return value


def _history_timestamp(value, field):
    normalized = _utc(value, field)
    return datetime.fromisoformat(normalized.replace("Z", "+00:00"))


def _validate_state_history(history, current_state):
    if not isinstance(history, list) or not history:
        raise InventoryError("state_history must be a non-empty array")
    order = ["discovered", "screened", "acquired", "imported", "visually_accepted"]
    previous_state = None
    previous_time = None
    for event in history:
        if not isinstance(event, dict) or event.get("state") not in STATES:
            raise InventoryError("state_history contains an invalid event")
        event_time = _history_timestamp(event.get("at"), "state_history.at")
        if not isinstance(event.get("evidence"), dict):
            raise InventoryError("state_history evidence must be an object")
        if previous_time is not None and event_time < previous_time:
            raise InventoryError("state_history timestamps must be chronological")
        state = event["state"]
        if previous_state is None:
            if state != "discovered":
                raise InventoryError("state_history must begin at discovered")
        elif previous_state in TERMINAL_REVIEW_STATES:
            raise InventoryError("state_history cannot continue after held or rejected")
        elif state in TERMINAL_REVIEW_STATES:
            pass
        elif previous_state not in order or state not in order or order.index(state) != order.index(previous_state) + 1:
            raise InventoryError("state_history contains an invalid state transition")
        previous_state = state
        previous_time = event_time
    if previous_state != current_state:
        raise InventoryError("latest state_history event must match current state")


def validate_record(record):
    """Validate one registry record without mutating it."""
    if not isinstance(record, dict):
        raise InventoryError("record must be an object")
    for field in REQUIRED_IDENTITY:
        _nonempty(record.get(field), field)
    _nonempty(record.get("source_url"), "source_url")
    state = record.get("state")
    if state not in STATES:
        raise InventoryError(f"invalid state: {state!r}")
    if not isinstance(record.get("licence"), dict):
        raise InventoryError("licence must be an object")
    licence = record["licence"]
    if state in {"acquired", "imported", "visually_accepted"}:
        _nonempty(licence.get("name"), "licence.name")
        _nonempty(licence.get("evidence_url"), "licence.evidence_url")
        if licence.get("review_status") != "verified":
            raise InventoryError("acquired-or-later records require verified licence evidence")
    if state in {"acquired", "imported", "visually_accepted"}:
        binary = record.get("binary")
        if not isinstance(binary, dict):
            raise InventoryError(f"{state} records require binary evidence")
        _digest(binary.get("sha256"), "binary.sha256")
        _positive_int(binary.get("bytes"), "binary.bytes")
        _nonempty(binary.get("path"), "binary.path")
    if state in {"imported", "visually_accepted"}:
        evidence = record.get("unity_import")
        if not isinstance(evidence, dict):
            raise InventoryError(f"{state} records require Unity import evidence")
        _nonempty(evidence.get("project_version"), "unity_import.project_version")
        _nonempty(evidence.get("evidence_ref"), "unity_import.evidence_ref")
    if state == "visually_accepted":
        review = record.get("visual_review")
        if not isinstance(review, dict):
            raise InventoryError("visually_accepted records require visual review evidence")
        _nonempty(review.get("reviewer"), "visual_review.reviewer")
        _nonempty(review.get("evidence_ref"), "visual_review.evidence_ref")
        _nonempty(review.get("reviewed_at"), "visual_review.reviewed_at")
    city = record.get("city")
    if city is not None:
        _nonempty(city, "city")

    if "state_history" in record:
        _validate_state_history(record["state_history"], state)

    observations = record.get("observations", [])
    if not isinstance(observations, list):
        raise InventoryError("observations must be an array")
    prior_observation_time = None
    for item in observations:
        if not isinstance(item, dict):
            raise InventoryError("each observation must be an object")
        observed_time = _history_timestamp(item.get("observed_at"), "observations.observed_at")
        if prior_observation_time is not None and observed_time < prior_observation_time:
            raise InventoryError("observation timestamps must be chronological")
        prior_observation_time = observed_time
        if item.get("source_revision") is not None:
            _nonempty(item["source_revision"], "observations.source_revision")
        if item.get("city") is not None:
            _nonempty(item["city"], "observations.city")

    claims = record.get("licence_claims", [])
    if not isinstance(claims, list):
        raise InventoryError("licence_claims must be an array")
    claim_names = set()
    for claim in claims:
        if not isinstance(claim, dict):
            raise InventoryError("each licence claim must be an object")
        for field in ("name", "evidence_url"):
            if field in claim:
                _nonempty(claim[field], "licence_claims." + field)
        if "name" in claim:
            claim_names.add(claim["name"].strip().casefold())
        if "review_status" in claim and claim["review_status"] not in {"verified", "unverified", "rejected"}:
            raise InventoryError("licence_claims.review_status is invalid")
    current_licence_name = licence.get("name")
    if current_licence_name:
        claim_names.add(current_licence_name.strip().casefold())
    if len(claim_names) > 1 and state != "held":
        raise InventoryError("conflicting licence claims require held review")
    if len(claim_names) > 1 and not record.get("hold_reason"):
        raise InventoryError("conflicting licence claims require a hold_reason")

    acquisitions = record.get("acquisition_history", [])
    if not isinstance(acquisitions, list):
        raise InventoryError("acquisition_history must be an array")
    seen_revisions = set()
    hash_sizes = {}
    prior_acquisition_time = None
    for item in acquisitions:
        if not isinstance(item, dict):
            raise InventoryError("each acquisition history entry must be an object")
        digest = _digest(item.get("sha256"), "acquisition_history.sha256")
        _positive_int(item.get("bytes"), "acquisition_history.bytes")
        _nonempty(item.get("path"), "acquisition_history.path")
        acquired_time = _history_timestamp(item.get("acquired_at"), "acquisition_history.acquired_at")
        if prior_acquisition_time is not None and acquired_time < prior_acquisition_time:
            raise InventoryError("acquisition history timestamps must be chronological")
        prior_acquisition_time = acquired_time
        previous_size = hash_sizes.setdefault(digest, item["bytes"])
        if previous_size != item["bytes"]:
            raise InventoryError("one SHA-256 digest cannot have conflicting byte counts")
        revision = (digest, item["bytes"], item["path"])
        if revision in seen_revisions:
            raise InventoryError("duplicate acquisition history revision")
        seen_revisions.add(revision)
    if state in {"acquired", "imported", "visually_accepted"}:
        current = record["binary"]
        if not any(item["sha256"] == current["sha256"] and item["bytes"] == current["bytes"]
                   for item in acquisitions):
            raise InventoryError("current binary must be represented in acquisition_history")

    allocations = record.get("allocation_history", [])
    if not isinstance(allocations, list):
        raise InventoryError("allocation_history must be an array")
    prior_city = None
    prior_time = None
    for item in allocations:
        if not isinstance(item, dict):
            raise InventoryError("each allocation history entry must be an object")
        assigned_city = _nonempty(item.get("city"), "allocation_history.city")
        assigned_at = _history_timestamp(item.get("assigned_at"), "allocation_history.assigned_at")
        if assigned_city == prior_city:
            raise InventoryError("consecutive duplicate city allocations are not allowed")
        if prior_time is not None and assigned_at < prior_time:
            raise InventoryError("allocation history timestamps must be chronological")
        prior_city, prior_time = assigned_city, assigned_at
    if allocations and allocations[-1]["city"] != city:
        raise InventoryError("latest allocation history city must match current city")
    if city is not None and not allocations:
        raise InventoryError("city assignment requires allocation history")

    if "lods" in record:
        if not isinstance(record["lods"], list):
            raise InventoryError("lods must be an array")
        levels = set()
        for lod in record["lods"]:
            if not isinstance(lod, dict):
                raise InventoryError("each LOD must be an object")
            level = lod.get("level")
            if isinstance(level, bool) or not isinstance(level, int) or level < 0:
                raise InventoryError("LOD level must be a non-negative integer")
            if level in levels:
                raise InventoryError("duplicate LOD level")
            levels.add(level)
            _digest(lod.get("sha256"), "lod.sha256")
            _positive_int(lod.get("bytes"), "lod.bytes")
            _nonempty(lod.get("path"), "lod.path")
    return True


def validate_inventory(inventory):
    """Validate schema, primary identities and binary hashes."""
    if not isinstance(inventory, dict) or inventory.get("schema_version") != SCHEMA_VERSION:
        raise InventoryError(f"inventory schema_version must be {SCHEMA_VERSION}")
    _utc(inventory.get("updated_at"), "updated_at")
    records = inventory.get("records")
    if not isinstance(records, list):
        raise InventoryError("records must be an array")
    identities, hashes = set(), {}
    for record in records:
        validate_record(record)
        identity = tuple(record[field] for field in REQUIRED_IDENTITY)
        if identity in identities:
            raise InventoryError(f"duplicate provider/source identity: {identity}")
        identities.add(identity)
        binary = record.get("binary")
        if binary:
            digest = binary["sha256"]
            hashes.setdefault(digest, []).append(identity)
    duplicate_groups = [items for items in hashes.values() if len(items) > 1]
    return {"record_count": len(records), "identity_count": len(identities),
            "unique_binary_count": len(hashes),
            "duplicate_binary_groups": duplicate_groups}


def reconcile_observation(inventory, observation):
    """Upsert a discovery/acquisition observation by provider-native identity.

    Existing state is never promoted by observation. New binary hashes are
    appended to acquisition history; conflicting licence claims force held.
    """
    validate_inventory(inventory)
    if not isinstance(observation, dict):
        raise InventoryError("observation must be an object")
    provider = _nonempty(observation.get("provider_id"), "provider_id")
    source_id = _nonempty(observation.get("source_model_id"), "source_model_id")
    source_url = _nonempty(observation.get("source_url"), "source_url")
    observed_at = _utc(observation.get("observed_at"), "observed_at")
    records = copy.deepcopy(inventory["records"])
    found = next((r for r in records if (r["provider_id"], r["source_model_id"]) == (provider, source_id)), None)
    if found is None:
        found = {
            "provider_id": provider, "source_model_id": source_id,
            "source_url": source_url, "state": "discovered",
            "licence": {"review_status": "unverified"},
            "licence_claims": [], "observations": [], "acquisition_history": [],
            "allocation_history": [], "state_history": [{"state": "discovered", "at": observed_at, "evidence": {"source_url": source_url}}],
        }
        records.append(found)
    found["source_url"] = source_url
    found.setdefault("observations", []).append({
        "observed_at": observed_at,
        "source_revision": observation.get("source_revision"),
        "city": observation.get("city"),
    })
    incoming_licence = observation.get("licence")
    if incoming_licence is not None:
        if not isinstance(incoming_licence, dict):
            raise InventoryError("observation.licence must be an object")
        prior = found.get("licence") or {}
        claims = found.setdefault("licence_claims", [])
        if incoming_licence not in claims:
            claims.append(copy.deepcopy(incoming_licence))
        known_names = {
            item.get("name", "").strip().casefold()
            for item in claims if isinstance(item.get("name"), str) and item.get("name", "").strip()
        }
        if prior.get("name"):
            known_names.add(prior["name"].strip().casefold())
        if len(known_names) > 1:
            if found["state"] != "held":
                found.setdefault("state_history", []).append({
                    "state": "held", "at": observed_at,
                    "evidence": {"reason": "conflicting licence claims"},
                })
            found["state"] = "held"
            found["hold_reason"] = "conflicting licence claims require review"
            # Preserve the previously recorded canonical licence claim. The
            # conflicting observation remains separately auditable in claims.
            found["licence"] = prior
        else:
            found["licence"] = {**prior, **copy.deepcopy(incoming_licence)}
    binary = observation.get("binary")
    if binary is not None:
        if not isinstance(binary, dict):
            raise InventoryError("observation.binary must be an object")
        _digest(binary.get("sha256"), "binary.sha256")
        _positive_int(binary.get("bytes"), "binary.bytes")
        _nonempty(binary.get("path"), "binary.path")
        history = found.setdefault("acquisition_history", [])
        item = copy.deepcopy(binary)
        item["acquired_at"] = _utc(observation.get("acquired_at"), "acquired_at")
        if not any(x.get("sha256") == item["sha256"] for x in history):
            history.append(item)
    if observation.get("city") is not None:
        city = _nonempty(observation["city"], "city")
        allocations = found.setdefault("allocation_history", [])
        if not allocations or allocations[-1].get("city") != city:
            allocations.append({"city": city, "assigned_at": observed_at})
        found["city"] = city
    result = {"schema_version": SCHEMA_VERSION,
              "updated_at": observed_at, "records": records}
    validate_inventory(result)
    return result


def transition_record(inventory, provider_id, source_model_id, new_state, evidence=None):
    """Apply only evidence-backed forward transitions; held/rejected are immutable here."""
    validate_inventory(inventory)
    if new_state not in STATES:
        raise InventoryError(f"invalid state: {new_state!r}")
    records = copy.deepcopy(inventory["records"])
    record = next((r for r in records if (r["provider_id"], r["source_model_id"]) == (provider_id, source_model_id)), None)
    if record is None:
        raise InventoryError("record identity not found")
    old = record["state"]
    if old in TERMINAL_REVIEW_STATES:
        raise InventoryError(f"{old} records require an explicit reviewed remediation")
    order = ["discovered", "screened", "acquired", "imported", "visually_accepted"]
    if new_state not in order or order.index(new_state) != order.index(old) + 1:
        raise InventoryError(f"invalid transition: {old} -> {new_state}")
    if not isinstance(evidence, dict):
        raise InventoryError("transition evidence is required")
    if new_state == "screened":
        _nonempty(evidence.get("screening_ref"), "screening_ref")
    elif new_state == "acquired":
        _digest(evidence.get("sha256"), "sha256")
        _positive_int(evidence.get("bytes"), "bytes")
        _nonempty(evidence.get("path"), "path")
        if record["licence"].get("review_status") != "verified":
            raise InventoryError("cannot acquire without verified licence evidence")
        record["binary"] = {k: evidence[k] for k in ("sha256", "bytes", "path")}
        history = record.setdefault("acquisition_history", [])
        if not any(item.get("sha256") == evidence["sha256"] for item in history):
            history.append({**record["binary"], "acquired_at": inventory["updated_at"]})
    elif new_state == "imported":
        _nonempty(evidence.get("project_version"), "project_version")
        _nonempty(evidence.get("evidence_ref"), "evidence_ref")
        record["unity_import"] = copy.deepcopy(evidence)
    elif new_state == "visually_accepted":
        _nonempty(evidence.get("reviewer"), "reviewer")
        _nonempty(evidence.get("evidence_ref"), "evidence_ref")
        _nonempty(evidence.get("reviewed_at"), "reviewed_at")
        record["visual_review"] = copy.deepcopy(evidence)
    record.setdefault("state_history", []).append({
        "state": new_state, "at": inventory["updated_at"],
        "evidence": copy.deepcopy(evidence),
    })
    record["state"] = new_state
    result = {**copy.deepcopy(inventory), "records": records}
    validate_inventory(result)
    return result
