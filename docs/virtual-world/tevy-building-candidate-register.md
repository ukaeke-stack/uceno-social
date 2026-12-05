# Tevy whole-building candidate register

**Inventory:** `assets/virtual-world/intake/tevy-whole-building-candidates.json`  
**Provider:** Tevy  
**Licence filter:** CC0 1.0  
**Disposition:** candidate-only; not imported or approved

## Why these records are present

The provider's model catalogue states that its models are CC0 glTF assets with LODs. Individual model pages below identify CC0 1.0, model dimensions, triangle counts, file sizes, and available LODs. The inventory preserves those published technical figures as provider-reported metadata; they have not been independently measured in Unity.

| Candidate | Provider page | Published geometry |
|---|---|---|
| Adobe House | https://tevy.dev/models/adobe-house | 16,215 triangles; 3 LODs |
| Pencil Building | https://tevy.dev/models/pencil-building | 25,028 triangles; 3 LODs |
| Hospital Building | https://tevy.dev/models/hospital-building | 54,078 triangles; 3 LODs |
| Office Tower | https://tevy.dev/models/office-tower | 55,936 triangles; 3 LODs |
| Factory Hall | https://tevy.dev/models/factory-hall | 58,580 triangles; 3 LODs |
| White Village Church | https://tevy.dev/models/village-church | 3,492 triangles; 3 LODs |
| Two-Storey Wooden House | https://tevy.dev/models/village-house | 10,098 triangles; 3 LODs |
| Supermarket Building | https://tevy.dev/models/supermarket-shell | 13,304 triangles; 3 LODs |

## Controls

- The inventory records eight source candidates, not eight approved assets.
- Each entry has an explicit model page and CC0 1.0 evidence page.
- City assignment is deliberately `unassigned`; no candidate has passed visual city-fit review.
- No GLB has been downloaded or checksum-verified in this change.
- Provider-reported triangles, file sizes, LOD counts and dimensions are not Unity measurements.
- No candidate counts toward the 108-prefab requirement until the asset is downloaded, technically inspected, visually approved, imported, and converted into the required prefab with stable GUID and scene evidence.
- The CI intake validator checks candidate metadata and prevents component/furniture false positives. It does not establish visual quality or legal provenance beyond the linked evidence.

## Next gate

Download and checksum the pinned source versions, inspect each GLB's geometry/material/texture dependencies, then conduct licensed Unity import and visual review. Reject any candidate that proves to be a facade component, incomplete shell, unsuitable scale, or poor fit. Do not fill city quotas with unsuitable assets.
