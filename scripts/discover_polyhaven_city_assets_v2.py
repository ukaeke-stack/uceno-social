#!/usr/bin/env python3
"""Discover and rank Poly Haven CC0 model candidates for UCENO's nine cities.

This is a discovery report only. It does not download, import, assign, or approve
assets. A candidate still requires licence/source verification, visual review,
Unity import, material/texture checks, colliders, LOD validation and city fit.
"""
from __future__ import annotations

import json
import re
import urllib.request
from collections import defaultdict
from pathlib import Path

API = "https://api.polyhaven.com"
OUT = Path("artifacts/polyhaven-city-discovery/candidates.json")
USER_AGENT = "UCENO-Virtual-World-AssetDiscovery/2.0 (+https://github.com/ukaeke-stack/uceno-social)"

ROLE_TERMS = {
    "residential": ("house", "apartment", "residential", "villa", "townhouse", "cabin"),
    "commercial": ("shop", "store", "market", "mall", "office building", "restaurant", "cafe", "storefront"),
    "civic_cultural": ("museum", "library", "school", "gallery", "civic centre", "civic center", "theatre", "theater", "temple"),
    "transport_industrial": ("station", "terminal", "airport", "factory", "warehouse", "bridge", "harbour", "harbor"),
    "landmark": ("monument", "statue", "tower", "observatory", "pavilion", "sculpture", "fountain"),
    "street_furniture": ("streetlight", "lamp post", "bus stop", "bollard", "litter bin", "trash can", "bench"),
    "vegetation": ("tree", "plant", "bush", "grass", "flower", "palm"),
    "terrain": ("rock", "cliff", "boulder", "sand", "terrain", "mountain"),
    "recreation": ("playground", "stadium", "swimming pool", "park", "amusement"),
    "interior": ("sofa", "chair", "table", "bed", "kitchen", "cabinet", "desk"),
}
CITY_THEMES = {
    "SolsticeBay": ("coastal", "waterfront", "marina", "beach", "port"),
    "VerdantReach": ("forest", "garden", "botanical", "rural", "eco"),
    "NexusDelta": ("technology", "transit", "research", "laboratory", "data centre", "data center"),
    "AuroraHeights": ("mountain", "alpine", "observatory", "highland", "ski"),
    "SaffronDunes": ("desert", "souq", "oasis", "sandstone", "dune"),
    "MonsoonHarbour": ("harbour", "harbor", "tropical", "dock", "monsoon"),
    "EclipseCentral": ("downtown", "skyscraper", "metro", "city centre", "city center"),
    "OriginPlains": ("farm", "agriculture", "village", "grassland", "ranch"),
    "AtlasFrontier": ("mining", "frontier", "quarry", "energy", "logistics"),
}
WHOLE_BUILDING_TITLE_TERMS = (
    "apartment building", "residential building", "office building", "building",
    "house", "apartment", "tower", "office", "hotel", "campus", "terminal",
    "factory", "warehouse", "school", "hospital", "library", "museum", "market",
    "mosque", "church", "villa", "arena", "station", "resort", "lodge",
    "civic centre", "civic center", "theatre", "theater",
)
BUILDING_PART_TITLE_TERMS = (
    "modular", "facade", "façade", "panel", "module", "kit", "component",
    "section", "wall", "door", "window", "roof", "stair", "fence", "canopy",
    "shopfront", "shop front", "fire escape", "staging tower",
)


def fetch_json(path: str):
    request = urllib.request.Request(
        API + path, headers={"User-Agent": USER_AGENT, "Accept": "application/json"}
    )
    with urllib.request.urlopen(request, timeout=60) as response:
        return json.loads(response.read().decode("utf-8"))


def normalize(value: object) -> str:
    return re.sub(r"[_-]+", " ", str(value or "").lower())


def searchable_text(asset: dict) -> str:
    """Retain a full searchable string for diagnostics; not sole role evidence."""
    tags = asset.get("tags") or []
    if not isinstance(tags, list):
        tags = []
    return normalize(" ".join(
        [str(asset.get("name") or ""), str(asset.get("description") or ""),
         str(asset.get("category") or ""), " ".join(map(str, tags))]
    ))


