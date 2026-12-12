#!/usr/bin/env python3
"""Build a deduplicated, candidate-only index from provider intake inventories.

This tool never downloads assets or promotes a candidate to an approved state.
"""
from __future__ import annotations

import argparse
import json
from collections import defaultdict
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit, urlunsplit

DEFAULT_INVENTORIES = (
    "assets/virtual-world/intake/tevy-whole-building-candidates.json",
    "assets/virtual-world/intake/rail-island-whole-building-candidates.json",
)


def canonical_source_url(value: Any) -> str:
    if not isinstance(value, str):
        raise ValueError("source_url must be an HTTPS URL")
    parsed = urlsplit(value.strip())
    if parsed.scheme.lower() != "https" or not parsed.netloc:
        raise ValueError("source_url must be an HTTPS URL")
    path = parsed.path.rstrip("/") or "/"
    return urlunsplit(("https", parsed.netloc.lower(), path, parsed.query, ""))


def build_index(source_root: Path, inventory_paths: tuple[str, ...] = DEFAULT_INVENTORIES) -> dict[str, Any]:
    records: list[dict[str, Any]] = []
    seen_ids: set[str] = set()
    for relative_path in inventory_paths:
        path = source_root / relative_path
        data = json.loads(path.read_text(encoding="utf-8"))
        provider = data.get("provider")
        candidates = data.get("candidates")
        if not isinstance(provider, str) or not provider.strip() or not isinstance(candidates, list):
            raise ValueError(f"{relative_path}: expected provider and candidates array")
        for original in candidates:
            if not isinstance(original, dict):
                raise ValueError(f"{relative_path}: candidate must be an object")
            item = dict(original)
            candidate_id = item.get("id")
            if not isinstance(candidate_id, str) or not candidate_id.strip():
                raise ValueError(f"{relative_path}: candidate id is required")
            if candidate_id in seen_ids:
                raise ValueError(f"duplicate candidate id: {candidate_id}")
            seen_ids.add(candidate_id)
            if item.get("state") != "candidate":
                raise ValueError(f"{candidate_id}: consolidated index accepts candidate state only")
            if item.get("review_status", "not_reviewed") != "not_reviewed":
                raise ValueError(f"{candidate_id}: reviewed records need a separate gated inventory")
            if item.get("provider", provider).strip().lower() != provider.strip().lower():
                raise ValueError(f"{candidate_id}: provider does not match source inventory")
            item["provider"] = provider
            item["inventory_source"] = relative_path
            item["canonical_source_url"] = canonical_source_url(item.get("source_url"))
            if provider.strip().lower() == "tevy":
                metadata_url = canonical_source_url(item.get("metadata_url"))
                metadata_parts = urlsplit(metadata_url)
                source_parts = urlsplit(item["canonical_source_url"])
                if metadata_parts.hostname != "tevy.dev" or metadata_parts.path != source_parts.path + ".json":
                    raise ValueError(f"{candidate_id}: Tevy metadata_url must be the canonical model JSON endpoint")
                item["canonical_metadata_url"] = metadata_url
            if item.get("download_url") is not None:
                item["canonical_download_url"] = canonical_source_url(item["download_url"])
                source_host = urlsplit(item["source_url"]).hostname
                download_host = urlsplit(item["download_url"]).hostname
                if source_host != download_host:
                    raise ValueError(f"{candidate_id}: download URL host must match the source page host")
            item["counted_as_prefab"] = False
            records.append(item)

    groups: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for item in records:
        groups[item["canonical_source_url"]].append(item)

    unique: list[dict[str, Any]] = []
    duplicate_groups: list[dict[str, Any]] = []
    for source_url in sorted(groups):
        group = sorted(groups[source_url], key=lambda value: value["id"])
        unique.append(group[0])
        if len(group) > 1:
            duplicate_groups.append({
                "canonical_source_url": source_url,
                "retained_candidate_id": group[0]["id"],
                "duplicate_candidate_ids": [item["id"] for item in group[1:]],
            })

    unique.sort(key=lambda value: (value["provider"].lower(), value["id"]))
    by_provider: dict[str, int] = {}
    for item in unique:
        by_provider[item["provider"]] = by_provider.get(item["provider"], 0) + 1
    return {
        "index_version": 1,
        "status": "candidate_only",
        "source_inventories": list(inventory_paths),
        "source_record_count": len(records),
        "unique_candidate_count": len(unique),
        "duplicate_source_group_count": len(duplicate_groups),
        "candidate_counts_by_provider": dict(sorted(by_provider.items())),
        "prefab_count": 0,
        "candidates": unique,
        "duplicate_groups": duplicate_groups,
        "limitations": [
            "Candidate registration is not proof of asset download, licence verification, visual quality, Unity import or prefab approval.",
            "Pinned download URLs identify source files but do not prove that files have been retrieved or validated.",
            "No candidate is counted toward the 108-prefab requirement.",
        ],
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-root", type=Path, default=Path.cwd())
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    index = build_index(args.source_root)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(index, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"wrote {index['unique_candidate_count']} candidate-only records; prefab_count=0")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
