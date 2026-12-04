# Work Plan 9 — City Architecture Acquisition Gap Analysis

**Status:** Active; source acquisition incomplete  
**Baseline:** Latest inspected coordinator ledger and acquisition artifact review dated 2026-11-29; repository main includes the asset-manifest validation integration merged as commit `7d1e6a9` on 2026-12-03.  
**Scope:** Nine-city imported-art gate and the full ten-city UCENO world vision. This document does not reduce scope or convert source candidates into approved assets.

## 1. Evidence baseline

The inspected acquisition evidence records 34 source-model candidates across nine city themes:

- 24 Tevy CC0 candidates, each represented by three LOD GLBs (72 binaries).
- 10 3DAssets.dev CC0 candidates (10 GLBs).
- 26/34 models have embedded textures; 8/34 are textureless and remain blocked from source-quality review.
- The binary/provenance audit reported zero binary/provenance errors, but that does not establish visual suitability, Unity import, prefab creation or city acceptance.
- The nine-city imported-art gate remained failed with 117 missing/invalid records: nine city source manifests and 108 configured prefab files (12 per city).
- No candidate is counted as an imported prefab or approved city asset.

The 3DAssets.dev candidates are unevenly distributed and the 8 textureless files must not be promoted. All 34 candidates remain subject to human visual review and Unity import.

## 2. Per-city source-candidate coverage

The table below uses the latest combined candidate counts in the inspected artifact review. The target of 12 is an acquisition planning threshold only; candidates may be rejected after technical and art review.

| City | Current candidates | Planning gap to 12 | Acquisition priority |
|---|---:|---:|---|
| SaffronDunes | 1 | 11 | Critical |
| EclipseCentral | 2 | 10 | Critical |
| SolsticeBay | 3 | 9 | Critical |
| AuroraHeights | 3 | 9 | Critical |
| MonsoonHarbour | 3 | 9 | Critical |
| OriginPlains | 3 | 9 | Critical |
| VerdantReach | 4 | 8 | High |
| NexusDelta | 4 | 8 | High |
| AtlasFrontier | 11 | 1 | Maintain / validate |

**Important:** the 74-candidate aggregate gap is not a promise that 74 downloads will produce 74 acceptable assets. Candidate rejection, duplication, missing textures, insufficient LODs, unsuitable geometry, weak city fit or unclear rights can increase the required discovery volume. The actual imported-prefab deficit remains 108 until genuine prefab files exist and pass the Unity gate.

## 3. Acquisition work order

1. **SaffronDunes and EclipseCentral:** highest discovery deficit; prioritize city-specific full buildings and landmarks with documented commercial-use rights.
2. **SolsticeBay, AuroraHeights, MonsoonHarbour and OriginPlains:** broaden candidate coverage; avoid repeatedly returning the same generic modern-office assets.
3. **VerdantReach and NexusDelta:** fill residential, civic, research/technology and district-specific architecture gaps.
4. **AtlasFrontier:** verify the 11 existing candidates for uniqueness, texture completeness, LODs and city fit before sourcing more; do not count rejected or duplicate models.
5. **All cities:** preserve distinct city silhouettes, architectural language and material palettes. Reusable props are acceptable, but a shared generic building set must not erase city identity.

## 4. Required source intake record

Every newly acquired model must be tracked separately through these stages:

`discovered -> source_verified -> downloaded_verified -> technical_review_passed -> art_review_approved -> unity_imported -> prefab_approved`

For each source candidate capture:

- Provider, exact source page, provider asset ID and creator when available.
- Exact licence identifier/version, licence URL, commercial-use permission and attribution obligation.
- City and district rationale; canonical asset role; explicit whole-building versus component classification.
- Original filename, format, byte size and SHA-256.
- Real-world dimensions/scale, geometry and mesh structure, UVs, material slots, texture presence/resolution and dependency completeness.
- LOD inventory and evidence that each LOD belongs to the same source model.
- Human visual-review result, reviewer, date and rejection reason where applicable.
- Local source path and successful manifest validation after download.

A search result, catalogue listing, empty folder, generated manifest, checksum, or downloaded GLB is not a prefab. A model with missing embedded/external textures, incomplete dependencies or unverifiable licence evidence must remain blocked or be rejected.

## 5. Validation and release controls

- Use the repository's canonical schema and `scripts/validate_uceno_asset_manifests.py` for manifest validation.
- For `downloaded_verified` and later states, run the validator with the correct source root so it verifies that the actual binary exists, is a regular file beneath that root, and matches recorded byte count and SHA-256.
- Keep source acquisition and Unity-import release gates separate.
- Do not create placeholder manifests, prefabs, scenes, visual approvals or performance measurements.
- Do not weaken licence, texture, geometry, LOD, realism or city-fit criteria to meet numeric targets.
- Do not publish Addressables until real imported content, visual sign-off, dependency closure and build verification pass.
- No production migration, production deployment, payment activation, escrow activation or APK build is authorized by this work plan.

## 6. Unity pilot dependency

The SolsticeBay import-only pilot remains the first controlled Unity production proof. It requires valid Unity Editor access and a licensed workstation/runner capable of importing the real candidate, checking materials, scale, pivots, colliders, LODs and mobile suitability, creating a genuine prefab, and recording logs and visual evidence.

Until that prerequisite is available, cloud/phone work can advance acquisition research, provenance, manifests, automated checks and documentation. It cannot honestly mark Unity import, visual inspection, prefab approval, scene assembly or Android performance acceptance complete.

## 7. Definition of done

Work Plan 9 is not complete until:

1. The configured 108 real city prefab files and nine complete city source manifests exist and pass the strict imported-art gate.
2. All included source models have verified commercial-use rights and traceable provenance.
3. Each asset has passed technical intake, human visual review and Unity import.
4. The 36 district scenes are genuinely authored and reviewed, with required landmarks, public realm, transport, buildings and usable interiors.
5. City-specific visual identity and performance are accepted.
6. Versioned Addressables delivery passes dependency, integrity, download, cache, retry and rollback checks.

The nine-city gate is an intermediate milestone. The product remains ten distinct cities, with Meridian Prime and the additional city briefs preserved in the full roadmap.
