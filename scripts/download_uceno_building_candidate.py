#!/usr/bin/env python3
"""Download pinned whole-building GLBs into quarantine with provenance evidence.

This tool does not approve assets or add them to Unity. Every output remains
quarantined until separate visual, licensing and Unity import reviews pass.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

from scripts.validate_uceno_building_intake import validate_glb_structure

TRUSTED_HOSTS = {"tevy.dev", "factory.railisland.com"}
MAX_DOWNLOAD_BYTES = 20 * 1024 * 1024
ALLOWED_CONTENT_TYPES = {
    "application/octet-stream",
    "application/gltf-binary",
    "model/gltf-binary",
    "binary/octet-stream",
}


class SameHostHTTPSRedirectHandler(HTTPRedirectHandler):
    def __init__(self, allowed_host: str):
        super().__init__()
        self.allowed_host = allowed_host.lower()

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        parsed = urlsplit(newurl)
        try:
            port = parsed.port
        except ValueError as exc:
            raise ValueError("download redirect has an invalid port") from exc
        if (parsed.scheme.lower() != "https" or parsed.hostname is None
                or parsed.hostname.lower() != self.allowed_host
                or port not in (None, 443)
                or parsed.username is not None or parsed.password is not None):
            raise ValueError("download redirect left the trusted HTTPS source host")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def _checked_url(value: Any, expected_host: str | None = None) -> str:
    if not isinstance(value, str):
        raise ValueError("source URL must be a string")
    parsed = urlsplit(value)
    if (parsed.scheme.lower() != "https" or not parsed.hostname
            or parsed.username is not None or parsed.password is not None
            or parsed.fragment):
        raise ValueError("only credential-free HTTPS URLs without fragments are accepted")
    try:
        port = parsed.port
    except ValueError as exc:
        raise ValueError("source URL has an invalid port") from exc
    if port not in (None, 443):
        raise ValueError("only the standard HTTPS port is accepted")
    host = parsed.hostname.lower()
    if host not in TRUSTED_HOSTS:
        raise ValueError("source host is not on the approved provider allowlist")
    if expected_host is not None and host != expected_host:
        raise ValueError("source page and download URL hosts must match")
    return value


def _tevy_lod0_metadata(candidate: dict[str, Any], opener) -> dict[str, Any]:
    """Fetch and validate Tevy's published metadata for the exact pinned GLB."""
    metadata_url = _checked_url(candidate.get("metadata_url"), "tevy.dev")
    source_url = _checked_url(candidate.get("source_url"), "tevy.dev")
    download_url = _checked_url(candidate.get("download_url"), "tevy.dev")
    source_parts = urlsplit(source_url)
    download_parts = urlsplit(download_url)
    metadata_parts = urlsplit(metadata_url)
    source_match = re.fullmatch(r"/models/([a-z0-9-]+)", source_parts.path)
    if not source_match or metadata_parts.path != source_parts.path + ".json":
        raise ValueError("Tevy metadata URL must match the candidate model slug")
    slug = source_match.group(1)
    version_match = re.fullmatch(r"/models/" + re.escape(slug) + r"/v([1-9][0-9]*)/lod0\.glb", download_parts.path)
    if not version_match:
        raise ValueError("Tevy download URL must identify a pinned versioned LOD0 GLB")
    expected_version = int(version_match.group(1))
    request = Request(metadata_url, headers={
        "User-Agent": "UCENO-Asset-Intake/1.0",
        "Accept": "application/json",
    })
    with opener.open(request, timeout=30) as response:
        _checked_url(response.geturl(), "tevy.dev")
        content_type = response.headers.get("Content-Type", "").split(";", 1)[0].strip().lower()
        if content_type and content_type not in {"application/json", "application/ld+json"}:
            raise ValueError("Tevy metadata response has an unexpected content type")
        raw = response.read(1024 * 1024 + 1)
    if len(raw) > 1024 * 1024:
        raise ValueError("Tevy metadata response exceeds the 1 MiB limit")
    try:
        metadata = json.loads(raw.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ValueError("Tevy metadata response is not valid UTF-8 JSON") from exc
    if not isinstance(metadata, dict):
        raise ValueError("Tevy metadata response must be a JSON object")
    # Tevy's public documentation guarantees version history and per-file
    # LOD, byte size and SHA-256. It does not document a mandatory schema or
    # slug field, so validate those only when the provider supplies them.
    schema = metadata.get("schema")
    if schema is not None and (isinstance(schema, bool) or not isinstance(schema, int) or schema != 1):
        raise ValueError("Tevy metadata schema is missing or unsupported")
    metadata_slug = metadata.get("slug")
    if metadata_slug is not None and metadata_slug != slug:
        raise ValueError("Tevy metadata slug or pinned version does not match the candidate")
    current_version = metadata.get("version")
    if current_version is not None and (
            isinstance(current_version, bool) or not isinstance(current_version, int)
            or current_version < expected_version):
        raise ValueError("Tevy metadata latest version is invalid or older than the pinned candidate")
    versions = metadata.get("versions")
    if not isinstance(versions, list):
        raise ValueError("Tevy metadata versions must be an array")
    matching_versions = [version for version in versions
                         if isinstance(version, dict)
                         and isinstance(version.get("version"), int)
                         and not isinstance(version.get("version"), bool)
                         and version.get("version") == expected_version]
    if len(matching_versions) != 1:
        raise ValueError("Tevy metadata must contain exactly one record for the pinned version")
    files = matching_versions[0].get("files")
    if not isinstance(files, list):
        raise ValueError("Tevy pinned-version files must be an array")
    lod0 = [item for item in files if isinstance(item, dict)
            and isinstance(item.get("lod"), int)
            and not isinstance(item.get("lod"), bool) and item.get("lod") == 0]
    if len(lod0) != 1:
        raise ValueError("Tevy metadata must contain exactly one LOD0 file")
    item = lod0[0]
    declared_path = item.get("path", item.get("url"))
    if declared_path is not None:
        if not isinstance(declared_path, str):
            raise ValueError("Tevy metadata LOD0 path must be a string")
        expected_path = download_parts.path
        if declared_path.startswith("https://"):
            declared_parts = urlsplit(declared_path)
            if declared_parts.hostname != "tevy.dev" or declared_parts.path != expected_path:
                raise ValueError("Tevy metadata LOD0 URL does not match the pinned download URL")
        elif declared_path != expected_path:
            raise ValueError("Tevy metadata LOD0 path does not match the pinned download URL")
    size = item.get("bytes", item.get("size"))
    digest = item.get("sha256")
    if not isinstance(size, int) or isinstance(size, bool) or size <= 0:
        raise ValueError("Tevy metadata LOD0 byte size must be a positive integer")
    if not isinstance(digest, str) or not re.fullmatch(r"[0-9a-f]{64}", digest):
        raise ValueError("Tevy metadata LOD0 SHA-256 must be 64 lowercase hexadecimal characters")
    return {"bytes": size, "sha256": digest, "version": expected_version, "metadata_url": metadata_url}


def download_candidate(
    candidate: dict[str, Any],
    output_root: Path,
    opener_factory=build_opener,
    max_bytes: int = MAX_DOWNLOAD_BYTES,
) -> dict[str, Any]:
    if candidate.get("state") != "candidate":
        raise ValueError("only unreviewed candidate records may enter download quarantine")
    if candidate.get("license") != "CC0-1.0" or candidate.get("review_status") != "not_reviewed":
        raise ValueError("candidate must declare CC0-1.0 and remain unreviewed")
    candidate_id = candidate.get("id")
    if not isinstance(candidate_id, str) or not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9._-]{0,95}", candidate_id):
        raise ValueError("candidate id is not a safe path component")
    source_url = _checked_url(candidate.get("source_url"))
    source_host = urlsplit(source_url).hostname.lower()
    download_url = _checked_url(candidate.get("download_url"), source_host)
    license_evidence_url = _checked_url(candidate.get("license_url"), source_host)
    if not isinstance(max_bytes, int) or isinstance(max_bytes, bool) or max_bytes <= 0:
        raise ValueError("max_bytes must be a positive integer")

    destination = output_root / candidate_id
    destination.mkdir(parents=True, exist_ok=True)
    request = Request(download_url, headers={
        "User-Agent": "UCENO-Asset-Intake/1.0",
        "Accept": "model/gltf-binary, application/octet-stream",
    })
    opener = opener_factory(SameHostHTTPSRedirectHandler(source_host))
    provider_metadata = _tevy_lod0_metadata(candidate, opener) if candidate.get("provider") == "tevy" else None
    digest = hashlib.sha256()
    total = 0
    fd, temporary_name = tempfile.mkstemp(prefix=".download-", suffix=".part", dir=destination)
    temporary = Path(temporary_name)
    try:
        with os.fdopen(fd, "wb") as output:
            with opener.open(request, timeout=30) as response:
                final_url = response.geturl()
                _checked_url(final_url, source_host)
                content_type = response.headers.get("Content-Type", "").split(";", 1)[0].strip().lower()
                if content_type and content_type not in ALLOWED_CONTENT_TYPES:
                    raise ValueError(f"unexpected GLB content type: {content_type}")
                declared = response.headers.get("Content-Length")
                if declared:
                    try:
                        declared_size = int(declared)
                    except ValueError as exc:
                        raise ValueError("invalid Content-Length header") from exc
                    if declared_size <= 0 or declared_size > max_bytes:
                        raise ValueError("download exceeds the configured size limit")
                while True:
                    block = response.read(1024 * 256)
                    if not block:
                        break
                    total += len(block)
                    if total > max_bytes:
                        raise ValueError("download exceeds the configured size limit")
                    digest.update(block)
                    output.write(block)
            output.flush()
            os.fsync(output.fileno())

        if total == 0:
            raise ValueError("download returned an empty file")
        sha256 = digest.hexdigest()
        if provider_metadata is not None:
            if total != provider_metadata["bytes"]:
                raise ValueError("download byte size does not match Tevy provider metadata")
            if sha256 != provider_metadata["sha256"]:
                raise ValueError("download SHA-256 does not match Tevy provider metadata")
        structural_errors = validate_glb_structure(temporary)
        if structural_errors:
            raise ValueError("downloaded GLB failed structural validation: " + "; ".join(structural_errors))

        asset_path = destination / f"{sha256}.glb"
        manifest_path = destination / f"{sha256}.provenance.json"
        temporary_manifest = manifest_path.with_suffix(".json.part")
        asset_preexisted = asset_path.exists()
        manifest = {
            "manifest_version": 1,
            "state": "downloaded_quarantined",
            "candidate_id": candidate_id,
            "provider": candidate.get("provider"),
            "title": candidate.get("title"),
            "license_claim": candidate.get("license"),
            "license_evidence_url": license_evidence_url,
            "source_page_url": source_url,
            "download_url": download_url,
            "final_url": final_url,
            "retrieved_at_utc": datetime.now(timezone.utc).isoformat(),
            "file": {
                "path": asset_path.as_posix(),
                "bytes": total,
                "sha256": sha256,
                "format": "glTF 2.0 binary",
            },
            "checks": {
                "https_source_and_same_host_redirects": True,
                "size_limit": max_bytes,
                "sha256_computed": True,
                "provider_metadata_verified": provider_metadata is not None,
                "provider_size_match": provider_metadata is not None,
                "provider_sha256_match": provider_metadata is not None,
                "glb_structure_valid": True,
                "visual_review": False,
                "license_review": False,
                "unity_import": False,
                "approved_prefab": False,
            },
            "warning": "Quarantine evidence only. Do not count as an approved prefab.",
        }
        temporary_manifest.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
        if asset_path.exists():
            existing_digest = hashlib.sha256()
            with asset_path.open("rb") as existing_asset:
                for block in iter(lambda: existing_asset.read(1024 * 256), b""):
                    existing_digest.update(block)
            if existing_digest.hexdigest() != sha256:
                raise ValueError("existing content-addressed quarantine file failed SHA-256 verification")
            temporary.unlink()
        else:
            os.replace(temporary, asset_path)
        try:
            os.replace(temporary_manifest, manifest_path)
        except Exception:
            if not asset_preexisted:
                asset_path.unlink(missing_ok=True)
            raise
        return manifest
    except Exception:
        temporary.unlink(missing_ok=True)
        if "temporary_manifest" in locals():
            temporary_manifest.unlink(missing_ok=True)
        raise


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--index", type=Path, required=True)
    parser.add_argument("--candidate-id", required=True)
    parser.add_argument("--output-root", type=Path, default=Path("assets/virtual-world/quarantine"))
    args = parser.parse_args()
    index = json.loads(args.index.read_text(encoding="utf-8"))
    candidates = index.get("candidates") if isinstance(index, dict) else None
    if not isinstance(candidates, list):
        parser.error("index must contain a candidates array")
    matches = [item for item in candidates if isinstance(item, dict) and item.get("id") == args.candidate_id]
    if len(matches) != 1:
        parser.error("candidate id must match exactly one index entry")
    manifest = download_candidate(matches[0], args.output_root)
    print(json.dumps(manifest, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
