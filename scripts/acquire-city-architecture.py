#!/usr/bin/env python3
"""Acquire only complete, full-scale city-building GLBs.

Every live detail record is rechecked for CC0, exterior/realistic tags,
whole-building dimensions and city-specific tower requirements before download.
Binaries remain CI artifacts until geometry/material inspection and Unity import.
"""
import hashlib
import json
import pathlib
import re
import time
import urllib.request

BASE = "https://3dassets.dev/api/v1"
INPUT = pathlib.Path("artifacts/city-architecture-candidates/nine-city-candidates.json")
OUT = pathlib.Path("artifacts/city-architecture-models")
MAX_BYTES = 25 * 1024 * 1024
PER_CITY = 12
MIN_HEIGHT_M = 5.0
MIN_FOOTPRINT_M = 4.0
MIN_HORIZONTAL_SPAN_M = 4.0
ECLIPSE_MIN_HEIGHT_M = 35.0
UA = "UCENO-city-architecture-acquisition/2.0"
PART_TERMS = (
    "module", "panel", "wall", "slab", "floor tile", "door", "window",
    "column", "beam", "rail", "railing", "stair", "staircase", "roof section",
    "roof slope", "roof cap", "canopy bay", "counter", "bollard", "plinth",
    "trim", "facade panel", "ceiling", "corner block", "gate", "ladder",
    "bulkhead", "paving", "bench", "fence", "barrier", "prop",
)
IRRELEVANT_TERMS = (
    "arctic", "military", "tank", "weapon", "bunker", "missile", "airfield",
    "aircraft", "field camp", "battle royale", "fps kit", "fantasy", "temple",
    "shrine", "medieval", "monastery", "tavern", "guild hall", "kennel",
    "cattery", "cruise ship", "yacht", "ship deck", "jungle temple",
)
TOWER_TERMS = ("skyscraper", "supertall", "high rise", "high-rise", "tower", "office")
CITY_RELEVANCE = {
    "SolsticeBay": ("waterfront", "coastal", "harbour", "harbor", "marina", "beach",
                    "residential", "apartment", "villa", "korean", "hanok", "village",
                    "island", "ferry"),
    "VerdantReach": ("green", "garden", "sustainable", "biophilic", "eco", "campus",
                     "university", "park", "botanical", "residential", "vertical garden"),
    "NexusDelta": ("skyscraper", "high rise", "high-rise", "office", "commercial",
                   "mixed use", "mixed-use", "city block", "urban", "glass", "bank",
                   "cinema", "supermarket", "market", "residential"),
    "AuroraHeights": ("alpine", "mountain", "ski", "snow", "resort", "lodge", "chalet",
                      "village", "timber", "mountain", "ski lodge"),
    "SaffronDunes": ("desert", "adobe", "arid", "sand", "solar", "oasis", "mosque",
                     "mudbrick", "courtyard", "arabic", "middle eastern"),
    "MonsoonHarbour": ("harbour", "harbor", "port", "waterfront", "coastal", "tropical",
                       "marina", "ferry", "terminal", "quay", "dock", "island", "village"),
    "EclipseCentral": ("skyscraper", "supertall", "high rise", "high-rise", "tower",
                       "office", "commercial", "skyline", "city"),
    "OriginPlains": ("university", "campus", "school", "library", "museum", "civic",
                     "hospital", "classroom", "college", "courthouse", "research",
                     "education"),
    "AtlasFrontier": ("industrial", "factory", "warehouse", "hangar", "logistics",
                      "workshop", "manufacturing", "terminal", "plant", "steel",
                      "power station", "laboratory", "assay"),
}

