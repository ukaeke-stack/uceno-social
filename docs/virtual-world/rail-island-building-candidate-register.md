# Rail Island whole-building candidate register

**Inventory:** `assets/virtual-world/intake/rail-island-whole-building-candidates.json`  
**Provider:** Rail Island Factory  
**Licence evidence:** Rail Island building catalogue, where each listed model row includes its licence designation  
**Disposition:** candidate-only; not imported or approved

## Registered candidates

Nine standalone building candidates are recorded with individual model-page URLs and catalogue-reported geometry and dimensions:

- Hospital
- Art Deco Tower
- Glass Office Tower
- Brick Apartment Tower
- Village Modern House
- Commercial Office House
- Market Block
- Station Building
- Village Cottage

The provider's building catalogue lists these records as CC0 and publishes triangle counts, vertex counts, material counts, file sizes and dimensions. These values are provider-reported and have not been independently measured in Blender or Unity.

## Controls and limitations

- Every record remains `candidate`, `unassigned` and `not_reviewed`.
- No GLB has been downloaded or checksum-verified by this change.
- No candidate is counted toward the 108-prefab requirement.
- No model has passed visual style, interior completeness, material, scale, collision, LOD, Unity import or city-fit review.
- The catalogue's CC0 field is source evidence, not a substitute for checking the individual model page and retained licence evidence before production use.
- CI validates candidate metadata and provider identity only; it does not prove the model is visually suitable or technically importable.

## Next gate

Fetch each pinned model file into a quarantined review location, calculate SHA-256 and byte size, inspect GLB structure and dependencies, then perform licensed Unity import and visual review. Only approved imported prefabs with stable GUIDs and scene evidence can reduce the city prefab deficit.
