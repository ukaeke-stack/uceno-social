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
        structural_errors = validate_glb_structure(temporary)
        if structural_errors:
            raise ValueError("downloaded GLB failed structural validation: " + "; ".join(structural_errors))

        sha256 = digest.hexdigest()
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
