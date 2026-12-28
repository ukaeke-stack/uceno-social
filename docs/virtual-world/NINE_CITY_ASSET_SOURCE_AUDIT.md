# Nine-city imported art source audit

**Audit date:** 2026-11-15  
**Target branch:** `feature/uceno-unity-foundation`  
**Status:** research shortlist only — no candidate pack is recorded as acquired, imported, or visually accepted.

## Release requirements

The nine non-Meridian cities require 108 distinct imported prefabs (12 per city), nine city-specific HDRIs, nine complete provenance manifests, and 36 additive district scenes. Each imported model must pass the existing Unity Editor release gate: real mesh geometry, textured materials, at least three authored LOD levels, correct collision/interactable setup where applicable, a redistributable licence, and city-specific visual review.

A source page or a downloadable archive is not proof of acquisition, import, licence compliance, or Unity acceptance. Keep those states separate in future asset records.

## Candidate source assessment

| Source | Evidence available | Fit for UCENO | Decision |
|---|---|---|---|
| [OpenHDRI](https://openhdri.org/) | CC0 real-world HDRI captures | Useful for environment lighting/reflections; does not provide 3D city architecture | Shortlist for nine distinct sky environments; inspect resolution, panorama projection, and visual match before import |
| [ambientCG](https://ambientcg.com/) | CC0 PBR materials and HDRIs | Useful for surface materials and some environment lighting; not a source of complete city buildings | Shortlist for city-specific PBR surface libraries and supplementary HDRIs |
| [Devall Modular Urban Building Kit Vol. 1](https://devallassets.itch.io/modular-urban-building-kit-vol-1-17-game-ready-pieces) | Listing describes 17 modular pieces, GLB/FBX/OBJ and Blender source, CC0; 44–3,388 triangles per piece and under 10K triangles for the whole set | Licence is compatible in principle, but the stated geometry budget is too small to treat this pack as the photorealistic hero architecture for UCENO | Reject as a primary realism pack; consider only for distant/background or prototype use after visual inspection |
| [Greanapple Cityscape Kit v1](https://greanapple.itch.io/cityscape-kit) | Listing describes 12 game-ready pieces, 1024px PBR textures, three authored LOD levels, and a royalty-free commercial-game licence; files may not be redistributed as-is | Better stated PBR/LOD fit, but paid and not CC0/CC-BY/CC-BY-SA; the current Unity gate would reject its licence string | Do not import under the current gate. Any use requires licence review and an explicit, tested allowlist policy for embedded game assets |
| [3DAssets.dev realistic buildings](https://3dassets.dev/assets?category=buildings&style=realistic) | Catalogue claims free commercial-use GLB models | Potentially useful breadth, but each model's actual source licence, provenance, texture quality, LODs, collision and geometry must be checked individually | Research only; do not accept based on catalogue-level claims |
| [Sketchfab](https://sketchfab.com/) | Large model catalogue with per-model licence terms | Potential source for distinctive landmarks and architecture, but licence and redistribution rights vary by model | Use only individually verified CC0/CC-BY/CC-BY-SA assets, with source-page evidence preserved |

## Exclusions and safeguards

- Do not use low-poly or flat-colour city kits as substitutes for the requested detailed, realistic city environments.
- Do not treat an asset's "commercial use" wording as permission to redistribute source files or bundle them into an app. Read the actual licence and redistribution restrictions.
- Do not mix packs with visibly incompatible scale, materials, texel density, geometry quality, or art direction merely to reach 12 prefabs.
- Do not duplicate the same hero architecture or landmark across cities to satisfy the 108-prefab count. The existing release gate also checks cross-city asset fingerprints.
- Keep original source archives, licence text, creator attribution, exact source URLs, import settings, and content hashes alongside each accepted pack.
- For CC-BY, include the required attribution in the shipped credits. For CC-BY-SA, review share-alike obligations before use in the commercial project.

## City-specific art direction to preserve

- **Solstice Bay:** tropical waterfront, marinas, terraced coastal architecture.
- **Verdant Reach:** vertical forests, green towers, elevated planted corridors.
- **Nexus Delta:** river-island research campus, advanced technology architecture.
- **Aurora Heights:** alpine terraces, mountain stations and contour-following structures.
- **Saffron Dunes:** desert megastructures, solar canopies and oasis courtyards.
- **Monsoon Harbour:** canals, maritime buildings and flood-resilient elevated streets.
- **Eclipse Central:** entertainment superblocks, illuminated towers and nightlife venues.
- **Origin Plains:** education and agritech campuses, gardens and spacious civic districts.
- **Atlas Frontier:** industrial architecture, freight terminals, rail infrastructure and logistics hubs.

## Acceptance sequence

1. Select the exact source model and capture its source-page licence evidence.
2. Verify redistribution rights for a packaged mobile game; reject ambiguous terms.
3. Download and preserve the original archive and licence text.
4. Import into Unity; inspect scale, mesh, materials, UVs, normals and texture maps.
5. Create and inspect at least three authored LOD levels; verify collision and interaction requirements.
6. Place the prefab in its assigned city's asset folder and add its exact provenance record.
7. Run the Unity imported-city-art gate, then inspect the actual prefab and scene in Unity.
8. Only then mark the asset accepted. A green source-contract workflow alone does not prove visual quality.

## Current status

The PR inventory previously audited contains no files under `Assets/UCENO/Cities/`, only one general HDRI, and no imported city-specific prefab sets or nine-city source manifests. This register does not change that inventory. All nine city art packs, nine city HDRIs, Unity imports/LODs and scene visual acceptance remain outstanding.


## Second sourcing pass — 2026-11-15

This pass widened the search beyond the initial Poly Haven-oriented shortlist. It adds leads, not accepted art:

| Lead | Public listing evidence | Appropriate use | Decision / caveat |
|---|---|---|---|
| [Poly Haven](https://polyhaven.com/) | Its library describes hyperreal 3D models, HDRIs and photoscanned PBR textures, all CC0 | First-choice source to inspect for hero props, natural assets, PBR surfaces and HDRIs | Query the actual catalogue by asset; do not assume it contains nine complete city kits or 108 suitable buildings |
| [Grab3D — City Block](https://grab3d.com/models/buildings/city-block-filler/) | CC0 listing; 20,642 triangles, 2K PBR maps, downloadable GLB/FBX/BLEND/OBJ | Possible mid-distance street filler or mixed-use block | Listing labels it stylized; not a photoreal hero building. Verify the downloaded archive and actual LODs; the listing alone does not prove two LODs |
| [Grab3D — Skyscraper](https://grab3d.com/models/buildings/skyscraper/) | CC0 listing; 22,928 triangles, 2K textures, GLB/FBX/BLEND/OBJ | Possible skyline silhouette / distant tower | Stylized art direction; not sufficient as a hero asset and no two-LOD proof on the listing |
| [3DAssets.dev — realistic buildings](https://3dassets.dev/assets?category=buildings&style=realistic) | Catalogue claims 1,418 self-contained realistic GLB models under 25 MB, free commercial use | Candidate pool for screening distinct architecture and landmarks | Catalogue-wide statement is not model-level provenance. Every selected asset needs an individual licence/source record and geometry/material/LOD inspection |
| [FPS Buildings Environment Kit](https://github.com/petroulacl/fps-buildings-env-kit) | Repository describes Kenney modular buildings, Quaternius vegetation, Poly Haven HDRIs and ambientCG PBR textures as CC0 | Possible source bundle for low-priority background props and surfaces | Mostly modular/stylized kit assets; do not use as the primary realistic city architecture. Verify original source licences and each file before reuse |
| [ModKit modular building kit](https://github.com/JaronKBragg7337/asset-pack-ue-threejs-blender-unity) | Repository describes 38 CC0 modular building/prop pieces in FBX/GLB/Blend | Architectural kitbash parts for original buildings | Procedural/modular parts are not finished detailed city buildings; use only as components if visual quality is acceptable |

### Sourcing decision

1. Prioritize individual high-quality Poly Haven models and PBR materials where catalogue inspection confirms the needed subject and quality. Its CC0 terms are the cleanest licensing baseline for embedded assets.
2. Screen 3DAssets.dev model-by-model for realistic architecture, but do not bulk-import on the strength of its catalogue claim.
3. Treat Grab3D city block/skyscraper as supporting assets only unless Unity inspection demonstrates they meet the intended visual tier.
4. Keep low-poly and modular CC0 kits out of the hero-architecture count. They may support distant silhouettes, utility props or hidden structural components, but cannot be counted as finished city-specific hero prefabs.
5. For each of the nine HDRIs, require an actual downloaded panorama with recorded source URL, licence, dimensions, projection and hash. A search result or generic HDRI is not a city-specific environment asset.

### Evidence boundary

No source archive was downloaded or imported by this audit. No asset is promoted to acquired, imported, LOD-complete or visually accepted. The next real delivery step is to obtain the actual model files and licence evidence, then run Unity import and visual inspection against the existing release gate. If a source cannot supply suitable assets under compatible terms, the correct action is to commission/create that asset—not lower the realism requirement or count a placeholder.


## Third sourcing pass — public-domain city packs screened

Additional catalogue pages were inspected on 2026-11-15:

| Candidate | Licence and technical facts shown by listing | Assessment |
|---|---|---|
| [3DAssets.dev — Voxel City Districts](https://3dassets.dev/packs/voxel-city-districts) | CC0; 171 GLB files, 4.2 MB total, 86,304 triangles; shared voxel palette | Reject for the realism target. The pack is explicitly voxel/cubic, not detailed photoreal architecture. It may be useful for a separate low-detail prototype only; do not count toward the 108 accepted city prefabs. |
| [3DAssets.dev catalogue](https://3dassets.dev/) | Catalogue states CC0 and GLB delivery with embedded textures | Useful discovery index, but each asset must still be inspected for geometry, material quality, scale, UVs, LODs and visual fit. Catalogue-wide claims do not establish that a specific model meets UCENO's gate. |
| [Grab3D — City Block](https://grab3d.com/models/buildings/city-block-filler/) | CC0; full model listed at 20,642 triangles with 2K textures; light version 10,800 triangles | Could be a supporting mid-distance street block after visual inspection. It is described as a lightweight cozy/stylized kit, so it is not accepted as a hero building. |
| [Grab3D — Skyscraper](https://grab3d.com/models/buildings/skyscraper/) | CC0; 22,928 triangles, 2K base-colour/roughness/metallic/normal maps; light version 11,464 triangles | Potential skyline silhouette only. Stylized design and listing do not establish two genuine Unity LOD levels; do not count as accepted hero architecture. |
| [Community Core Stack — City 01](https://github.com/lucrybpin/unity-community-core-city-01) | Repository claims CC0 and a Unity city built from Kenney assets | Candidate for evaluating workflow and background city assembly, not proof of photoreal quality. Inspect source pack composition and actual Unity scene before any reuse. |
| [FPS Buildings Environment Kit](https://github.com/petroulacl/fps-buildings-env-kit) | Repository describes CC0 Kenney modular buildings, Quaternius stylized vegetation, four Poly Haven HDRIs and ambientCG PBR ground textures | Useful supporting environment source; stylized modular buildings/vegetation cannot be promoted as the requested hero architecture. |

### Important correction to the sourcing strategy

A large number of CC0 files is not equivalent to a realistic city asset library. Several apparently attractive "free city" packs are voxel, low-poly, stylized or modular. Those may help populate distant backgrounds, but they do not meet the user's stated requirement for convincing detailed city architecture and photoreal-looking environments. The asset gate must remain strict.

### HDRI acquisition plan

Poly Haven and ambientCG remain preferred CC0 sources for environment lighting. The nine HDRIs must be chosen by each city's actual environment, not assigned arbitrarily:
- Solstice Bay — bright tropical coastal daylight / humid atmosphere.
- Verdant Reach — soft daylight with lush green canopy context.
- Nexus Delta — modern urban daylight / controlled research-campus lighting.
- Aurora Heights — high-altitude clear sky and mountain atmosphere.
- Saffron Dunes — desert sun, warm horizon and clear arid sky.
- Monsoon Harbour — overcast tropical maritime sky / wet-weather option.
- Eclipse Central — urban dusk or night city illumination.
- Origin Plains — open-sky daylight with green rural/campus context.
- Atlas Frontier — industrial daylight / overcast logistics-yard context.

For each HDRI, record the exact asset ID, source page, licence evidence, file format, projection, pixel dimensions, download hash and Unity import settings. HDRIs provide lighting/reflections/background; they do not replace modeled city skylines or scene geometry.

### Acquisition status

This screening added no downloaded files to the repository. No source archive has been imported, and no candidate is accepted. The current nine-city art gate remains the authority for acceptance; the asset list must not be padded with low-detail models to make the counts appear complete.


## Fourth sourcing pass — exact Poly Haven architecture inventory

The official Poly Haven architecture category was inspected rather than relying on the overall model count. It currently lists **14 architecture assets**, including only three entries categorized as facades/modules. This is a much smaller architecture pool than the overall 522-model catalogue suggests.

Exact candidate models relevant to the existing city pipeline:

| Asset | Listing facts | Potential UCENO use | Import risk |
|---|---|---|---|
| [Modular Urban Apartments Facade](https://polyhaven.com/a/modular_urban_apartments_facade) | CC0; 118K triangles; 51.5m wide; 147 parts; download package listed at 663.38 MB | Meridian-style contemporary residential facade modules; could support Verdant Reach or Origin Plains only if the architecture is adapted and not simply duplicated | Very large source package. Needs selective map/resolution reduction, mesh partitioning, LOD generation and mobile profiling. One model does not satisfy a 12-prefab city pack. |
| [Modular Factory Facade](https://polyhaven.com/a/modular_factory_facade) | CC0; 175K triangles; 53.3m wide; 26.9 px/cm; download package listed at 900.83 MB | Atlas Frontier industrial district; possibly Monsoon Harbour service/port buildings after art review | Extremely large package. Must be selectively processed and LOD'd; not a ready-to-ship mobile asset. |
| [Modular Fort 01](https://polyhaven.com/a/modular_fort_01) | CC0; 28K triangles; 71.4m wide; download package listed at 646.68 MB | Possible heritage landmark or fortified civic feature only if a city brief requires it | Architecture style is colonial/fortification and does not fit most city identities. Heavy source archive; use only if visual direction explicitly supports it. |

The official category also includes small architectural components such as chainlink fencing, fire escapes, doors, shutters and gates. Those can become supporting props, but they are not substitutes for complete high-rise, waterfront, alpine, desert, research-campus or entertainment-district buildings.

### Revised acquisition strategy

- Use Poly Haven as a high-quality source for selected hero props, modular facade source geometry, materials and lighting—not as the sole provider of nine complete city architecture libraries.
- Download source archives only after assigning a specific city and prefab role. Large 600–900 MB archives must not be imported wholesale into the Android project.
- Create a processing stage outside the runtime build: retain original source files and provenance, extract only required components/maps, generate optimized meshes and multiple LODs, compress textures for Android, and record resulting hashes.
- Keep original source archive size separate from installed Addressables bundle size. The runtime package should contain only optimized deliverables.
- Build remaining distinctive landmarks and complete city silhouettes from a combination of individually licensed source assets and purpose-built authored models. Do not stretch a facade kit into nine different architectural identities by simple recolouring.
- The official Poly Haven API may be used for development-time catalogue metadata. The assets themselves are CC0, but live API use in a shipped product carries a separate visible attribution requirement. Do not make the game depend on the live API at runtime; ship versioned, locally manifested asset bundles instead.

### Status remains unchanged

These exact catalogue entries have not been downloaded, imported or visually accepted in Unity. They are acquisition candidates only. The existing release gate remains mandatory, including LODs, textured materials, collision/interactable validation, unique city assignment and Android profiling.



## Fifth sourcing pass — catalogue-level realism claim checked against actual listings

The 3DAssets.dev realistic-buildings catalogue was opened and its actual first-page entries inspected on 2026-11-15. This materially narrows the earlier shortlist assessment.

- The page advertises 1,418 realistic building/architecture GLBs under 25 MB and commercial use, but the visible entries are largely small kit components (chapel wall/door/roof modules, floor tiles, stage components and gallery walls) with listed geometry commonly around 120–2,700 triangles.
- Therefore, the catalogue count is not evidence of 1,418 complete, detailed city buildings. Its search index may still help find selected assets, but it cannot be treated as the principal source for the nine city architecture libraries.
- A model's low triangle count is not automatically a defect for a small prop, but a 100–2,000-triangle wall module cannot be counted as a detailed high-rise, waterfront tower, research campus building or city landmark.
- [Kenney City Kit 2.1](https://kenney.nl/assets/city-kit) and [Kenney Modular Buildings](https://kenney.nl/assets/modular-buildings) are CC0 and available in standard 3D formats, but their documented low-poly style makes them unsuitable for the required hero architecture. They remain excluded from the 108-prefab hero count.
- [Quaternius Downtown City MegaKit](https://quaternius.itch.io/downtown-city-megakit) offers 300+ modular pieces and CC0 terms, but its modular city-kit format is not proof of photorealism or the required city-specific architectural identity. It may be assessed for distant/background massing only, not accepted as hero art.
- [Grab3D City Block](https://grab3d.com/models/buildings/city-block-filler/) is a usable CC0 supporting candidate with 2K PBR maps and a listed 20,642-triangle full version, but the source describes it as lightweight/stylized. It remains background/supporting art only unless direct Unity review proves otherwise.

### Updated sourcing priority

1. **Primary realistic geometry:** individually selected Poly Haven architecture/props where suitable, supplemented by individually licensed realistic building models from sources whose model-level provenance and redistribution terms can be verified.
2. **Purpose-built hero assets:** commission or author missing signature buildings and landmarks for each city rather than trying to manufacture nine architectural identities by recolouring generic low-poly kits.
3. **Supporting environment:** CC0 modular kits may be used for distant silhouettes, road furniture, hidden structural parts and non-hero props only when the visual style is compatible.
4. **HDRIs and PBR:** acquire nine distinct, city-matched panoramas and material sets as separate deliverables; do not count lighting assets as modeled city content.

### Next acquisition batch — strict evidence required

The next batch should be a small pilot, not a bulk import: select one candidate hero building and one environment/prop for each of two contrasting cities (for example, Atlas Frontier industrial and Solstice Bay waterfront). For every candidate, capture the original source URL, creator, exact licence text, redistribution rights, archive hash, dimensions, triangle count, texture maps/resolution and whether real LOD source meshes exist. Import only after this evidence is complete. Reject the pilot if either city looks like a recoloured copy of the other or if the assets fail mobile LOD/texture budgets.

### Evidence boundary

This fifth pass is catalogue inspection and sourcing policy only. No model files or HDRIs were downloaded, no Unity imports were made, and no city prefab is accepted. The nine city packs, nine HDRIs, 36 district scenes and visual/runtime acceptance remain outstanding. The release gate must not be weakened to turn catalogue entries into a false completion count.


## Sixth sourcing pass — individual CC0 and CC-BY building candidates

A further pass inspected individual downloadable models rather than relying only on catalogue totals. These are still candidates, not imported or accepted assets.

| Candidate | Listing evidence | Potential city role | Decision |
|---|---|---|---|
| [Grab3D Modern House](https://grab3d.com/models/buildings/modern-house/) | CC0; 20,376 triangles; 2K textures; GLB/FBX; 1.4 MB GLB | Solstice Bay low-rise waterfront residential or Origin Plains housing, subject to style fit | Candidate supporting/low-rise building. The listing calls it lightweight/cozy; do not count as a hero tower or landmark. |
| [Grab3D Colonial House](https://grab3d.com/models/buildings/colonial-house/) | CC0; 39,867 triangles; 2K textures; 2.9 MB GLB | Heritage/low-rise district only where the city's architectural brief supports it | Candidate only; colonial style is not a universal fit and needs direct preview. |
| [Grab3D Adobe House](https://grab3d.com/models/buildings/adobe-house/) | CC0; 17,758 triangles; 2K textures; 1.2 MB GLB | Saffron Dunes low-rise oasis/residential cluster | Candidate for a supporting low-rise asset; does not satisfy desert megastructure/hero architecture. |
| [Grab3D Mansion](https://grab3d.com/models/buildings/mansion/) | CC0; 37,922 triangles; 4K textures; light version 20,785 triangles | Possible Origin Plains estate/civic compound | Candidate only; architecture and 4K texture cost require inspection and mobile profiling. |
| [Innerscene Four-storey Apartment Block](https://www.innerscene.com/tools/library/3d-parts/four-storey-apartment-block-331e1924) | CC0; 16.8 MB GLB; real-world dimensions and materials stated | Residential district building for a city where its design fits | Stronger candidate for Unity import inspection, but source page does not prove LODs, collider setup, or Android suitability. |
| [Innerscene Three-storey Office Building](https://www.innerscene.com/tools/library/3d-parts/three-storey-office-building-16b33ce5) | CC0; 13 MB GLB; real-world dimensions and materials stated | Origin Plains campus or Nexus Delta supporting office building | Candidate for import inspection; no listing proof of LODs or mobile budget. |
| [Sketchfab — Modular Russian Panel House](https://sketchfab.com/3d-models/modular-russian-panel-house-7bef9b27b4c54a03b64e2f395fef3d7f) | CC BY; 28.6K triangles; 2K textures; modular building and separate components | Residential background architecture if style matches | Licence is compatible in principle only if attribution and derivative obligations are recorded. Inspect the actual downloadable archive and confirm the exact licence at acquisition. |
| [Sketchfab — Realistic Building](https://sketchfab.com/3d-models/realistic-building-bcd30b0c7aef41c98b204d2a5d622cce) | Creator description claims 4K/2K PBR maps and game-ready optimized mesh; page displays Free Standard licence | Potential Asian-architecture street scene candidate | **Do not import under the current gate.** Free Standard is not the same as CC0/CC-BY/CC-BY-SA and redistribution rights need legal review plus an explicit gate policy change. |
| [Monuments open-source building models](https://github.com/bilol-makhmudov/monuments) | GLB models of real historic buildings under CC BY-SA 4.0 | Distinctive civic/heritage landmarks, potentially where a city's brief calls for them | **Hold for licence review.** Share-alike applies to derivatives; do not mix into the main game asset pack until legal review confirms acceptable treatment. |

### Pilot selection refinement

For the first two-city pilot, use the following candidates for inspection rather than claiming them as selected final art:
- **Solstice Bay:** inspect the Modern House as a low-rise residential support asset; separately source a convincing waterfront tower, marina structures and coastal landmark.
- **Atlas Frontier:** inspect Poly Haven Modular Factory Facade as an industrial source, but do not import its nearly 901 MB source archive wholesale; extract only required modules and generate optimized LODs. A separate logistics terminal/rail landmark still needs to be sourced or authored.

This deliberately leaves both cities short of their required 12 accepted prefabs. The missing assets must be filled with appropriate architecture, not duplicate houses or props.

### Acquisition rule

Before any candidate is marked acquired, record a downloadable archive URL, retrieval date, file hash, licence file or exact licence statement, creator, model dimensions, triangle count, texture inventory/resolution, source LOD availability and import target. If a candidate is available only as a viewer preview, it is not acquired. After import, run the Unity gate and inspect the actual model and LOD transitions on Android.

### Evidence boundary

This pass identifies specific model pages and licence/technical claims; it does not establish that any archive has been downloaded. No asset was imported or visually accepted. City-specific HDRIs, 108 accepted prefabs, 36 district scenes, animation import/retargeting and runtime acceptance remain outstanding.


## Seventh sourcing pass — city-matched HDRI candidate matrix

The official Poly Haven HDRI catalogue was inspected on 2026-11-15. Its current filters expose relevant environment classes including Coast & Water, Desert & Arid, Industrial, Mountains & Hills, Parks & Gardens, Streets & Town, plus time-of-day and weather filters. Poly Haven states that its HDRIs, models and textures are CC0 and usable commercially. This makes it a low-licensing-risk candidate source, but the panorama still has to be downloaded and inspected for each city. See the official [HDRI catalogue](https://polyhaven.com/hdris) and [licence](https://polyhaven.com/license).

| City | Catalogue category/filter target | Candidate HDRI lead | Acceptance purpose |
|---|---|---|---|
| Solstice Bay | Coast & Water; outdoor; sunrise/sunset | Alkantstrand Breakwater Beach; Small Harbour Sunset | Coastal horizon, water reflection and warm waterfront lighting; verify whether the panorama has enough open sky and no mismatched real-world structures |
| Verdant Reach | Parks & Gardens / Forest & Woodland; daylight | Suburban Garden; Sunny Rose Garden | Soft daylight and vegetation ambience; HDRI is only lighting/background, not a substitute for the city's vertical gardens |
| Nexus Delta | Streets & Town; clear daylight | Modern Buildings; Modern Buildings 2 | Contemporary glass/concrete reflections and urban daylight; compare against the campus architecture |
| Aurora Heights | Mountains & Hills; clear daylight | Alps Field; Lilienstein | Mountain atmosphere and high-altitude sky; confirm visible terrain does not conflict with the modeled skyline |
| Saffron Dunes | Desert & Arid; clear/sunset | Valley of Desolation; Goegap Road | Arid horizon and warm desert illumination; reject if vegetation or terrain is inconsistent with the oasis setting |
| Monsoon Harbour | Coast & Water; overcast | Durban Pier Dawn; Salt Rock Beach Cloudy | Cloudy maritime light; verify the selected capture actually supports wet-season mood without implying rain effects that are not rendered |
| Eclipse Central | Streets & Town; dusk/night; artificial/mixed light | Modern Evening Street; Rogland Clear Night | Nighttime city ambience; verify exposure and lighting balance, then use authored city lights for the actual skyline |
| Origin Plains | Fields & Countryside / Parks & Gardens; daylight | Grasslands Sunset; Suburban Garden | Open, green campus/countryside ambience; ensure horizon composition suits a garden-city environment |
| Atlas Frontier | Industrial; overcast/sunset | Overcast Industrial Courtyard; Industrial Sunset (Pure Sky) | Industrial daylight or sunset reflection environment; do not treat the panorama as the industrial terminal geometry |

These are **shortlist leads**, not a final nine-HDRI selection. The names are surfaced by the official catalogue, but their individual asset pages, downloadable file sizes, panorama dimensions, projection, exposure and Unity import behavior have not yet been validated in this repository. Avoid assuming that a matching category guarantees a good 360-degree environment.

### HDRI import and runtime acceptance checklist

For each selected city panorama:
1. Open its exact Poly Haven asset page and record the immutable asset ID, author and source URL.
2. Confirm CC0 status from the official licence and preserve the source metadata.
3. Download the HDR/EXR panorama and record SHA-256, file size, pixel dimensions and projection.
4. Inspect the full 360-degree image for horizon seams, exposure, unwanted landmarks, clipped highlights and city-direction mismatch.
5. Import as an HDR cubemap/environment texture in Unity; verify color space, mipmaps, compression and lighting/reflection use.
6. Generate the required optimized runtime representation; keep the high-resolution source outside the Android runtime bundle unless profiling justifies it.
7. Test the panorama with the actual city scene and authored sky/lighting, then record Android memory and GPU impact.
8. Add the exact file to the city's source manifest only after visual acceptance.

### Runtime distinction

A single HDRI is not the city's sky system, skyline, weather simulation or lighting design. It supplies an environment capture for image-based lighting/reflections and possibly a background. Each city still needs its own authored sky, atmospheric conditions, geometry, local lights and time/weather behavior. A beautiful HDRI cannot be counted as a completed city scene.

### Evidence boundary

No HDRI was downloaded or imported during this pass. The PR still contains one general HDRI and no nine-city asset folders. The matrix does not satisfy the nine-HDRI requirement. All nine panoramas remain to be acquired, processed, imported and visually/runtime accepted.


## 2026-11-30 — inspected architecture acquisition artifact

The latest PR #38 acquisition run [46391503005](https://github.com/ukaeke-stack/uceno-social/actions/runs/46391503005) uploaded source artifact [15364818435](https://github.com/ukaeke-stack/uceno-social/actions/runs/46391503005/artifacts/15364818435). Archive size: 52,417,160 bytes. SHA-256: cdee3108662c3e86b7e18da0ca40bf3e295516323a35abcb7705b6e4b1c2a684.

### Binary and provenance audit

| Measure | Result |
|---|---:|
| Tevy source models | 24 |
| Tevy LOD binaries | 72 (LOD0/1/2 across 24 models) |
| Tevy textured LOD0 models | 24 |
| 3DAssets.dev source models | 10 |
| 3DAssets.dev models with embedded textures | 2 |
| Total source models with valid binary/provenance audit records | 34 |
| Total models with embedded texture evidence | 26 |
| Textureless 3DAssets.dev models | 8 |

The audit report has no binary/provenance errors, but its status is blocked_texture_evidence because eight models lack embedded texture evidence. The workflow therefore failed as intended. The eight textureless records are one AuroraHeights Hanok model and seven AtlasFrontier industrial/agriculture models. Keep them out of the import queue until actual source textures are recovered or the models are replaced.

### Distribution by city

| City | Tevy models | 3DAssets.dev models | Raw source models | Texture-qualified models |
|---|---:|---:|---:|---:|
| SolsticeBay | 2 | 1 | 3 | 3 |
| VerdantReach | 4 | 0 | 4 | 4 |
| NexusDelta | 4 | 0 | 4 | 4 |
| AuroraHeights | 2 | 1 | 3 | 2 |
| SaffronDunes | 1 | 0 | 1 | 1 |
| MonsoonHarbour | 2 | 1 | 3 | 3 |
| EclipseCentral | 2 | 0 | 2 | 2 |
| OriginPlains | 3 | 0 | 3 | 3 |
| AtlasFrontier | 4 | 7 | 11 | 4 |
| **Total** | **24** | **10** | **34** | **26** |

The Tevy manifest records CC0-1.0 source pages; 3DAssets.dev records CC0 1.0 licence metadata. This is provenance evidence, not visual acceptance or proof of city identity. The 3DAssets.dev batch has no three-level authored LOD evidence in this artifact. The 24 Tevy models have three LOD binaries each, but those still require Unity import and visual/performance review.

### Release gate

- The nine-city imported-art gate [46391502934](https://github.com/ukaeke-stack/uceno-social/actions/runs/46391502934) failed. The release requirement remains 108 unique imported prefabs, nine complete source manifests, nine city-specific HDRIs and 36 additive district scenes.
- Acquisition run [46391503005](https://github.com/ukaeke-stack/uceno-social/actions/runs/46391503005) failed provider-coverage and texture-evidence checks. The artifact preserves partial acquisition evidence; it is not a completed city pack.
- No GLB in this archive has a recorded Unity import or geometry visual-review approval. The acquisition manifest explicitly leaves unity_import_status as not-imported and geometry visual review as pending for 3DAssets.dev models.
- The 24 Tevy models are the strongest current import-pilot candidates because their LOD0 files contain embedded textures and the source manifest pins their hashes. Select one only after checking exact city fit and confirming the licence record; then use the guarded import-only workflow when Unity licensing and authorization are available.

**Status remains blocked.** These are 34 acquired source models, not 34 accepted prefabs. No city source manifests or prefab files are created by this report. The missing 117 source-art records remain missing; do not fill them with generated placeholders, duplicated models or unreviewed catalogue assets.


## 2026-12-04 — re-audit of acquisition run 47110954651

The acquisition run completed with **failure**, but uploaded artifact [15722198439](https://github.com/ukaeke-stack/uceno-social/actions/runs/47110954651/artifacts/15722198439) was recovered and inspected. The archive contains 56,058,951 bytes. The quality-audit JSON reports no binary/provenance errors and explicitly limits its scope to binary and provenance integrity, not visual or Unity acceptance.

### Recovered source evidence

| City | Tevy GLBs | Innerscene GLBs | 3DAssets.dev GLBs | Total source GLBs |
|---|---:|---:|---:|---:|
| SolsticeBay | 2 | 1 | 1 | 4 |
| VerdantReach | 4 | 0 | 0 | 4 |
| NexusDelta | 4 | 2 | 0 | 6 |
| AuroraHeights | 2 | 0 | 0 | 2 |
| SaffronDunes | 1 | 0 | 0 | 1 |
| MonsoonHarbour | 2 | 0 | 1 | 3 |
| EclipseCentral | 2 | 0 | 0 | 2 |
| OriginPlains | 3 | 0 | 0 | 3 |
| AtlasFrontier | 4 | 0 | 0 | 4 |
| **Total** | **24** | **3** | **2** | **29** |

The audit records embedded, material-referenced textures for all 24 Tevy LOD0 models, all three Innerscene models and both 3DAssets.dev models. Tevy supplies LOD0/1/2 files for its 24 models. The three Innerscene source records declare CC0 and include pinned SHA-256 and page/dimension evidence. The two 3DAssets.dev manifest records declare CC0 1.0 and include source URLs, dimensions, hashes and texture counts.

### Why acquisition still failed

- The Tevy manifest has 24 source models, not the 108 imported prefabs required by the release contract.
- Innerscene's live acquisition step stopped because it requires 12 unique verified building candidates per city; its observed per-city acquired counts were 1–4 (SaffronDunes 1, AuroraHeights 2, MonsoonHarbour 2, EclipseCentral 2, SolsticeBay 2, OriginPlains 3, VerdantReach 4, AtlasFrontier 4, NexusDelta 4).
- The 3D Valley run reported no qualifying candidates for several city searches; discovery output is not acquisition evidence.
- The 3DAssets.dev acquisition manifest contains two successful models. Eight other candidates were rejected for lacking an embedded image referenced by a material texture.

### Evidence boundary and status

All 29 recovered GLBs are **source-acquired / binary-audited only**. The manifest explicitly leaves visual review pending and Unity import not performed where those fields are present. This does not prove that every model is a complete, correctly oriented, city-relevant building; dimensions and mesh metadata still need human geometry review. No accepted Unity prefabs, city source manifests, HDRI set, additive district scenes, Unity scene export, Addressables publication or Android verification were produced by this run.

The nine-city imported-art gate [47110965811](https://github.com/ukaeke-stack/uceno-social/actions/runs/47110965811) failed. Its validator output reports missing per-city source manifests and configured prefab files. Keep the 108-prefab, nine-manifest, city-specific HDRI and 36-district-scene requirements unchanged. Do not promote these 29 source GLBs to imported/approved status.

### Next acquisition checkpoint

1. Visually inspect the 29 source GLBs for complete-building geometry, scale, axis/orientation, city-theme fit, material quality and duplicate/near-duplicate content.
2. Expand source coverage by city with provider-diverse searches and exact source-page revalidation; preserve the 12-unique-candidate-per-city threshold rather than lowering it.
3. Add a separate review/import queue that consumes only explicitly approved source records. Unity Editor import remains blocked pending licensed workstation/editor access and must be verified independently.


## 2026-12-04 manual coordinator checkpoint — dimension-axis contract

The provider metadata contract was checked before changing the city dimension filter:

- The 3DAssets.dev OpenAPI Asset.stats schema defines `sizeMeters` as an array of exactly three numbers, but does not label the axes or state their ordering. The public REST API guide likewise does not define the array order. See [3DAssets.dev REST API](https://3dassets.dev/docs/api) and [OpenAPI schema](https://3dassets.dev/api/v1/openapi.json).
- The Khronos glTF 2.0 specification defines a right-handed coordinate system, +Y up, +Z forward, and metre units. That establishes the coordinate convention for a conforming GLB, but it does not prove that the provider's separate `stats.sizeMeters` tuple is serialized as [X, Y, Z], nor that any provider `boundingBox` metadata uses the same convention. See [glTF 2.0, Coordinate System and Units](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#coordinate-system-and-units).
- The current discovery/acquisition code assigns tuple element 1 to the height check. That assumption is not supported by the provider's published schema. A standards-based GLB coordinate system alone is insufficient evidence for the metadata tuple's ordering.

**Decision: do not change or relax the filter based on an unverified axis guess.** Until the provider documents the metadata ordering, treat provider-reported dimensions as non-authoritative for height/footprint acceptance. The next implementation should calculate world-space bounds from the actual GLB mesh positions after applying the full node transform hierarchy, then explicitly map the GLB +Y axis to vertical. The calculation must reject malformed accessors, unsupported compression/quantization paths, non-finite coordinates, invalid node transforms and empty geometry rather than silently falling back to provider metadata. Record both the raw provider tuple and independently computed X/Y/Z extents in the candidate audit.

### Current workflow evidence

At the inspected PR #38 head `7d14d2b65fafd341198e439428a035813c683b79`, all associated workflows had completed before this documentation update. World Gateway Tests, Activity Tests, World Gateway/Unity Client, city audit regression, content delivery, UBA handoff, gateway source contract, voice HUD, humanoid animation and home-interior source checks succeeded. The nine-city imported-art gate and city architecture discovery/acquisition workflow failed. The latter remains a source-coverage failure, not permission to weaken candidate acceptance. No acquisition workflow was active at inspection time.

No asset was promoted to visually accepted or Unity-imported. The 108-prefab, nine-manifest, nine-HDRI and 36-district-scene requirements remain unchanged.

## 2026-12-25 acquisition run 585 — verified source inventory update

The completed acquisition workflow run [585](https://github.com/ukaeke-stack/uceno-social/actions/runs/51814195322) retained artifact [17858609334](https://github.com/ukaeke-stack/uceno-social/actions/runs/51814195322), ZIP size 52,061,551 bytes, SHA-256 `1a530f8c1c294063280fddf2381fb82f73f9c167b070a0ef5374a727d03b80f4`. The artifact was downloaded and its archive digest independently matched GitHub's artifact digest.

The artifact contains:
- **24 Tevy source models**, with three separately pinned and checksum-verified LOD GLBs each (72 binaries). All 24 LOD0 files contain embedded images referenced by material textures.
- **1 3DAssets.dev source model**, with an embedded image referenced by a material texture. It is assigned to SolsticeBay and remains subject to city-fit review.
- **0 accepted Innerscene models**. Three downloaded candidates were rejected because their GLBs contained no embedded image referenced by a material texture.
- 3D Valley discovery did not add an accepted model.

The 24 Tevy candidates are distributed as follows:

| City | Tevy candidates |
|---|---:|
| SolsticeBay | 2 |
| VerdantReach | 4 |
| NexusDelta | 4 |
| AuroraHeights | 2 |
| SaffronDunes | 1 |
| MonsoonHarbour | 2 |
| EclipseCentral | 2 |
| OriginPlains | 3 |
| AtlasFrontier | 4 |
| **Total** | **24** |

The binary audit and strict discovery/acquisition unit-test step succeeded, but the workflow correctly ended in failure because the candidate inventory remains incomplete. The release requirement is still 12 unique verified candidates per city; no city reaches that threshold. The nine-city imported-art gate also remains failed, with the nine source manifests and 108 configured Unity prefab paths still missing.

### Additional provider screening — Mint

Mint's public catalogue advertises CC0 GLB building models, but the inspected [Apartment Block model page](https://mint.gg/free-3d-models/apartment-tower-block) reports a delivered bounding box of only 0.828 × 1.9 × 0.659 metres and explicitly describes the 1.9-metre model as set dressing rather than a survey-scale building. It is a skyline/set-dressing lead only, not evidence of a complete city-scale building. No Mint binary was downloaded or inspected in this checkpoint, so no Mint model is included in the acquired inventory. Provider catalogue claims and preview renders are not substitutes for binary inspection, scale validation, city-fit review or independent acceptance.

### Evidence boundary

The 25 source models recorded in this run are **binary/provenance-audited candidates only**. They have not been visually accepted, imported into Unity, converted into approved prefabs, assigned to production scenes or performance-tested on Android. Keep the 12-per-city discovery target and all existing 108-prefab, nine-manifest, HDRI, district-scene, visual-review and Unity-import gates unchanged. Do not create placeholders or promote these candidates automatically.

## 2026-12-27 provider screening — African Village House (Mint)

The Mint [African Village House model page](https://mint.gg/free-3d-models/african-village-house) was reviewed as a possible regional-style asset lead for rural or low-density districts. The publisher reports a CC0 1.0 dedication, one mesh, one material, three embedded textures, 18,806 triangles and a delivered GLB size of 2,163,956 bytes. The published dimensions are 1.88 × 1.34 × 1.42 metres (X × Y × Z).

**Disposition: not accepted as a city-scale building candidate.** The publisher explicitly characterizes the delivered 1.34-metre-tall shell as set dressing rather than a survey model. The page also reports two non-manifold edges. Uniform scaling could change its scene size but would not establish authentic building geometry, internal structure, walkable/occupiable interior, collision quality or district fit. It may be reconsidered only as a decorative village prop after binary inspection and project-specific visual review.

No GLB binary was downloaded in this screening step, no hash was recorded, and no asset manifest or acquisition count was changed. The publisher's CC0 claim is page-level evidence only; it is not a substitute for preserving the actual file, checking embedded texture references and recording provenance in the project's asset pipeline.

Source: [Mint — African Village House](https://mint.gg/free-3d-models/african-village-house), model facts and license statements as published on 2026-12-27. The asset remains excluded from all nine-city accepted source inventories.



## 2026-12-27 acquisition run 586 — artifact re-inspection

The completed run [52151768432](https://github.com/ukaeke-stack/uceno-social/actions/runs/52151768432), triggered from commit `89f417b50852aab41807a083218b7df725795d2c`, uploaded artifact [17993481235](https://github.com/ukaeke-stack/uceno-social/actions/runs/52151768432/artifacts/17993481235). The downloaded ZIP is 52,061,493 bytes; its SHA-256 `3511eae76a26db82117ecd18051755ace48cefe65088dfe8f80f1653c4e66a9a` matches GitHub's artifact digest.

### Recovered model evidence

The artifact contains 24 Tevy source models (72 LOD GLBs) and one 3DAssets.dev model record. The Tevy audit reports 24 textured LOD0 files. The 3DAssets.dev acquisition manifest contains one textured GLB for SolsticeBay:

- Model: [Cube House Wide — Greek Island Village and Harbour](https://3dassets.dev/assets/greek-island-village-and-harbour-cube-house-wide-6bc5d91a)
- GLB: 143,232 bytes; SHA-256 `37fec4c9a4c8004d6f02e6e2d5e81470658381c4a93dbcf27a387f033480ed33`
- Published licence metadata: CC0 1.0 Universal; this remains source-record evidence, not independent legal advice.
- Reported dimensions: 5.13 × 6.16 × 4.519 metres; 4,712 triangles; 14 meshes; 5 materials; 2 embedded images; four door/shutter animations.
- Binary re-inspection confirmed a GLB 2.0 container, 20 nodes, 14 meshes, 5 materials, 2 images and 4 animation clips. The material texture-reference and embedded-image checks passed in the pipeline audit.

**Disposition: acquired source candidate only; visual review and Unity import remain pending.** The Greek-island architectural style may not fit SolsticeBay's tropical waterfront direction. Its relatively small scale and 4,712-triangle geometry also require inspection in the actual scene before it can be considered a meaningful building asset. It has no authored LOD set in this artifact and cannot satisfy the three-LOD acceptance requirement by itself.

### Rejection and coverage evidence

The acquisition manifest records seven further 3DAssets.dev candidates rejected for missing embedded images referenced by material textures, one AuroraHeights Hanok candidate rejected for the same reason, and one Greek-themed candidate rejected for conflicting with MonsoonHarbour's city exclusions. The workflow's strict completion gate failed: the acquisition step obtained one GLB in SolsticeBay and zero in each other city. Discovery, binary audit and artifact preservation completed; release completeness did not.

The artifact audit reports 24 Tevy models and one 3DAssets.dev model, with no binary/provenance audit errors. This is an artifact-level inventory, not proof of 25 unique models across all historical runs; compare model slugs and hashes before aggregating runs. No model was promoted to visually accepted, Unity-imported or prefab status.

### Evidence boundary

The run's 12-candidates-per-city target remains unmet. The nine manifests, 108 imported prefabs, city-specific HDRIs, 36 district scenes, Unity visual review and Android performance gates remain unchanged. The workflow correctly failed rather than padding the inventory. No production asset manifest or Unity scene was modified by this run.


## 2026-12-27 Mint civic-building catalogue — scale rejection example

A further catalogue pass inspected Mint's [realistic public and civic buildings collection](https://mint.gg/free-3d-models/collection/public-and-civic-buildings/realistic). The publisher lists 126 realistic models, with GLB downloads and a CC0 1.0 claim. The visible catalogue includes useful subject categories such as hospitals, schools, terminals, stations, libraries and civic buildings. This is a discovery pool, not 126 qualified city-scale assets.

The [Airport Terminal Building model page](https://mint.gg/free-3d-models/airport-terminal-building) demonstrates why every entry needs individual dimension checks: despite the realistic label, 18,626 triangles, three textures and a 2.5 MB GLB, its published delivered bounds are only 1.91 × 0.602 × 1.15 metres. The publisher explicitly describes the delivered shell as set dressing rather than a survey model. It is therefore rejected as a full-scale terminal/building candidate. The publisher also reports two non-manifold edges caused by zero-area triangles.

**Decision:** do not bulk-acquire or bulk-accept Mint's collection based on its category, triangle count or CC0 claim. Continue model-by-model screening for delivered dimensions, actual mesh bounds, city fit, texture references, geometry integrity, LOD availability and Unity compatibility. No Mint binary was downloaded in this screening pass and no acquisition inventory was changed. The publisher's license statements remain source-page evidence pending project legal review.

Source evidence: Mint collection catalogue and individual Airport Terminal Building file-facts page, inspected 2026-12-27.


## 2026-12-27 acquisition run 587 — completed artifact audit

The next acquisition run [52152320343](https://github.com/ukaeke-stack/uceno-social/actions/runs/52152320343), triggered from commit `792b67d46bd3bcfae6d4ad97270be057f0da9946`, completed with **failure at the intended completeness gate**. Its artifact [17992493767](https://github.com/ukaeke-stack/uceno-social/actions/runs/52152320343/artifacts/17992493767) was downloaded. The ZIP is 52,061,493 bytes; SHA-256 `302f2511baf5d47772c65c1225d88b2f3794e235ff5031d5d23040382efc9ba9` matches the GitHub artifact digest.

### Binary/provenance audit

The artifact quality report has `audit_status=passed`, zero binary/provenance errors, and these totals:

| Provider | Source models | Valid models | Textured models | LOD binaries |
|---|---:|---:|---:|---:|
| Tevy | 24 | 24 | 24 | 72 |
| 3DAssets.dev | 1 | 1 | 1 | 1 |
| Innerscene | 0 | 0 | 0 | 0 |
| **Total** | **25** | **25** | **25** | **73** |

All 24 Tevy models have three separately hashed GLB LOD files. The one 3DAssets.dev model is the previously identified Cube House Wide (Greek Island Village and Harbour), assigned to SolsticeBay. Its binary audit again confirms 14 meshes/primitives, five referenced materials and two embedded images. No model in this artifact has passed Unity import or visual review.

### Per-city inventory in this run

| City | Tevy models | 3DAssets.dev models | Source models |
|---|---:|---:|---:|
| SolsticeBay | 2 | 1 | 3 |
| VerdantReach | 4 | 0 | 4 |
| NexusDelta | 4 | 0 | 4 |
| AuroraHeights | 2 | 0 | 2 |
| SaffronDunes | 1 | 0 | 1 |
| MonsoonHarbour | 2 | 0 | 2 |
| EclipseCentral | 2 | 0 | 2 |
| OriginPlains | 3 | 0 | 3 |
| AtlasFrontier | 4 | 0 | 4 |
| **Total** | **24** | **1** | **25** |

The 3DAssets.dev discovery process recorded 17,850 raw search results, 13 strict candidates and 17,837 rejections across the nine city searches. Only 10 candidate allocations were unique after cross-city/exclusion checks, and only one model was successfully acquired and passed the binary texture audit. The other eight candidate allocations did not become acquired assets. The Innerscene manifest contains zero accepted records and three texture-evidence failures. 3D Valley scanned five building results but yielded zero unique qualifying asset IDs.

The 3DAssets.dev acquisition manifest records nine failures: one AuroraHeights candidate without an embedded material-referenced image; one Greek-themed MonsoonHarbour candidate rejected by city exclusions; and seven AtlasFrontier candidates without embedded material-referenced images.

### What this means

The binary/provenance audit passing is not a city-art acceptance pass. The acquisition job failed because the 12-candidates-per-city target remains unmet. Tevy's 24 models are unevenly distributed, and the one 3DAssets.dev model is still only a source candidate. Do not aggregate counts from older runs as if they were unique current assets without cross-run slug/hash deduplication.

No production manifests, Unity prefabs, HDRIs or district scenes were created by this run. Keep all nine-city requirements unchanged: 108 distinct imported prefabs, nine source manifests, nine city-specific HDRIs, 36 additive district scenes, authored LOD validation, Unity visual review and Android performance acceptance.

Artifact inspection was performed locally against the downloaded ZIP. Its SHA-256 was independently computed and matched the GitHub artifact digest. The workflow's source-level binary/provenance audit passed; Unity Editor and runtime validation remain outside this evidence.


## 2026-12-27 acquisition workflow run 52162945162 — cross-run duplicate confirmation

The acquisition workflow run [52162945162](https://github.com/ukaeke-stack/uceno-social/actions/runs/52162945162), triggered from commit `a00f405c07f822f4ece18c983301492a68df0ea9`, completed with **failure at the intended completeness gate**. Its artifact [17996874944](https://github.com/ukaeke-stack/uceno-social/actions/runs/52162945162/artifacts/17996874944) is 52,061,495 bytes. The downloaded ZIP's independently computed SHA-256 is `ada4339fc7699f6b4ff82cbcc8c25c4b165161034ed04dbcc68406de6ec6f7be`, matching the GitHub artifact digest.

### Binary/provenance and cross-run comparison

The artifact quality report has `audit_status=passed`, zero binary/provenance errors, and the same totals as run 587:

| Provider | Source models | Valid models | Textured models | LOD binaries |
|---|---:|---:|---:|---:|
| Tevy | 24 | 24 | 24 | 72 |
| 3DAssets.dev | 1 | 1 | 1 | 1 |
| Innerscene | 0 | 0 | 0 | 0 |
| **Total** | **25** | **25** | **25** | **73** |

I downloaded both run 587 and run 588 artifacts and compared every GLB's SHA-256. All 73 binary hashes are identical across runs 587 and 588; there are **zero newly acquired unique binaries** in run 588. The Tevy source slugs and city allocations are also identical. The 3DAssets.dev candidate is the same Cube House Wide (Greek Island Village and Harbour) model assigned to SolsticeBay. Its published dimensions in the acquisition manifest are 5.13 × 6.16 × 4.519 metres; visual suitability remains pending. The independent artifact-level checks confirmed all 72 Tevy LOD hashes and the one 3DAssets.dev model hash against their manifests.

This is a repeat acquisition artifact, not an additional 25-model increment. Do not add this run's counts to run 587's inventory.

### Workflow result and evidence boundary

The strict discovery/filter tests and provider acquisition/audit steps completed successfully. The workflow failed only at the required completeness gate because the target of 12 candidates per city remains unmet. No asset passed Unity import or visual review as a result of this run. The nine source manifests, 108 imported prefabs, nine city-specific HDRIs, 36 additive district scenes, visual review and Android performance gates remain unchanged.

No production manifests, prefabs, HDRIs or district scenes were created. This run adds audit evidence only; it does not increase the accepted or unique asset inventory.


## 2026-12-27 acquisition workflow run 52163659734 — third exact duplicate audit

The acquisition workflow run [52163659734](https://github.com/ukaeke-stack/uceno-social/actions/runs/52163659734), triggered from the current PR #38 head `1a534f446782217377b4535d1bf2dcf3c71e9d75`, completed with **failure at the intended completeness gate**. Its retained artifact [17998345358](https://github.com/ukaeke-stack/uceno-social/actions/runs/52163659734/artifacts/17998345358) is 52,061,493 bytes. The downloaded ZIP's independently computed SHA-256 is `fc252cae4d8b77f78d7802c846ed1190e4183a1d57d4325671cec91232302f95`, matching GitHub's artifact digest.

### Independent inventory comparison

The artifact contains 73 GLB files: 72 Tevy LOD binaries across 24 source models and one 3DAssets.dev model. Every GLB was hashed locally. I re-downloaded run 587's artifact [17992493767](https://github.com/ukaeke-stack/uceno-social/actions/runs/52152320343/artifacts/17992493767) and compared the two complete GLB hash sets:

- Run 587: 73 files, 73 unique SHA-256 hashes.
- Run 592 / workflow run 52163659734: 73 files, 73 unique SHA-256 hashes.
- Hashes shared by both artifacts: **73**.
- Newly acquired unique binaries in run 592: **0**.
- Binaries present in run 587 but absent from run 592: **0**.

The 3DAssets.dev model remains the same Cube House Wide (Greek Island Village and Harbour), SHA-256 `37fec4c9a4c8004d6f02e6e2d5e81470658381c4a93dbcf27a387f033480ed33`. The Tevy source models, city allocations and all LOD binaries are unchanged. Do not count the repeated artifact as another 25-model increment.

### Provider outcomes and failure causes

- **Tevy:** 24 source models acquired (72 LOD binaries), but the per-city target remains unmet. Counts are SolsticeBay 2, VerdantReach 4, NexusDelta 4, AuroraHeights 2, SaffronDunes 1, MonsoonHarbour 2, EclipseCentral 2, OriginPlains 3 and AtlasFrontier 4.
- **3DAssets.dev:** 2,149–2,553 raw results in several city searches, but strict complete-building filtering produced zero candidates for five cities. Across all nine cities, only 13 strict allocations were found and only one model was acquired; that is the already-known SolsticeBay Cube House Wide.
- **Innerscene:** zero accepted models. Three downloaded candidates were rejected because their GLBs had no embedded image referenced by a material texture.
- **3D Valley:** zero qualifying candidates in all nine cities; 46 candidates were rejected across the city searches.

The provider steps and binary/provenance audit ran and preserved evidence. The workflow's strict final gate failed because source acquisition remains incomplete. This is a coverage failure, not a binary-integrity failure. Do not loosen the embedded-texture, complete-building, scale, licence, city-fit or uniqueness rules to convert these rejected candidates into accepted inventory.

### CI status at this checkpoint

On PR #38 head `1a534f446782217377b4535d1bf2dcf3c71e9d75`, the city asset audit regression, home interior source contract, content delivery checks, voice HUD source checks, world-entry gateway source contract, humanoid animation source contract, Unity build artifact handoff checks, World Gateway and Unity Client, World Gateway Tests, and World Gateway Activity Tests completed successfully. The nine-city imported-art release gate and acquisition workflow completed with failure as described above.

### Evidence boundary and next decision

This run adds **no new unique model binaries** and does not increase the source inventory. No candidate was promoted to visually accepted, Unity-imported or prefab status. No production manifests, Unity prefabs, HDRIs or district scenes were created. The 108-prefab, nine-manifest, nine-HDRI, 36-district-scene, visual-review and Android-performance requirements remain unchanged.

The repeated identical outputs establish that rerunning the current provider queries is not a useful acquisition strategy. The next sourcing increment must introduce genuinely new provider coverage or materially different discovery inputs, while keeping exact cross-run slug/hash deduplication in the inventory accounting. Do not rerun unchanged searches merely to produce another artifact.


## 2026-12-28 Mint realistic-architecture catalogue — model-level scale screening

A broader Mint catalogue route was inspected after the earlier African Village House and Airport Terminal checks. The current Mint realistic architectural buildings/facades page advertises **443 realistic entries out of 525 total**, downloadable as GLB, with 18,270–19,992 triangles and a CC0 1.0 claim. This is a useful discovery index, but its category-level counts and labels are not acceptance evidence. The catalogue says each model page exposes its own dimensions, textures and file facts.

Four individual model pages were checked against the acquisition pipeline's existing minimums (5 m vertical extent and 4 m minimum footprint):

| Model | Published GLB bounds (X × Y × Z) | Published technical facts | Screening result |
|---|---:|---|---|
| [City Hall Building](https://mint.gg/free-3d-models/city-hall-building) | 1.89 × 1.87 × 1.11 m | 18,760 triangles, 1 mesh, 1 material, 3 embedded textures, 3.2 MB, CC0 1.0 | Reject as a full-scale building candidate; 1.87 m high and 1.11 m depth are below the current scale floor. |
| [Ancient Stone Temple](https://mint.gg/free-3d-models/ancient-stone-temple) | 1.93 × 1.73 × 1.90 m | 18,790 triangles, 1 mesh, 1 material, 3 embedded textures, 2.9 MB, CC0 1.0 | Reject as a city-building candidate; below scale minimum, and the page explicitly describes the delivered shell as set dressing rather than a survey model. |
| [Cyberpunk City Building](https://mint.gg/free-3d-models/cyberpunk-city-building) | 0.56 × 1.90 × 0.554 m | 19,616 triangles, 1 mesh, 1 material, 3 embedded textures, 2.5 MB, CC0 1.0 | Reject; narrow miniature footprint and 1.90 m height fail the building-scale and 35 m EclipseCentral tower requirements. |
| [Factory Complex Diorama](https://mint.gg/free-3d-models/factory-complex-diorama) | 1.70 × 1.15 × 1.89 m | 19,630 triangles, 1 mesh, 1 material, 3 embedded textures, 2.8 MB, CC0 1.0 | Reject as full-scale AtlasFrontier industrial architecture; the page describes a small diorama and the delivered bounds fail the scale minimum. |

The earlier Mint [Airport Terminal Building](https://mint.gg/free-3d-models/airport-terminal-building) check also remains rejected: its published delivered height is 0.602 m. These samples show that a realistic style label, approximately 19K triangles, embedded textures and a CC0 page claim do not establish a full-scale building. Uniformly scaling a miniature does not create missing architectural detail, floor structure, interiors, or authored LODs.

### Provider decision

- Keep Mint on the **free catalogue screening** shortlist only. Its catalogue breadth justifies targeted page-level screening, but the four checked examples are not qualified full-building candidates.
- Do not bulk-download or count the 443 catalogue entries. Continue to require individual dimensions, embedded material texture evidence, city theme fit, source identity, exact binary hashes and three authored LOD levels before any asset can enter the accepted inventory.
- Mint's developer documentation distinguishes free no-account CC0 catalogue downloads from Modeler generation. Modeler generation/revision requires paid Credits (Low tier reserves up to 2,000 Credits). Paid generation is not used or authorized for this project; no credits were purchased or spent.
- No Mint GLB binary was downloaded in this screening pass. No candidate, source manifest, prefab, HDRI or district scene was added or promoted.

Sources inspected on 2026-12-28: [Mint realistic architecture catalogue](https://mint.gg/free-3d-models/collection/architectural-buildings-and-facades/realistic), the four individual model pages linked above, and [Mint Modeler API documentation](https://docs.mint.gg/developers/modeler). The provider's CC0 and model-fact statements are recorded as publisher evidence; they are not independent legal verification.

### Acquisition pipeline implications

The existing discovery and acquisition scripts are specific to 3DAssets.dev; Tevy, Innerscene and 3D Valley are separate workflow stages. The current global allocator deduplicates 3DAssets.dev candidate slugs within one discovery run, and the acquisition script tracks seen slugs within one run. That does not create a durable cross-run registry across providers. Mint's free catalogue does not yet justify adding a new provider adapter because the sampled candidates fail the existing scale floor and the provider's generation API is paid. Do not add a paid generation path or a speculative adapter without a qualifying free binary source and reproducible provider contract.

The next sourcing work should prioritize providers with downloadable, independently attributable, full-scale building GLBs and documented model dimensions. Preserve the existing minimums and keep discovery candidates, acquired binaries, imported prefabs and visually accepted assets as separate states.


## 2026-12-28 additional open-source architecture screening — Codriver and Monuments

Two new GitHub-hosted sources were inspected at repository, licence, model-manifest and model-documentation level. Neither is promoted into the nine-city accepted inventory.

### Codriver 3D assets

Repository: [codriver-io/codriver-3d-assets](https://github.com/codriver-io/codriver-3d-assets), default branch `main`, inspected at repository revision `493795fbe2879d838576898592750e544630c4f9` (the import manifest's recorded source revision).

The repository advertises 675 landmarks and four reusable bridge components, represented by 1,366 self-contained GLB variants. It supplies near and far exports plus JSON manifests. The model licence is CC BY 4.0; the original procedural code is MIT. Geographic footprints, alignments and placement data are ODbL 1.0 and require their own attribution/compliance. The publisher expressly says the models are visual approximations, not surveys or engineering documents.

Model-level checks:
- [Transamerica Pyramid manifest](https://raw.githubusercontent.com/codriver-io/codriver-3d-assets/main/public/models/buildings/transamerica-pyramid.json): 260 m stated height; near 17,088 triangles / 220,660 bytes; far 2,970 triangles / 48,892 bytes; identical published bounds; two detail variants only.
- [San Francisco City Hall manifest](https://raw.githubusercontent.com/codriver-io/codriver-3d-assets/main/public/models/buildings/san-francisco-city-hall.json): 93.7 m stated height; near 12,112 triangles / 162,324 bytes; far 4,682 triangles / 74,620 bytes; two detail variants only.
- [Painted Ladies manifest](https://raw.githubusercontent.com/codriver-io/codriver-3d-assets/main/public/models/buildings/painted-ladies.json): 15.1 m stated height; near 10,956 triangles / 170,244 bytes; far 2,506 triangles / 53,184 bytes; two detail variants only.

The repository's own San Francisco production notes say its exported models use named, untextured materials. The near/far pair is not the required three authored LOD levels, and the absence of embedded textures fails the current texture-evidence gate. These are useful geographically grounded low-cost landmark/blockout references, but they are **not eligible** for the current imported-art acceptance inventory. The San Francisco examples also do not establish a match to any of the nine fictional city briefs.

### Monuments — Devonaboy Jome Masjidi

Repository: [bilol-makhmudov/monuments](https://github.com/bilol-makhmudov/monuments), default branch `main`, inspected at repository tree `e4b45342b98bd8473498d4e51ea8f9f1840367d5`.

This is a materially stronger single-building candidate for heritage review:
- One self-contained GLB, published at 11.3 MB, 415,504 triangles, 630,791 vertices, 69 materials and 149 embedded textures.
- Published dimensions: 54.3 m high, with a 62 × 60 m building shell; metres, Y-up.
- The author publishes a dimension register of 160 measurements: 57 high confidence, 68 medium, 17 low and 18 unresolved. The documentation explicitly distinguishes measured/sourced geometry from reconstruction and assumptions.
- The model includes the exterior and prayer hall, but some interior and unobserved elevations are reconstructed rather than verified.

**Blocking conditions:** the repository contains one GLB detail level, not three authored LODs. The model and photo-derived texture set are CC BY-SA 4.0, requiring attribution and share-alike. The attribution file identifies several CC BY-SA 4.0 source photographs and an unresolved source-identification question. This licence and derivative obligation must be reviewed against UCENO's intended distribution before use. The model depicts one specific mosque in Andijan, Uzbekistan; no current nine-city brief has been established as a factual match.

This source is therefore recorded as a **heritage-specific candidate for further review only**, not an accepted city building. No binary was downloaded into the project, no manifest was authored, and no asset was imported into Unity.

### Comparative decision

| Source | Scale / texture evidence | Detail levels | Licence / provenance | Current decision |
|---|---|---|---|---|
| Codriver | Real-metre manifests; explicitly untextured | Near + far (2) | CC BY 4.0 models; ODbL geographic data | Reject for current imported-art gate |
| Monuments / Devonaboy | 54.3 m; 149 embedded textures | One GLB (1) | CC BY-SA 4.0 plus photo attribution | Hold for licence and city-fit review; not accepted |
| Mint catalogue | Individual model facts vary; previously sampled models failed scale | Not established as 3 authored LODs | Publisher claims CC0 1.0 | Continue page-level screening only |

No source in this screening satisfies the full current requirement set. Do not generate artificial LODs and label them authored source LODs, do not substitute untextured procedural geometry for textured architecture, and do not treat a source's published dimensions or licence statement as independent Unity or legal acceptance.

### Evidence boundary

The Codriver and Monuments checks were repository/document/manifest inspections. Their GLB binaries were not independently downloaded, hashed or parsed in this pass. Therefore, embedded-texture counts and mesh facts above are publisher-declared metadata, not independent binary-audit results. No new acquired or accepted GLB, Unity prefab, city manifest, HDRI or district scene is recorded.


## 2026-12-28 persistent acquisition inventory design decision

### Why the current workflow artifact is not the inventory

The current `.github/workflows/uceno-city-architecture-discovery.yml` explicitly grants only `contents: read` and uploads acquisition evidence with a 30-day retention period. The acquisition and discovery scripts deduplicate within a single run, while the audit consumes provider-specific manifests generated by that run. This is useful reproducible evidence, but it is not a durable cross-run registry. Do not use Actions cache or the expiring acquisition artifact as the source of truth.

The workflow must remain read-only for now. Automatically granting repository write access to a discovery job that downloads third-party binaries would enlarge the write surface unnecessarily. The registry should be updated through reviewed source-control changes, not by allowing untrusted or provider-controlled metadata to write directly to the repository. GitHub documents that workflow token permissions are explicitly configurable and that artifact retention is finite; the current 30-day setting is therefore an evidence handoff, not durable persistence. See [workflow permission controls](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax) and [artifact retention guidance](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository).

### Registry contract

The canonical inventory should be a reviewed, version-controlled JSON document. Its top-level schema should contain a schema version, update timestamp, and records array. Each record must preserve:

- Stable identity: provider identifier plus provider-native source ID/slug. A slug alone is not globally unique.
- Source provenance: canonical source page, acquisition URL where applicable, source revision or catalogue snapshot, discovery timestamp, acquisition run ID, and acquisition timestamp.
- Licence evidence: exact licence name/version, source-specific evidence URL, attribution text or attribution-file reference, share-alike/derivative obligations, and a review state. Unknown or conflicting terms remain held; a generic provider-level licence claim is insufficient.
- Allocation: one city assignment, the allocation rationale and supporting source evidence. A source model must not be counted twice merely because multiple city searches returned it.
- Binary identity: relative artifact path, byte count and SHA-256. Hashes are required for acquired binaries; discovered-only records must not fabricate them.
- Technical evidence: dimensions and units, triangle/vertex counts, material count, embedded image count, material-referenced embedded texture count, and authored LOD identifiers. Each LOD must have its own file path, byte count and SHA-256.
- Acceptance state and evidence: discovered, screened, acquired, imported, visually accepted, rejected or held. State transitions must be monotonic only when the required evidence exists; rejected/held records cannot be silently promoted.
- Review evidence: reviewer, review timestamp, Unity project/import version, visual-review reference and any Android performance evidence, when those stages have actually occurred.

### Identity and reconciliation rules

1. Primary identity is `(provider_id, source_model_id)`. Repeated discovery of that pair updates its observation history; it does not create another model.
2. Binary SHA-256 is a secondary cross-provider duplicate detector. Equal hashes across providers are one physical binary with multiple provenance claims, not two unique assets. Preserve all provider claims and flag licence conflicts for review.
3. Equal slugs from different providers remain distinct records unless their binary hashes prove byte identity.
4. A changed binary hash creates a new immutable acquisition revision; do not overwrite the earlier hash or its evidence.
5. Licence changes or missing evidence move the record to held review. They do not inherit a previous approval automatically.
6. City allocation is exclusive for inventory counting. Reassignment retains the prior allocation event and rationale rather than duplicating the model.
7. Only an independently hashed, acquired record can enter binary audit. Only a successful Unity import can enter imported state. Only completed city-specific visual review can enter visually accepted state. No source-level CI result may set either of those states.

### Safe implementation sequence

- First add a pure, deterministic reconciliation module and unit tests for repeated provider/source IDs, same slug across providers, cross-provider identical hashes, changed binary revisions, licence changes, missing or malformed hashes, invalid state transitions, duplicate city allocation and tampered payloads.
- Keep the workflow token read-only. Have CI validate the committed inventory and emit a proposed reconciliation report as a temporary artifact; do not let discovery commit registry changes automatically.
- Commit accepted inventory updates through the existing reviewed PR workflow. Do not store large GLB binaries in the registry; retain only verified relative paths and hashes for binaries held in the appropriate acquisition/artifact store.
- Preserve a separate event/history record for observations and state changes so updates cannot erase prior provenance.
- Add a registry audit that compares inventory claims against provider manifests and acquired binaries. A missing artifact or hash mismatch must fail the audit, not silently drop a record.

### Current implementation status

This is a design decision, not a claim that the registry has already been implemented. The repository currently has no durable cross-provider inventory, no registry reconciliation tests and no registry CI gate. The workflow's read-only permission and expiring artifacts are intentional constraints for the next implementation increment. No provider binary was imported or promoted by this design work.


### 2026-12-28 implementation update — inventory core and read-only validation

The first implementation increment is now present on this branch:

- `scripts/city_asset_inventory.py` provides deterministic inventory validation, provider/source identity reconciliation, binary-hash duplicate reporting, acquisition revision history and explicit state transitions.
- Licence claims are retained. Conflicting licence names place a record in `held` rather than silently replacing prior provenance.
- A discovery observation does not promote a record to acquired. Promotion requires the explicit screening and acquisition transitions, verified licence evidence and a valid SHA-256/byte-count/path tuple.
- Imported and visually accepted states require their own Unity import and visual-review evidence. Held/rejected records cannot be promoted through the ordinary transition function.
- `data/virtual-world/city-asset-inventory.json` is the durable, version-controlled registry starting point. It is intentionally empty: no source candidate has been promoted or invented.
- `scripts/validate_city_asset_inventory.py` validates the committed registry offline. The city-architecture workflow now runs the inventory tests and validator while retaining `contents: read`; it does not write to the repository.

The tests cover repeated provider/source identities, same slug across providers, identical cross-provider binary hashes, changed binary revisions, conflicting licence claims, malformed hashes, tampered registry hash values, multiple assets in one city, preserved city reassignment history, skipped transitions, missing licence/import/visual evidence, held/rejected promotion attempts and the complete evidence-backed acceptance chain.

The module also retains licence claims, allocation history and state-transition evidence. Its audit summary reports both source-record count and unique current binary count, with cross-provider hash collisions surfaced for review rather than counted as independent binaries.

**Evidence boundary:** code and tests have been committed. The latest city-architecture workflow run (run 614, commit `facdcbf8677f25236a0f5949d1984c9e1053b7d7`) was reported as cancelled before a job was exposed; no test pass is claimed. The registry currently contains zero assets. No binary was imported, and no Unity or Android acceptance is claimed.
