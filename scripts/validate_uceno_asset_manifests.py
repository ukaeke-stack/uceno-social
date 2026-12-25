#!/usr/bin/env python3
"""Validate UCENO asset provenance manifests against the versioned JSON Schema."""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
from pathlib import Path
from typing import Any

from jsonschema import Draft202012Validator, FormatChecker


def _reject_duplicate_json_keys(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    result: dict[str, Any] = {}
    for key, value in pairs:
        if key in result:
            raise ValueError(f"duplicate JSON object key: {key}")
        result[key] = value
    return result


def load_json_without_duplicate_keys(path: Path) -> Any:
    return json.loads(
        path.read_text(encoding="utf-8"),
        object_pairs_hook=_reject_duplicate_json_keys,
    )


DOWNLOADED_STATUSES = {
    "downloaded_verified", "technical_review_passed", "art_review_approved",
    "unity_imported", "prefab_approved", "scene_integrated",
    "performance_passed", "release_candidate", "published",
}


def validate_pipeline_evidence(instance: dict[str, Any]) -> list[str]:
    """Enforce evidence required by advanced states; schema shape alone is insufficient."""
    pipeline = instance.get("pipeline", {})
    status = pipeline.get("status")
    source = instance.get("source", {})
    technical = instance.get("technical", {})
    review = instance.get("review", {})
    unity = instance.get("unity", {})
    failures: list[str] = []

    def require(condition: bool, field: str, message: str) -> None:
        if not condition:
            failures.append(f"{field}: {message}")

    if status in {
        "source_verified", *DOWNLOADED_STATUSES,
    }:
        require(source.get("commercial_use_verified") is True, "source.commercial_use_verified",
                "must be true before an asset advances beyond discovered")

    if status in DOWNLOADED_STATUSES:
        require(bool(instance.get("file", {}).get("source_path")), "file.source_path",
                "must identify the verified local source file")

    if status in {
        "technical_review_passed", "art_review_approved", "unity_imported",
        "prefab_approved", "scene_integrated", "performance_passed",
        "release_candidate", "published",
    }:
        require(review.get("technical_status") == "passed", "review.technical_status",
                "technical review must be explicitly passed before this state")
        dimensions = technical.get("real_world_dimensions_m")
        require(isinstance(dimensions, list) and len(dimensions) == 3,
                "technical.real_world_dimensions_m", "three measured dimensions are required")
        require(isinstance(technical.get("polygon_count"), int) and technical["polygon_count"] > 0,
                "technical.polygon_count", "a measured positive polygon count is required")
        require(technical.get("has_uvs") is True, "technical.has_uvs", "must be verified true")
        require(technical.get("has_textures") is True, "technical.has_textures", "must be verified true")
        require(technical.get("dependencies_verified") is True,
                "technical.dependencies_verified", "must be verified true")

    if status in {
        "art_review_approved", "unity_imported", "prefab_approved",
        "scene_integrated", "performance_passed", "release_candidate", "published",
    }:
        require(review.get("art_status") == "approved", "review.art_status",
                "human art approval is required")
        require(review.get("city_fit") == "approved", "review.city_fit",
                "city-fit approval is required")
        require(bool(review.get("reviewer")), "review.reviewer", "reviewer identity is required")
        require(bool(review.get("reviewed_at")), "review.reviewed_at", "review timestamp is required")
        require(bool(review.get("review_notes")), "review.review_notes", "review evidence is required")

    if status in {
        "unity_imported", "prefab_approved", "scene_integrated",
        "performance_passed", "release_candidate", "published",
    }:
        require(unity.get("import_status") == "passed", "unity.import_status",
                "successful Unity import evidence is required")
        require(bool(unity.get("unity_version")), "unity.unity_version", "Unity version is required")
        require(bool(unity.get("imported_asset_path")), "unity.imported_asset_path",
                "imported asset path is required")

    if status in {"prefab_approved", "scene_integrated", "performance_passed", "release_candidate", "published"}:
        require(bool(unity.get("prefab_path")), "unity.prefab_path", "approved prefab path is required")
        require(bool(unity.get("prefab_guid")), "unity.prefab_guid", "stable prefab GUID is required")

    if status in {"scene_integrated", "performance_passed", "release_candidate", "published"}:
        require(bool(unity.get("scene_paths")), "unity.scene_paths",
                "at least one integrated scene path is required")

    if status in {"release_candidate", "published"}:
        require(bool(unity.get("addressables_group")), "unity.addressables_group",
                "Addressables group is required")
        require(bool(unity.get("addressable_key")), "unity.addressable_key",
                "Addressables key is required")

    if status in {"performance_passed", "release_candidate", "published"}:
        performance = instance.get("performance", {})
        require(performance.get("status") == "passed", "performance.status",
                "measured performance evidence must be explicitly passed")
        require(performance.get("platform") == "android", "performance.platform",
                "Android device performance evidence is required")
        require(performance.get("device_tier") in {"low", "mid", "high"},
                "performance.device_tier", "a representative Android device tier is required")
        for field in (
            "device_model", "measured_at", "reviewer", "fps_min",
            "frame_time_ms_p95", "memory_mb", "gpu_memory_mb", "draw_calls",
            "triangle_count", "texture_memory_mb", "load_time_ms",
            "addressables_download_bytes", "test_report_url",
        ):
            require(performance.get(field) is not None and performance.get(field) != "",
                    f"performance.{field}", "measured performance evidence is required")

    if status == "published":
        require(bool(pipeline.get("content_version")), "pipeline.content_version",
                "published content version is required")
        require(bool(pipeline.get("published_at")), "pipeline.published_at",
                "publication timestamp is required")
        require(bool(pipeline.get("ci_run_url")), "pipeline.ci_run_url",
                "successful release evidence URL is required")

    return failures


def validate_downloaded_file_evidence(
    instance: dict[str, Any], source_root: Path
) -> list[str]:
    """Verify the real source file for every manifest that claims a verified download."""
    if instance.get("pipeline", {}).get("status") not in DOWNLOADED_STATUSES:
        return []

    file_record = instance.get("file", {})
    raw_path = file_record.get("source_path")
    if not isinstance(raw_path, str) or not raw_path.strip():
        # The pipeline evidence validator reports the missing source_path.
        return []

    if "\\" in raw_path:
        return ["file.source_path: must use a relative POSIX path"]
    relative_path = Path(raw_path)
    if relative_path.is_absolute() or ".." in relative_path.parts:
        return ["file.source_path: absolute paths and parent-directory traversal are not allowed"]

    root = Path(source_root).resolve()
    try:
        source_file = (root / relative_path).resolve()
        source_file.relative_to(root)
    except (OSError, RuntimeError, ValueError):
        return ["file.source_path: resolved source file must remain inside the configured source root"]

    if not source_file.is_file():
        return [f"file.source_path: verified source file does not exist: {raw_path}"]

    try:
        actual_bytes = source_file.stat().st_size
        if actual_bytes != file_record.get("bytes"):
            return [
                f"file.bytes: manifest declares {file_record.get('bytes')} bytes, "
                f"but the source file contains {actual_bytes}"
            ]

        digest = hashlib.sha256()
        with source_file.open("rb") as stream:
            for chunk in iter(lambda: stream.read(1024 * 1024), b""):
                digest.update(chunk)
        actual_sha256 = digest.hexdigest()
    except OSError as exc:
        return [f"file.source_path: cannot read verified source file: {exc}"]

    expected_sha256 = file_record.get("sha256")
    if not isinstance(expected_sha256, str) or actual_sha256 != expected_sha256.lower():
        return [
            f"file.sha256: manifest checksum does not match the source file "
            f"(actual {actual_sha256})"
        ]
    return []


def validate(
    schema_path: Path,
    manifest_paths: list[Path],
    source_root: Path | None = None,
) -> list[str]:
    schema = load_json_without_duplicate_keys(schema_path)
    Draft202012Validator.check_schema(schema)
    validator = Draft202012Validator(schema, format_checker=FormatChecker())
    root = Path(source_root or Path.cwd()).resolve()
    failures: list[str] = []
    for path in manifest_paths:
        try:
            instance = load_json_without_duplicate_keys(path)
        except (OSError, json.JSONDecodeError, ValueError) as exc:
            failures.append(f"{path}: cannot read valid JSON: {exc}")
            continue
        if not isinstance(instance, dict):
            failures.append(f"{path}:$: manifest root must be an object")
            continue
        errors = sorted(validator.iter_errors(instance), key=lambda error: list(map(str, error.absolute_path)))
        for error in errors:
            location = ".".join(map(str, error.absolute_path)) or "$"
            failures.append(f"{path}:{location}: {error.message}")
        failures.extend(f"{path}:{error}" for error in validate_pipeline_evidence(instance))
        failures.extend(f"{path}:{error}" for error in validate_downloaded_file_evidence(instance, root))
    return failures


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--schema", type=Path, default=Path("schemas/uceno-asset-manifest.schema.json"))
    parser.add_argument(
        "--source-root",
        type=Path,
        default=Path.cwd(),
        help="Root against which file.source_path is resolved (default: current working directory).",
    )
    parser.add_argument("manifests", nargs="+", type=Path)
    args = parser.parse_args()
    failures = validate(args.schema, args.manifests, source_root=args.source_root)
    if failures:
        print("\n".join(failures), file=sys.stderr)
        return 1
    print(f"Validated {len(args.manifests)} UCENO asset manifest(s).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
