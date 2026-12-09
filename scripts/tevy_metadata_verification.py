"""Verify a pinned Tevy file against the provider's published metadata."""
from __future__ import annotations

import json
import re
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

MAX_METADATA_BYTES = 2 * 1024 * 1024


class SameHostRedirect(HTTPRedirectHandler):
    def __init__(self, host: str):
        super().__init__()
        self.host = host.lower()

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        parsed = urlsplit(newurl)
        try:
            port = parsed.port
        except ValueError as exc:
            raise ValueError("metadata redirect has an invalid port") from exc
        if (parsed.scheme.lower() != "https" or not parsed.hostname
                or parsed.hostname.lower() != self.host or port not in (None, 443)
                or parsed.username is not None or parsed.password is not None):
            raise ValueError("metadata redirect left the trusted HTTPS source host")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def _validate_metadata_url(url: str, expected_host: str = "tevy.dev") -> str:
    if not isinstance(url, str):
        raise ValueError("metadata_url must be a string")
    parsed = urlsplit(url)
    try:
        port = parsed.port
    except ValueError as exc:
        raise ValueError("metadata URL has an invalid port") from exc
    if (parsed.scheme.lower() != "https" or not parsed.hostname
            or parsed.hostname.lower() != expected_host or port not in (None, 443)
            or parsed.username is not None or parsed.password is not None
            or parsed.fragment):
        raise ValueError("metadata URL must use the approved Tevy HTTPS host")
    return url


def _version_matches(value: object, expected: str) -> bool:
    normalized = str(value or "").lower().removeprefix("v")
    return normalized == expected.lower().removeprefix("v")


def _find_exact_file(metadata: object, expected_version: str,
                     expected_path: str) -> tuple[str, int]:
    matches: list[tuple[str, int]] = []

    def walk(value: object, version: str | None = None,
             file_hint: str | None = None) -> None:
        if isinstance(value, dict):
            current_version = version
            for key in ("version", "tag", "release"):
                if key in value and isinstance(value[key], (str, int)):
                    current_version = str(value[key])
                    break
            local_hint = file_hint
            for key in ("path", "file", "filename", "name"):
                candidate = value.get(key)
                if isinstance(candidate, str) and candidate.lower().endswith(".glb"):
                    local_hint = candidate
                    break
            digest = value.get("sha256")
            byte_count = value.get("bytes", value.get("size"))
            path_matches = local_hint is not None and local_hint.replace("\\", "/").lstrip("./").endswith(expected_path)
            if (path_matches and current_version is not None
                    and _version_matches(current_version, expected_version)
                    and isinstance(digest, str) and re.fullmatch(r"[0-9a-fA-F]{64}", digest)
                    and isinstance(byte_count, int) and not isinstance(byte_count, bool)
                    and byte_count > 0):
                matches.append((digest.lower(), byte_count))
            for key, child in value.items():
                child_hint = key if isinstance(key, str) and key.lower().endswith(".glb") else None
                walk(child, current_version, child_hint)
        elif isinstance(value, list):
            for child in value:
                walk(child, version, file_hint)

    walk(metadata)
    if len(matches) != 1:
        raise ValueError(
            f"provider metadata must contain exactly one {expected_version}/{expected_path} "
            f"entry with SHA-256 and positive byte size; found {len(matches)}"
        )
    return matches[0]


def fetch_expected_file_metadata(metadata_url: str, pinned_version: str,
                                 expected_path: str = "lod0.glb",
                                 opener_factory=build_opener) -> dict:
    if not isinstance(pinned_version, str) or not re.fullmatch(r"v[1-9][0-9]*", pinned_version):
        raise ValueError("pinned_version must be an explicit version such as v1")
    if expected_path != "lod0.glb":
        raise ValueError("only the exact LOD0 file is supported by this intake")
    metadata_url = _validate_metadata_url(metadata_url)
    request = Request(metadata_url, headers={
        "User-Agent": "UCENO-Asset-Intake/1.0",
        "Accept": "application/json",
    })
    opener = opener_factory(SameHostRedirect(urlsplit(metadata_url).hostname))
    with opener.open(request, timeout=30) as response:
        final_url = _validate_metadata_url(response.geturl())
        declared = response.headers.get("Content-Length")
        if declared:
            try:
                if int(declared) <= 0 or int(declared) > MAX_METADATA_BYTES:
                    raise ValueError("provider metadata exceeds the configured size limit")
            except ValueError as exc:
                if "configured size limit" in str(exc):
                    raise
                raise ValueError("invalid provider metadata Content-Length") from exc
        raw = response.read(MAX_METADATA_BYTES + 1)
        if len(raw) > MAX_METADATA_BYTES:
            raise ValueError("provider metadata exceeds the configured size limit")
    try:
        document = json.loads(raw.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ValueError("provider metadata is not valid UTF-8 JSON") from exc
    digest, byte_count = _find_exact_file(document, pinned_version, expected_path)
    return {
        "metadata_url": final_url,
        "pinned_version": pinned_version,
        "file_path": expected_path,
        "sha256": digest,
        "bytes": byte_count,
    }