def hits(text: str, terms: tuple[str, ...]) -> list[str]:
    return [term for term in terms if re.search(r"(?<!\w)" + re.escape(term) + r"(?!\w)", text)]


def classify_roles(asset: dict) -> dict[str, list[str]]:
    """Assign functional roles only from model title plus validated category context.

    Catalogue tags/descriptions often contain incidental terms (e.g. "bench" on a
    bench vice or "school" on a school desk); they are not sufficient role evidence.
    """
    title = normalize(asset.get("name"))
    category = normalize(asset.get("category"))
    architecture_building = (
        "architecture/buildings" in category
        or category.startswith("architecture/buildings/")
    )
    furniture = category.startswith("furniture/")
    nature = category.startswith("nature/")
    result: dict[str, list[str]] = {}

    for role, terms in ROLE_TERMS.items():
        evidence = hits(title, terms)
        if not evidence:
            continue
        if role in {"residential", "commercial", "civic_cultural"}:
            if not architecture_building:
                continue
            if building_screen(asset) != "candidate-needs-dimensions-visual-and-unity-import-review":
                continue
        elif role == "transport_industrial":
            if not (
                category.startswith("transport/")
                or category.startswith("industrial & infrastructure/")
                or any(term in title for term in (
                    "station", "terminal", "airport", "factory", "warehouse",
                    "bridge", "harbour", "harbor",
                ))
            ):
                continue
        elif role == "street_furniture":
            if any(term in title for term in ("vice", "clamp", "workbench", "picnic table")):
                continue
            explicit_street_item = any(term in title for term in (
                "streetlight", "lamp post", "bus stop", "bollard",
                "litter bin", "trash can",
            ))
            if not (explicit_street_item or (furniture and category.startswith("furniture/seating/") and "bench" in title)):
                continue
        elif role == "vegetation":
            if not (nature or any(term in title for term in ("tree", "plant", "bush", "grass", "flower", "palm"))):
                continue
        elif role == "terrain":
            if not (nature or any(term in title for term in ("rock", "cliff", "boulder", "sand", "terrain", "mountain"))):
                continue
        elif role == "recreation":
            if not (
                category.startswith("leisure/sports/")
                or category.startswith("recreation/")
                or any(term in title for term in ("playground", "stadium", "swimming pool", "park", "amusement"))
            ):
                continue
        elif role == "interior":
            if not furniture:
                continue
        result[role] = evidence
    return result


def classify_city_themes(asset: dict) -> dict[str, list[str]]:
    """Use title and explicit tags only; descriptions/categories create false city matches."""
    tags = asset.get("tags") or []
    if not isinstance(tags, list):
        tags = []
    evidence = normalize(" ".join([str(asset.get("name") or ""), *map(str, tags)]))
    return {
        city: matched for city, terms in CITY_THEMES.items()
        if (matched := hits(evidence, terms))
    }

def building_screen(asset: dict) -> str:
    """Screen likely whole-building models without treating a catalogue hit as approval."""
    title = re.sub(r"[_-]+", " ", str(asset.get("name") or "").lower())
    categories = asset.get("categories") or []
    if isinstance(categories, str):
        categories = [categories]
    categories = [str(value) for value in categories]
    categories.append(str(asset.get("category") or ""))
    category_text = re.sub(r"[_-]+", " ", " ".join(categories).lower())
    if hits(title, BUILDING_PART_TITLE_TERMS):
        return "reject-component-or-modular-title"
    if not any(term in category_text for term in ("architecture", "buildings")):
        return "not-building-category"
    if not hits(title, WHOLE_BUILDING_TITLE_TERMS):
        return "not-whole-building-title"
    return "candidate-needs-dimensions-visual-and-unity-import-review"


def summarize_city_coverage(rows: list[dict]) -> dict:
    """Count possible city matches by role; matches are not exclusive assignments."""
    coverage = {
        city: {
            "candidate_count": 0,
            "roles": {role: 0 for role in ROLE_TERMS},
            "unverified_whole_building_screen_candidates": 0,
        }
        for city in CITY_THEMES
    }
    for row in rows:
        for city in (row.get("possible_city_theme_matches") or {}):
            if city not in coverage:
                continue
            coverage[city]["candidate_count"] += 1
            for role in (row.get("roles") or {}):
                if role in coverage[city]["roles"]:
                    coverage[city]["roles"][role] += 1
            if row.get("building_screen") == "candidate-needs-dimensions-visual-and-unity-import-review":
                coverage[city]["unverified_whole_building_screen_candidates"] += 1
    return coverage


