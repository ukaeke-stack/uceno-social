# Tevy whole-building candidate register

**Inventory:** `assets/virtual-world/intake/tevy-whole-building-candidates.json`  
**Provider:** Tevy  
**Licence filter:** CC0 1.0 (provider-declared; asset-level review remains required)  
**Disposition:** 12 candidate records; none downloaded, visually approved, city-assigned, Unity-imported or counted as a prefab.

## Current indexed candidates

The following values are copied from the pinned repository inventory and remain provider-reported, not independently measured. Every entry currently has a versioned LOD0 GLB URL in the consolidated index. The manual download workflow can place one selected file in quarantine; it does not approve or import it.

| Candidate | Published triangles | Reported dimensions (m) | LODs | Pinned source page |
|---|---:|---:|---:|---|
| Adobe House | 16,215 | 17.10 × 4.51 × 7.90 | 3 | https://tevy.dev/models/adobe-house |
| Pencil Building | 25,028 | 8.24 × 36.45 × 13.81 | 3 | https://tevy.dev/models/pencil-building |
| Hospital Building | 54,078 | 54.00 × 32.34 × 38.50 | 3 | https://tevy.dev/models/hospital-building |
| Office Tower | 55,936 | 46.60 × 70.90 × 29.30 | 3 | https://tevy.dev/models/office-tower |
| Factory Hall | 58,580 | 25.30 × 12.40 × 46.35 | 3 | https://tevy.dev/models/factory-hall |
| White Village Church | 3,492 | 25.30 × 30.30 × 12.00 | 3 | https://tevy.dev/models/village-church |
| Two-Storey Wooden House | 10,098 | 10.76 × 11.65 × 11.61 | 3 | https://tevy.dev/models/village-house |
| Supermarket Building | 13,304 | 30.54 × 5.16 × 21.93 | 3 | https://tevy.dev/models/supermarket-shell |
| Apartment Block | 53,690 | 30.24 × 22.32 × 17.30 | 3 | https://tevy.dev/models/apartment-block |
| School Building | 17,178 | 42.60 × 10.13 × 24.34 | 3 | https://tevy.dev/models/school-building |
| Lighthouse | 19,140 | 25.03 × 29.67 × 17.11 | 3 | https://tevy.dev/models/lighthouse |
| Timber-Framed House | 20,308 | 13.10 × 10.44 × 7.48 | 3 | https://tevy.dev/models/timber-frame-house |

## Intake controls and limits

- The source inventory declares CC0-1.0 and pins the model page, version and LOD0 download URL for each record. Confirm the licence against the selected asset and preserve evidence before production use.
- All 12 candidates remain `candidate`, `unassigned` and `not_reviewed`. Catalogue metadata and a successful download do not establish completeness, visual quality, city fit, usable interiors or legal approval.
- The quarantined downloader enforces HTTPS/provider allowlisting, same-host redirects, a size cap, SHA-256, GLB structural checks and atomic asset/manifest promotion. Its manifest explicitly leaves visual review, licence review, Unity import and prefab approval false.
- The consolidated index currently contains 21 candidates: 12 Tevy and 9 Rail Island. Only the 12 Tevy entries currently expose pinned `download_url` fields; the nine Rail Island entries are not yet downloadable through this workflow.
- The latest whole-building intake workflow passing validates repository-side policy/tests only. No candidate-download workflow run or quarantine artifact was found during the 2026-12-09 coordinator inspection.
- None of these candidates counts toward the 108 distinct imported-prefab requirement until all applicable licence, technical, human visual, Unity import, stable prefab identity and scene evidence gates pass.

## Next gate

Run the manual quarantine download workflow for one exact Tevy candidate, inspect the retained GLB and provenance manifest, and record the actual SHA-256, bytes, GLB structural findings and any rejection reason. Then perform independent visual/licence review and licensed Unity import. Keep the remaining candidates unassigned until their city-specific fit is reviewed. Do not create placeholder prefabs or manifests.