# A city must match a distinctive architectural or environmental theme anchor.
# Generic words such as "village", "residential", "hotel" or "office" alone
# cannot assign a model to an unrelated city.
CITY_THEME_ANCHORS = {
    "SolsticeBay": ("waterfront", "coastal", "harbour", "harbor", "marina", "beach", "island", "ferry", "hanok", "korean"),
    "VerdantReach": ("green", "garden", "sustainable", "biophilic", "eco", "botanical", "vertical garden", "greenhouse", "arboretum"),
    "NexusDelta": ("skyscraper", "high rise", "high-rise", "office", "commercial", "mixed use", "mixed-use", "glass", "urban", "financial", "metropolitan", "corporate", "technology", "data centre", "data center"),
    "AuroraHeights": ("alpine", "mountain", "ski", "snow", "resort", "lodge", "chalet", "timber"),
    "SaffronDunes": ("desert", "adobe", "arid", "sand", "solar", "oasis", "mudbrick", "courtyard", "middle eastern", "arabic"),
    "MonsoonHarbour": ("harbour", "harbor", "port", "waterfront", "coastal", "tropical", "marina", "ferry", "terminal", "quay", "dock", "canal", "monsoon"),
    "EclipseCentral": ("skyscraper", "supertall", "high rise", "high-rise", "tower", "office", "commercial", "skyline", "metropolitan", "city"),
    "OriginPlains": ("university", "campus", "school", "library", "museum", "civic", "hospital", "classroom", "college", "courthouse", "research", "education"),
    "AtlasFrontier": ("industrial", "factory", "warehouse", "hangar", "logistics", "workshop", "manufacturing", "terminal", "plant", "steel", "power station", "laboratory", "assay", "depot"),
}

# Prevent generic coastal keywords from routing visually unrelated architecture
# into a city whose identity depends on a different climate or regional style.
CITY_THEME_EXCLUSIONS = {
    "MonsoonHarbour": ("greek", "mediterranean", "aegean", "cycladic"),
}

WHOLE_BUILDING_TITLE_TERMS = (
    "building", "skyscraper", "tower", "high rise", "high-rise", "office",
    "residential block", "apartment block", "apartment building", "hotel",
    "campus", "terminal", "civic centre", "civic center", "commercial building",
    "mixed use", "mixed-use", "arena", "factory", "house", "school", "hospital",
    "residential building", "apartment", "museum", "library", "city hall",
    "train station", "railway station", "airport terminal", "university", "stadium",
    "laboratory", "workshop", "garage", "depot", "station", "hangar", "church",
    "mosque", "clinic", "warehouse", "barn", "shed", "hut", "cottage", "villa",
    "clubhouse", "restaurant", "shop", "store", "market", "supermarket", "motel",
    "farmhouse", "fire station", "police station", "office building", "chalet",
    "lodge", "resort", "bank", "cinema", "theatre", "theater", "power plant",
)
NON_BUILDING_TITLE_TERMS = (
    "windmill", "wind turbine", "mill sail", "sculpture", "statue", "fountain",
    "sign", "monument", "bridge", "wall panel", "facade panel", "module", "prop",
    "front", "frontage", "shopfront", "shop front", "building front", "roof section",
    "tower section", "gantry", "silo", "glazed dome", "staging tower",
    "observation tower", "site office", "canopy", "canopy section",
    "forecourt canopy", "canopy module", "fabrication shed bay", "shed bay",
    "bay section", "section module",
)

def request_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as response:
        return json.loads(response.read().decode("utf-8"))

def unwrap_detail(payload):
    if isinstance(payload, dict) and isinstance(payload.get("data"), dict):
        return payload["data"]
    if isinstance(payload, dict) and payload.get("slug"):
        return payload
    raise RuntimeError("Unexpected asset detail response; refusing to guess response fields")

def get_license(detail):
    info = detail.get("license")
    if isinstance(info, str):
        return info.lower()
    if isinstance(info, dict):
        return str(info.get("id") or info.get("slug") or info.get("name") or "").lower()
    return ""

def tag_slugs(detail):
    tags = detail.get("tags") or []
    return [str(tag.get("slug") or tag.get("title") or "").lower()
            if isinstance(tag, dict) else str(tag).lower() for tag in tags]

def words_present(text, terms):
    value = re.sub(r"[_-]+", " ", str(text or "").lower())
    found = []
    for term in terms:
        normalized = re.sub(r"[_-]+", " ", str(term).lower())
        if re.search(r"(?<!\w)" + re.escape(normalized) + r"(?!\w)", value):
            found.append(term)
    return found

def dimensions(detail):
    stats = detail.get("stats") or {}
    dims = stats.get("sizeMeters")
    if isinstance(dims, list) and len(dims) >= 3:
        return tuple(float(dims[i]) for i in range(3))
    box = stats.get("boundingBox") or {}
    low, high = box.get("min"), box.get("max")
    if isinstance(low, list) and isinstance(high, list) and len(low) >= 3 and len(high) >= 3:
        return tuple(float(high[i]) - float(low[i]) for i in range(3))
    return None

