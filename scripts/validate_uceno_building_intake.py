#!/usr/bin/env python3
"""Provider-neutral intake gate for complete UCENO whole-building asset candidates.

This validates metadata and, when claimed, local file integrity. It never downloads,
approves, visually reviews, or imports an asset.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

BUILDING_TERMS = (
    "building", "house", "villa", "cottage", "apartment", "tower", "office", "hotel",
    "campus", "terminal", "factory", "warehouse", "school", "hospital",
    "library", "museum", "market", "mosque", "church", "arena", "station",
    "resort", "lodge", "theatre", "theater", "civic centre", "civic center",
)
REJECT_TERMS = (
    "modular", "facade", "façade", "panel", "module", "kit", "component",
    "section", "wall", "door", "window", "roof", "stair", "fence", "canopy",
    "shopfront", "shop front", "fire escape", "staging tower", "chair", "desk",
    "table", "bench", "furniture", "shelf", "cabinet", "lamp", "bollard",
    "paving", "tile", "curb", "road barrier",
)
DOWNLOADED_STATES = {"downloaded_verified", "technical_review_passed"}


def _has_term(text: str, terms: tuple[str, ...]) -> bool:
    normalized = re.sub(r"[_-]+", " ", text.lower())
    return any(re.search(r"(?<!\w)" + re.escape(term) + r"(?!\w)", normalized) for term in terms)


def _https(value: Any) -> bool:
    try:
        parsed = urlparse(value)
        return parsed.scheme == "https" and bool(parsed.netloc)
    except (TypeError, ValueError):
        return False


def validate_candidate(item: dict[str, Any], root: Path) -> list[str]:
    errors: list[str] = []

    def require(condition: bool, field: str, message: str) -> None:
        if not condition:
            errors.append(f"{field}: {message}")

    require(bool(str(item.get("id", "")).strip()), "id", "stable candidate id is required")
    require(str(item.get("provider", "")).strip().lower() in {"tevy", "3dassets.dev", "poly haven", "rail island", "other"},
            "provider", "provider must be identified")
    require(_https(item.get("source_url")), "source_url", "a direct HTTPS source page is required")
    require(str(item.get("license", "")).strip().upper() == "CC0-1.0",
            "license", "only explicit CC0-1.0 candidates enter this whole-building intake")
    require(_https(item.get("license_url")), "license_url", "an HTTPS licence evidence URL is required")

    title = str(item.get("title", "")).strip()
    category = str(item.get("category", "")).strip().lower()
    require(bool(title), "title", "source title is required")
    category_parts = category.split("/")
    category_is_whole_building = (
        len(category_parts) >= 2
        and category_parts[0:2] == ["architecture", "buildings"]
        and not any(part in {"component", "components", "part", "parts", "modular", "kit", "kits"}
                    for part in category_parts[2:])
    )
    require(category_is_whole_building,
            "category", "whole-building category must identify a complete building, not parts or components")
    require(_has_term(title, BUILDING_TERMS),
            "title", "title does not identify a complete building type")
    require(not _has_term(title, REJECT_TERMS),
            "title", "modular parts, kits, and building components are not whole-building candidates")

    state = item.get("state", "candidate")
    require(state in {"candidate", *DOWNLOADED_STATES},
            "state", "unsupported intake state")
    if state in DOWNLOADED_STATES:
        file_record = item.get("file", {})
        raw_path = file_record.get("path") if isinstance(file_record, dict) else None
        require(isinstance(raw_path, str) and bool(raw_path.strip()),
                "file.path", "downloaded state requires a local source file")
        if isinstance(raw_path, str) and raw_path.strip():
            relative = Path(raw_path)
            require(not relative.is_absolute() and ".." not in relative.parts and "\\" not in raw_path,
                    "file.path", "must be a relative POSIX path without traversal")
            if not relative.is_absolute() and ".." not in relative.parts and "\\" not in raw_path:
                resolved_root = root.resolve()
                try:
                    target = (resolved_root / relative).resolve()
                    target.relative_to(resolved_root)
                    require(target.is_file(), "file.path", "source file does not exist")
                    if target.is_file():
                        actual_size = target.stat().st_size
                        digest = hashlib.sha256(target.read_bytes()).hexdigest()
                        require(file_record.get("bytes") == actual_size,
                                "file.bytes", f"declared size does not match actual size ({actual_size})")
                        require(file_record.get("sha256") == digest,
                                "file.sha256", "checksum does not match source file")
                except (OSError, RuntimeError, ValueError):
                    errors.append("file.path: resolved file must remain inside the source root")
        technical = item.get("technical", {})
        dimensions = technical.get("dimensions_m") if isinstance(technical, dict) else None
        require(isinstance(dimensions, list) and len(dimensions) == 3
                and all(isinstance(v, (int, float)) and not isinstance(v, bool) and v > 0 for v in dimensions),
                "technical.dimensions_m", "three positive measured dimensions are required")
        require(isinstance(technical, dict) and isinstance(technical.get("polygon_count"), int)
                and technical["polygon_count"] > 0,
                "technical.polygon_count", "positive measured polygon count is required")

    return errors


def validate_file(path: Path, source_root: Path) -> list[str]:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        return [f"{path}: cannot read valid JSON: {exc}"]
    items = data if isinstance(data, list) else data.get("candidates") if isinstance(data, dict) else None
    if not isinstance(items, list):
        return [f"{path}: expected a JSON array or an object with a candidates array"]
    failures: list[str] = []
    seen: set[str] = set()
    for index, item in enumerate(items):
        prefix = f"{path}:candidates[{index}]"
        if not isinstance(item, dict):
            failures.append(f"{prefix}: candidate must be an object")
            continue
        candidate_id = str(item.get("id", "")).strip()
        if candidate_id and candidate_id in seen:
            failures.append(f"{prefix}.id: duplicate candidate id {candidate_id}")
        seen.add(candidate_id)
        failures.extend(f"{prefix}.{error}" for error in validate_candidate(item, source_root))
    return failures


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-root", type=Path, default=Path.cwd())
    parser.add_argument("files", nargs="+", type=Path)
    args = parser.parse_args()
    failures = [failure for path in args.files for failure in validate_file(path, args.source_root)]
    if failures:
        print("\n".join(failures), file=sys.stderr)
        return 1
    print(f"Validated whole-building intake metadata in {len(args.files)} file(s).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
