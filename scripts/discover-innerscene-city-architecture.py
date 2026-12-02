#!/usr/bin/env python3
"""Acquire curated, individually verified Innerscene CC0 GLB city buildings."""
import hashlib
import importlib.util
import json
import pathlib
import re
import urllib.request
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit, urlunsplit

ROOT = pathlib.Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location(
    "uceno_acquisition", ROOT / "scripts" / "acquire-city-architecture.py"
)
acquisition = importlib.util.module_from_spec(spec)
spec.loader.exec_module(acquisition)

OUT = pathlib.Path("artifacts/innerscene-city-architecture")
MAX_BYTES = 25 * 1024 * 1024
UA = "UCENO-Innerscene-CC0-Acquisition/1.0"

SOURCES = (
    {
        "city": "SolsticeBay",
        "title": "Seoul-style mixed-use shop street block",
        "dimensions": (60.0, 28.0, 17.95),
        "description": "Seven Korean-style mixed-use buildings with retail frontages, balconies, sidewalks and road.",
        "page": "https://www.innerscene.com/tools/library/3d-parts/seoul-style-mixed-use-shop-street-block-8fab92ea",
    },
    {
        "city": "NexusDelta",
        "title": "Modern glass office building, 14 storeys",
        "dimensions": (26.0, 30.0, 57.7),
        "description": "Modern glass office tower with glazed lobby and roof plant.",
        "page": "https://www.innerscene.com/tools/library/3d-parts/detailed-facade-building-modern-glass-office-14-storeys-fe7ed50e",
    },
    {
        "city": "NexusDelta",
        "title": "Classic brick mixed-use building, six storeys",
        "dimensions": (22.8, 21.0, 29.2),
        "description": "Six-storey complete brick mixed-use urban building.",
        "page": "https://www.innerscene.com/tools/library/3d-parts/detailed-facade-building-classic-brick-6-storeys-83165656",
    },
)


class PageMetadata(HTMLParser):
    """Extract visible page text and model-specific download links."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.text_parts = []
        self.download_links = []
        self._ignored_depth = 0

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style"):
            self._ignored_depth += 1
        if tag == "a":
            href = dict(attrs).get("href", "")
            if "/api/library/" in href and href.rstrip("/").endswith("/download"):
                self.download_links.append(href)

    def handle_endtag(self, tag):
        if tag in ("script", "style") and self._ignored_depth:
            self._ignored_depth -= 1

    def handle_data(self, data):
        if not self._ignored_depth and data.strip():
            self.text_parts.append(data.strip())


def get(url, limit=None):
    request = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(request, timeout=60) as response:
        data = response.read(limit + 1 if limit else -1)
        if limit and len(data) > limit:
            raise ValueError("response exceeds acquisition size limit")
        return data, response.geturl()


def inspect_page(source, data):
    parser = PageMetadata()
    parser.feed(data.decode("utf-8", "replace"))
    page_text = re.sub(r"\s+", " ", " ".join(parser.text_parts)).strip()

    if (
        "Public domain (CC0)" not in page_text
        or "Original Innerscene model" not in page_text
    ):
        raise ValueError("individual page does not prove original Innerscene CC0")

    filename_match = re.search(
        r"\bFile:\s*([A-Za-z0-9][A-Za-z0-9._-]*\.glb)\b",
        page_text,
        re.IGNORECASE,
    )
    if not filename_match:
        raise ValueError("individual page does not declare a GLB filename")

    if len(parser.download_links) != 1:
        raise ValueError("expected exactly one model-specific GLB download endpoint")

    detail = {
        "title": source["title"],
        "category": "buildings",
        "description": source["description"],
        "style": "realistic",
        "tags": [{"slug": "realistic"}, {"slug": "exterior"}],
        "stats": {"sizeMeters": list(source["dimensions"])},
    }
    acquisition.validate_complete_building(detail, source["city"])
    return parser.download_links[0], filename_match.group(1)


def without_query(url):
    parts = urlsplit(url)
    return urlunsplit((parts.scheme, parts.netloc, parts.path, "", ""))


def write_manifest(manifest, output_dir=OUT):
    output_dir = pathlib.Path(output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)
    manifest_path = output_dir / "source-manifest.json"
    manifest_path.write_text(
        json.dumps(manifest, indent=2) + "\n",
        encoding="utf-8",
    )
    return manifest_path


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    records = []
    failures = []

    for source in SOURCES:
        try:
            page, _ = get(source["page"], 3 * 1024 * 1024)
            endpoint, filename = inspect_page(source, page)
            download_url = urljoin(source["page"], endpoint)
            binary, final_url = get(download_url, MAX_BYTES)
            digest = acquisition.verify_glb(binary)
            embedded_images = acquisition.verify_embedded_texture_evidence(binary)

            safe_name = re.sub(r"[^a-zA-Z0-9._-]+", "-", pathlib.Path(filename).name)
            if safe_name != filename or not safe_name.lower().endswith(".glb"):
                raise ValueError("model filename is not a safe GLB basename")

            target = OUT / source["city"] / safe_name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(binary)

            records.append(
                {
                    "provider": "Innerscene",
                    "source_page": source["page"],
                    "download_url": without_query(final_url),
                    "license": "CC0",
                    "license_evidence": (
                        "Individual page states Public domain (CC0) and "
                        "Original Innerscene model"
                    ),
                    "city": source["city"],
                    "title": source["title"],
                    "dimensions_m": list(source["dimensions"]),
                    "dimensions_source": "individual_page_declared",
                    "filename": target.name,
                    "bytes": len(binary),
                    "sha256": digest,
                    "embedded_image_count": embedded_images,
                    "unity_imported": False,
                    "visual_review": "pending",
                }
            )
        except Exception as error:
            failure = {
                "source_page": source["page"],
                "city": source["city"],
                "error": str(error),
            }
            failures.append(failure)
            print(
                f"REJECTED {source['city']}: {source['page']}: "
                f"{failure['error']}"
            )

    manifest = {
        "schema_version": 1,
        "provider": "Innerscene",
        "records": records,
        "failures": failures,
    }
    manifest_path = write_manifest(manifest)
    print(
        json.dumps(
            {
                "downloaded": len(records),
                "rejected_or_failed": len(failures),
                "manifest": str(manifest_path),
            },
            indent=2,
        )
    )
    if failures or not records:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