def glb_json_document(data):
    """Parse a bounded GLB 2.0 JSON chunk after validating its container header."""
    if not isinstance(data, (bytes, bytearray)) or len(data) < 20 or len(data) > MAX_BYTES:
        raise ValueError("GLB binary has an invalid size")
    if data[:4] != b"glTF":
        raise ValueError("Downloaded file does not have a GLB header")
    version = int.from_bytes(data[4:8], "little")
    declared_length = int.from_bytes(data[8:12], "little")
    if version != 2 or declared_length != len(data):
        raise ValueError("GLB must be a complete version-2 binary")
    chunk_length = int.from_bytes(data[12:16], "little")
    chunk_type = int.from_bytes(data[16:20], "little")
    if chunk_type != 0x4E4F534A or 20 + chunk_length > len(data):
        raise ValueError("GLB JSON chunk is missing or malformed")
    try:
        document = json.loads(data[20:20 + chunk_length].decode("utf-8").rstrip(" " + chr(0)))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ValueError("GLB JSON chunk is invalid") from exc
    asset = document.get("asset") if isinstance(document, dict) else None
    if not isinstance(asset, dict) or asset.get("version") != "2.0":
        raise ValueError("Embedded glTF asset version is not 2.0")
    return document


def verify_glb(data, expected_sha=None):
    glb_json_document(data)
    digest = hashlib.sha256(data).hexdigest()
    if expected_sha is not None:
        if not isinstance(expected_sha, str) or re.fullmatch(r"[0-9a-fA-F]{64}", expected_sha) is None:
            raise ValueError("Source SHA-256 metadata is invalid")
        if digest.lower() != expected_sha.lower():
            raise ValueError("Downloaded GLB SHA-256 does not match source metadata")
    return digest


def texture_reference_report(data):
    """Classify GLB image sources and trace material texture references without fetching external data."""
    document = glb_json_document(data)
    images = document.get("images", [])
    buffer_views = document.get("bufferViews", [])
    textures = document.get("textures", [])
    materials = document.get("materials", [])
    if not all(isinstance(value, list) for value in (images, buffer_views, textures, materials)):
        raise ValueError("GLB image, bufferView, texture and material collections must be arrays")

    report = {
        "image_count": len(images),
        "embedded_buffer_view_images": [],
        "embedded_data_uri_images": [],
        "external_uri_images": [],
        "unresolved_or_missing_source_images": [],
        "invalid_image_references": [],
        "texture_count": len(textures),
        "texture_sources": [],
        "material_texture_indices": [],
        "referenced_embedded_texture_indices": [],
    }
    embedded_images = set()
    for index, image in enumerate(images):
        if not isinstance(image, dict):
            raise ValueError(f"GLB image {index} must be an object")
        buffer_view = image.get("bufferView")
        uri = image.get("uri")
        if buffer_view is not None:
            if (not isinstance(buffer_view, int) or isinstance(buffer_view, bool)
                    or not 0 <= buffer_view < len(buffer_views)):
                report["invalid_image_references"].append(index)
                continue
            mime_type = image.get("mimeType")
            if not isinstance(mime_type, str) or not mime_type.lower().startswith("image/"):
                report["invalid_image_references"].append(index)
                continue
            embedded_images.add(index)
            report["embedded_buffer_view_images"].append(index)
        elif isinstance(uri, str) and uri.startswith("data:image/") and "," in uri and bool(uri.split(",", 1)[1]):
            embedded_images.add(index)
            report["embedded_data_uri_images"].append(index)
        elif isinstance(uri, str) and uri.strip():
            report["external_uri_images"].append(index)
        else:
            report["unresolved_or_missing_source_images"].append(index)

    embedded_textures = set()
    for index, texture in enumerate(textures):
        if not isinstance(texture, dict):
            raise ValueError(f"GLB texture {index} must be an object")
        sources = []
        if "source" in texture:
            sources.append(texture["source"])
        extensions = texture.get("extensions", {})
        if not isinstance(extensions, dict):
            raise ValueError(f"GLB texture {index} extensions must be an object")
        for extension in extensions.values():
            if isinstance(extension, dict) and "source" in extension:
                sources.append(extension["source"])
        valid_embedded = [
            source for source in sources
            if isinstance(source, int) and not isinstance(source, bool) and source in embedded_images
        ]
        if valid_embedded:
            embedded_textures.add(index)
        report["texture_sources"].append({"texture": index, "sources": sources})

    material_textures = set()
    for material in materials:
        if not isinstance(material, dict):
            raise ValueError("GLB material entries must be objects")
        stack = [material]
        while stack:
            value = stack.pop()
            if isinstance(value, dict):
                for key, child in value.items():
                    if "texture" in key.lower() and isinstance(child, dict):
                        texture_index = child.get("index")
                        if isinstance(texture_index, int) and not isinstance(texture_index, bool):
                            material_textures.add(texture_index)
                    if isinstance(child, (dict, list)):
                        stack.append(child)
            elif isinstance(value, list):
                stack.extend(child for child in value if isinstance(child, (dict, list)))

    referenced_embedded = material_textures.intersection(embedded_textures)
    report["material_texture_indices"] = sorted(material_textures)
    report["referenced_embedded_texture_indices"] = sorted(referenced_embedded)
    report["embedded_image_count"] = len(embedded_images)
    report["embedded_texture_count"] = len(embedded_textures)
    report["external_image_count"] = len(report["external_uri_images"])
    return report


