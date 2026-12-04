# UCENO Poly Haven discovery findings

**Snapshot:** 2026-12-04  
**Source:** Poly Haven public model catalogue  
**Repository workflow:** UCENO CI run 242, workflow run ID `47418841362`  
**Scope:** discovery and classification only; not asset approval or Unity acceptance

## Verified catalogue result

The live catalogue query returned **522 model records**. The refined classifier emitted **114 candidate records** after requiring role evidence from model titles and category context, and excluding broad description-only matches.

| Classification | Records |
|---|---:|
| Interior furniture / fixtures | 52 |
| Vegetation | 28 |
| Terrain / rocks / landforms | 25 |
| Landmarks / sculptures | 6 |
| Street furniture | 2 |
| Transport / industrial | 1 |
| Residential buildings | 0 |
| Commercial buildings | 0 |
| Civic / cultural buildings | 0 |

The building screen found **zero whole-building candidates** in the 114 classified records. One modular facade candidate was explicitly rejected; 113 records were not in a building category. This is not a statement that Poly Haven has no useful assets; it means this catalogue scan did not surface whole buildings that meet UCENO's title/category screen.

## Possible city-theme matches

These are metadata matches, not exclusive assignments or accepted city content.

| City | Possible matches |
|---|---:|
| VerdantReach | 19 |
| SaffronDunes | 11 |
| SolsticeBay | 7 |
| OriginPlains | 1 |
| NexusDelta | 0 |
| AuroraHeights | 0 |
| MonsoonHarbour | 0 |
| EclipseCentral | 0 |
| AtlasFrontier | 0 |

The matching logic deliberately uses model titles and explicit tags for city themes; generic description/category wording is excluded to reduce false city matches.

## Engineering decision

- Keep Poly Haven in the acquisition pipeline for suitable vegetation, terrain, props, sculptures, and selected interior assets.
- **Do not count Poly Haven candidates toward the 108 missing complete-building prefabs.**
- Do not infer that the 114 candidate records are downloaded, source-verified, visually approved, imported, or usable in a city scene.
- Continue the whole-building acquisition search against the other already identified sources, including Tevy and 3DAssets.dev, and require complete model files, explicit CC0/commercial-use evidence, hashes, technical review, human art/city-fit review, and Unity import before advancing any manifest state.
- Keep the nine-city release gate red until the required genuine prefabs, manifests, district scenes, performance evidence, and Addressables publication are verified.

## Validation

In workflow run `47418841362`, the `polyhaven-discovery` job completed successfully: Python compilation, the discovery unit tests, live catalogue query, and candidate-report artifact upload all passed. The separate web build/smoke-test job was still running when this finding was recorded. Android shell compilation was skipped by the workflow's explicit authorization gate.

This document records discovery evidence only. It does not authorize an APK build, Unity import claim, production deployment, or release-gate change.
