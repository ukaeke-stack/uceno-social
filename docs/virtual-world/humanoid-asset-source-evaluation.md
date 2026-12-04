# UCENO Humanoid Asset Source Evaluation

Status: research candidate only — not approved, imported, or integrated.

## Candidate

Ara 3D Gen (repository: https://github.com/olatunde85/3d-gen; documentation: https://ara3dgen.com/docs/) is a possible source-generation tool for producing test humanoids and evaluating the UCENO Unity character pipeline.

The published documentation describes:
- Character data built from MakeHuman assets identified by the project as CC0 1.0.
- FBX and GLB export, including a rigged export with selected animation clips.
- A game skeleton using Mixamo-compatible bone names and optional jaw/eye bones.
- Facial blendshapes for expressions and speech mouth shapes; the face guide documents 34 shapes, including 14 speech visemes.
- Unity FBX import as the documented engine path; GLB requires a glTF importer such as glTFast in Unity.
- Motion-capture clips sourced from the CMU Graphics Lab Motion Capture Database, with separate terms from the character data.

References:
- Project and licence summary: https://github.com/olatunde85/3d-gen
- Character export options: https://ara3dgen.com/docs/exporting/
- Unity engine guidance: https://ara3dgen.com/docs/engines/
- Facial blendshape and viseme details: https://ara3dgen.com/docs/faces/
- Project terms: https://ara3dgen.com/terms/

## What this evidence establishes — and what it does not

The published material makes Ara useful as a candidate for a controlled import test. It does not establish that its generated characters meet UCENO's final visual bar, that the face rig maps to UCENO's driver without adaptation, or that the resulting character is performant enough for active multiplayer scenes on target Android devices.

The 14 documented speech shapes are a useful baseline, not proof of complete phoneme coverage or Emma-level facial realism. A technically valid FBX import is not visual acceptance.

Licensing must be checked per exported package. The project identifies its character data as CC0, but its motion-capture clips have separate CMU terms and must not be treated as CC0 or resold as standalone motion data. Optional speech models, music, sound effects, and other bundled assets have their own notices and are outside the MIT code licence. Preserve the exact licence notices shipped with every candidate export and exclude assets whose provenance cannot be verified.

## UCENO evaluation gate

A candidate must pass every gate below before it can be called an approved production humanoid:

1. **Provenance:** archive the source repository revision, export settings, generated parameter file, asset hashes, and every applicable licence/notice. Confirm commercial-use rights for the exact character, textures, hair, clothing, animation clips, and any included props.
2. **Visual quality:** inspect neutral, close-up face, full-body, varied lighting, skin/hair/material response, teeth, eyes, and clothing. Reject visibly synthetic or low-detail results that fail the UCENO target.
3. **Unity import:** import the FBX into the actual Unity 6000.3 project; confirm scale, orientation, skeleton hierarchy, Humanoid Avatar validity, skin weights, materials, textures, blendshape names, and animation clips. Record import warnings.
4. **Facial rig mapping:** map and verify all supported UCENO visemes, expressions, blinks, jaw/teeth/tongue movement, and simultaneous expression-plus-speech behaviour. Add an explicit mapping asset if naming differs; do not silently assume alias matching is correct.
5. **Animation retargeting:** validate idle, walk, run, turns, gestures, talking, sitting, and transitions on the imported rig. Check foot sliding, root motion, hand/prop alignment, and clipping.
6. **Runtime synchronization:** connect a real timestamped viseme source to the DSP scheduler. Test interruption, cancellation, delayed callbacks, out-of-order delivery, reset generation changes, and audio/face drift.
7. **Mobile performance:** profile the actual Android target at active-player quality and at representative crowd counts. Record frame time, CPU/GPU cost, memory, draw calls, texture residency, blendshape cost, and download size. Define active, nearby, and ambient LOD budgets without lowering the quality of the active character.
8. **Release delivery:** package the accepted character and dependencies as versioned remote content. Verify integrity, retry, cache, progress, and offline behaviour. The base APK must still launch and operate without downloading essential startup content.

## Decision

**Decision: retain as a test candidate; do not approve for production yet.**

No Ara character export has been imported into Unity, visually reviewed in the UCENO project, profiled on Android, or integrated into the runtime. This evaluation is a source-selection record, not evidence that any gate has passed.

The next valid step is to produce one representative rigged FBX export with a documented licence bundle, then validate it in Unity when Editor access and a licensed build environment are available. Do not populate the nine city folders or mark the humanoid acceptance checklist complete using unverified candidate exports.

## Representative export profile for the first controlled test

Use one export only. This is a test fixture, not a production character approval.

- Format: FBX, because Ara's current engine guide identifies FBX as Unity's native import path. Avoid adding a GLB importer dependency to the first test.
- Skeleton: game rig (65 bones, Mixamo naming); retain optional jaw and eye bones.
- Facial data: include facial blend shapes and speech mouth shapes. Confirm the resulting FBX contains the required BlendShape channels after import.
- Animation selection: include only one representative idle, walk, run, and talk/emote clip if those exact clips are available in the selected character/export version. Record the exact clip names and settings from the export manifest; do not assume names or clip coverage.
- Exclude unrelated props, vehicles, combat clips, music, speech-model files, and other content from this first character import.
- Export the full package/ZIP as well as the FBX so that `params.json`, `rig.json`, README, and the shipped licence are retained as provenance evidence.
- Record the FBX byte size, texture dimensions/formats, triangle count, bone count, blendshape count, clip count, and all import warnings.

The current project documentation describes 261 available animations and says the export panel can include selected clips only. Its CLI guide gives an illustrative character package size of about 28 MB with every clip versus about 7 MB with walk/run/idle, and about 5 MB without animations. These are project examples, not UCENO measurements; use them to justify selecting clips rather than bundling the entire animation catalogue.

## Required evidence record

For this fixture, attach a test report with:

- Source repository commit/tag and date checked.
- Export parameter file, rig description, exact licence bundle, and SHA-256 hashes.
- Unity version, render pipeline, importer settings, Humanoid Avatar validation result, and console warnings.
- A screenshot or short capture showing neutral face, each viseme, each expression, blink, eye look, and speech while walking.
- Animation transition checks, foot-contact review, scale/orientation confirmation, and blendshape channel mapping.
- Android device model/OS, build configuration, test scene, active avatar count, crowd avatar count, measured frame-time percentiles, CPU/GPU time, memory, texture residency, and thermal state.
- Remote bundle size and tests for interrupted download, resume, hash verification, cache reuse, and offline launch.

Do not convert the test fixture into a default avatar, crowd population source, or city asset until the complete evidence record passes the UCENO acceptance gates.