def verify_embedded_texture_evidence(data):
    """Require a self-contained image referenced by a material texture; never fetch external URIs."""
    report = texture_reference_report(data)
    if not report["referenced_embedded_texture_indices"]:
        raise ValueError(
            "GLB has no embedded image referenced by a material texture "
            f"(images={report['image_count']}, "
            f"embedded_buffer_view={report['embedded_buffer_view_images']}, "
            f"embedded_data_uri={report['embedded_data_uri_images']}, "
            f"external_uri={report['external_uri_images']}, "
            f"missing_or_unresolved={report['unresolved_or_missing_source_images']}, "
            f"invalid_image_refs={report['invalid_image_references']}, "
            f"material_texture_indices={report['material_texture_indices']}, "
            f"embedded_texture_indices={report['referenced_embedded_texture_indices']})"
        )
    return report["embedded_image_count"]

def validate_complete_building(detail, city):
    category = detail.get("category")
    if isinstance(category, dict):
        category = category.get("slug") or category.get("title") or category.get("name")
    category_key = re.sub(r"[^a-z]", "", str(category or "").lower())
    if category_key not in {"building", "buildings", "buildingsarchitecture", "architecture"}:
        raise ValueError("Asset category is not a complete building")
    title = detail.get("title") or detail.get("name") or ""
    summary = detail.get("summary") or detail.get("description") or ""
    searchable = re.sub(r"[_-]+", " ", f"{title} {summary}".lower())
    title_searchable = re.sub(r"[_-]+", " ", str(title).lower())
    tags = tag_slugs(detail)
    style = str(detail.get("style") or "").lower()
    if "realistic" not in tags and style != "realistic":
        raise ValueError("Missing realistic style")
    if "exterior" not in tags and "exterior" not in searchable:
        raise ValueError("Not identified as an exterior asset")
    # Recheck the title and measured scale rather than rejecting every
    # complete building merely because its source pack is tagged modular.
    if words_present(title_searchable, NON_BUILDING_TITLE_TERMS):
        raise ValueError("Title identifies a prop or non-building object")
    if not words_present(title_searchable, WHOLE_BUILDING_TITLE_TERMS):
        raise ValueError("Title does not identify a complete building")
    # Component terms in a descriptive paragraph (e.g. "stone walls and
    # large windows") do not make a complete building a modular part.
    if words_present(title_searchable, PART_TERMS):
        raise ValueError("Individual building component or prop rejected")
    if words_present(searchable, IRRELEVANT_TERMS):
        raise ValueError("Unrelated theme or setting rejected")
    dims = dimensions(detail)
    if dims is None:
        raise ValueError("Missing real-world dimensions")
    width, height, depth = dims
    if (height < MIN_HEIGHT_M or max(width, depth) < MIN_FOOTPRINT_M or
            min(width, depth) < MIN_HORIZONTAL_SPAN_M):
        raise ValueError(f"Too small or too narrow to be a complete building: dimensions={dims}")
    if city == "EclipseCentral":
        if height < ECLIPSE_MIN_HEIGHT_M:
            raise ValueError(f"Lumen Tower candidate below 35 m: height={height}")
        if not words_present(searchable, TOWER_TERMS):
            raise ValueError("Eclipse Central candidate is not a skyscraper/office tower")
    relevance_text = searchable + " " + " ".join(tags)
    excluded_themes = words_present(relevance_text, CITY_THEME_EXCLUSIONS.get(city, ()))
    if excluded_themes:
        raise ValueError(
            f"Asset conflicts with target-city exclusions: {', '.join(excluded_themes)}"
        )
    if not words_present(relevance_text, CITY_RELEVANCE.get(city, ())):
        raise ValueError("Asset is not relevant to the target city")
    if not words_present(relevance_text, CITY_THEME_ANCHORS.get(city, ())):
        raise ValueError("Asset does not match a target-city-specific theme anchor")
    return dims