def main():
    models = fetch_json("/assets?type=models")
    if not isinstance(models, dict):
        raise ValueError("Poly Haven model catalogue response was not an object")

    rows = []
    role_counts = defaultdict(int)
    building_screen_counts = defaultdict(int)
    for asset_id, asset in models.items():
        if not isinstance(asset, dict):
            continue
        roles = classify_roles(asset)
        if not roles:
            continue
        themes = classify_city_themes(asset)
        screen = building_screen(asset)
        building_screen_counts[screen] += 1
        row = {
            "id": asset_id,
            "name": asset.get("name"),
            "category": asset.get("category"),
            "polycount": asset.get("polycount"),
            "has_lods": bool(asset.get("lods", False)),
            "roles": roles,
            "possible_city_theme_matches": themes,
            "classification_evidence": "model title/category/tags only; descriptions excluded",
            "building_screen": screen,
            "source_url": f"https://polyhaven.com/a/{asset_id}",
            "licence": "CC0 1.0 (verify current asset page before use)",
            "status": "candidate_only_not_approved",
        }
        rows.append(row)
        for role in roles:
            role_counts[role] += 1

    rows.sort(key=lambda item: (
        -len(item["roles"]), not item["has_lods"],
        item["polycount"] if isinstance(item["polycount"], int) else 10**12,
        item["id"],
    ))
    city_coverage = summarize_city_coverage(rows)
    cities_without_candidates = sorted(
        city for city, data in city_coverage.items() if data["candidate_count"] == 0
    )
    cities_without_whole_building_candidates = sorted(
        city for city, data in city_coverage.items()
        if data["unverified_whole_building_screen_candidates"] == 0
    )
    OUT.parent.mkdir(parents=True, exist_ok=True)
    report = {
        "schema_version": 2,
        "source": "Poly Haven public model catalogue",
        "source_url": "https://polyhaven.com",
        "licence_policy": "Poly Haven assets are CC0; verify the selected asset record and preserve source/hash evidence before downloading",
        "api_usage_notice": "If UCENO surfaces the live Poly Haven API in-product, display a clear Poly Haven credit; downloaded CC0 assets do not require attribution.",
        "city_count": len(CITY_THEMES),
        "catalogue_model_count": len(models),
        "candidate_count": len(rows),
        "candidate_counts_by_role": dict(sorted(role_counts.items())),
        "candidate_coverage_by_city": city_coverage,
        "coverage_gaps": {
            "cities_without_any_candidates": cities_without_candidates,
            "cities_without_whole_building_candidates": cities_without_whole_building_candidates,
            "city_candidate_coverage_complete": not cities_without_candidates,
            "whole_building_candidate_coverage_complete": not cities_without_whole_building_candidates,
        },
        "building_screen_counts": dict(sorted(building_screen_counts.items())),
        "unverified_whole_building_screen_count": building_screen_counts["candidate-needs-dimensions-visual-and-unity-import-review"],
        "candidates": rows,
        "release_gate": {
            "approved_assets": 0,
            "imported_prefabs": 0,
            "source_manifests": 0,
            "unverified_whole_building_screen_candidates": building_screen_counts["candidate-needs-dimensions-visual-and-unity-import-review"],
            "unity_import_verified": False,
            "visual_review_complete": False,
            "city_candidate_coverage_complete": not cities_without_candidates,
            "whole_building_candidate_coverage_complete": not cities_without_whole_building_candidates,
            "blocked_cities": cities_without_whole_building_candidates,
            "note": "Discovery does not satisfy the city prefab or imported-art release gate; missing whole-building candidates are explicit blockers, not inferred coverage.",
        },
    }
    OUT.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(json.dumps({k: v for k, v in report.items() if k != "candidates"}, indent=2))
    print(f"Candidate report written to {OUT}")


if __name__ == "__main__":
    main()