def main():
    if not INPUT.is_file():
        raise SystemExit(f"Missing discovery report: {INPUT}")
    report = json.loads(INPUT.read_text())
    OUT.mkdir(parents=True, exist_ok=True)
    manifest = {
        "source": "https://3dassets.dev",
        "acquired_at_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "policy": "live detail revalidation: CC0, realistic exterior, complete-building scale, city-specific tower threshold, <=25MiB, GLB 2.0 and embedded material texture evidence",
        "cities": {},
    }
    seen = set()
    failures = []
    for city, city_data in report.get("cities", {}).items():
        city_dir = OUT / city
        city_dir.mkdir(parents=True, exist_ok=True)
        acquired = []
        for candidate in city_data.get("candidates", []):
            slug = candidate.get("slug")
            if not slug or slug in seen or len(acquired) >= PER_CITY:
                continue
            try:
                detail = unwrap_detail(request_json(f"{BASE}/assets/{slug}"))
                licence = get_license(detail)
                if "cc0" not in licence and "cc0" not in json.dumps(detail.get("license", {})).lower():
                    raise ValueError(f"Licence metadata is not explicitly CC0: {licence or 'missing'}")
                dims = validate_complete_building(detail, city)
                url = detail.get("cdnUrl") or detail.get("cdn_url")
                if not isinstance(url, str) or not url.startswith("https://"):
                    raise ValueError("Asset detail has no HTTPS cdnUrl")
                req = urllib.request.Request(url, headers={"User-Agent": UA})
                with urllib.request.urlopen(req, timeout=120) as response:
                    data = response.read(MAX_BYTES + 1)
                expected_sha = detail.get("sha256") or detail.get("checksum")
                digest = verify_glb(data, expected_sha)
                embedded_images = verify_embedded_texture_evidence(data)
                filename = f"{slug}.glb"
                (city_dir / filename).write_bytes(data)
                acquired.append({
                    "slug": slug,
                    "name": detail.get("name") or detail.get("title") or candidate.get("name"),
                    "dimensions_m": list(dims),
                    "file": f"{city}/{filename}",
                    "bytes": len(data),
                    "sha256": digest,
                    "embedded_image_count": embedded_images,
                    "license": detail.get("license"),
                    "source_url": detail.get("url") or f"https://3dassets.dev/assets/{slug}",
                    "cdn_url": url,
                    "stats": detail.get("stats"),
                    "status": detail.get("status"),
                    "geometry_visual_review": "pending",
                    "unity_import_status": "not-imported",
                })
                seen.add(slug)
                print(f"ACQUIRED COMPLETE BUILDING {city}/{filename} ({len(data)} bytes; dimensions={dims})")
            except Exception as exc:
                failures.append({"city": city, "slug": slug, "error": str(exc)})
                print(f"REJECTED {city}/{slug}: {exc}")
        manifest["cities"][city] = acquired
        if not acquired:
            print(f"NO QUALIFYING COMPLETE BUILDING ACQUIRED for {city}")
    manifest["failures"] = failures
    manifest["total_models"] = sum(len(v) for v in manifest["cities"].values())
    (OUT / "acquisition-manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    print(f"Acquired {manifest['total_models']} full-building GLB files across {len(manifest['cities'])} cities")
    if manifest["total_models"] == 0:
        raise SystemExit("No qualifying full-building models acquired; failing rather than reporting success")
    shortfalls = {
        city: len(models) for city, models in manifest["cities"].items()
        if len(models) < PER_CITY
    }
    if shortfalls:
        raise SystemExit(
            f"Incomplete full-building acquisition: each city requires {PER_CITY} "
            f"unique candidates; acquired counts: {shortfalls}. "
            "Partial binaries and rejection evidence remain available for review."
        )

if __name__ == "__main__":
    main()
