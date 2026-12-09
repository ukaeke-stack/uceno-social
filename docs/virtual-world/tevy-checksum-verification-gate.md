# Tevy source-checksum verification gate

**Status:** adapter code exists in PR #92, but its live-provider compatibility is **UNVERIFIED**.  
**Applies to:** the candidate-only Tevy GLB quarantine downloader in PR #92.

## Why this gate is required

The downloader computes SHA-256 after retrieval and uses that digest for content-addressed quarantine filenames and provenance. That proves the identity of the bytes after download, but it does not prove that the bytes match the provider's published file. Tevy documents per-file byte sizes and SHA-256 values in each model's JSON metadata, alongside pinned version URLs. The intake pipeline must compare against that independent provider value before structural validation or promotion.

## Provider facts confirmed from official documentation

The official agent documentation at https://tevy.dev/llms.txt confirms:

- A model page is at `/models/<slug>`; its metadata document is `/models/<slug>.json`; the catalog index is `/models.json`.
- Metadata describes the latest version and a `versions` history, newest first; each version has a date, change note, preview and files.
- Each model file entry documents LOD, byte size, triangle count and SHA-256.
- Pinned files use `/models/<slug>/v<version>/lod0.glb`; older pinned files remain available and do not change.
- Model GLBs use `EXT_meshopt_compression` and `KHR_texture_basisu` (KTX2). Unity import/runtime acceptance must verify compatible meshopt decoding and KTX2/Basis transcoding; a structurally valid GLB alone is insufficient.

**Not confirmed:** the documentation does not publish the exact JSON property names/nesting for the per-version file records. The live model metadata endpoints could not be retrieved for inspection in this run. The current downloader's `schema`, `slug`, `version`, and top-level `files[]` mapping is therefore an implementation assumption, not a provider-verified contract. Synthetic fixtures only prove behavior against that assumed shape.

## Required acquisition contract

1. Resolve the metadata document from the canonical model slug and pinned source version. Do not derive the slug from an arbitrary download URL; use an explicit, validated metadata URL or candidate metadata reference.
2. Inspect an actual provider metadata response and map its exact version/file nesting before treating the adapter as compatible. Do not invent a schema version or field names from documentation that does not state them.
3. Require the metadata document to identify the exact pinned version and exact requested LOD0 file. A latest-version alias is not acceptable for a pinned candidate.
4. Require a well-formed 64-character hexadecimal SHA-256 and a positive declared byte size. Reject missing, ambiguous, duplicate, or mismatched metadata entries.
5. Stream the GLB to a temporary file while computing SHA-256 and byte count. Reject if either differs from provider metadata. Do not retain a final GLB or successful provenance manifest for mismatched bytes.
6. Only after provider checksum/size verification should the existing GLB structural validator run. Then perform the existing atomic content-addressed quarantine promotion.
7. Record metadata URL, pinned version, provider SHA-256, provider byte size, downloaded SHA-256, downloaded byte size, and explicit equality results in provenance.
8. Keep provider checksum verification distinct from licence review, visual review, measured-dimension review, Unity import and prefab approval. A checksum match is not asset approval.

## Required tests before enabling the gate

- Exact pinned-version + LOD0 metadata match succeeds against a fixture copied from the observed provider schema.
- Metadata response with missing hash, malformed hash, missing size, duplicate LOD0 entry, wrong version or wrong file path is rejected.
- Download with matching structure but altered bytes fails the provider checksum comparison.
- Download with correct hash but incorrect provider byte-size metadata is rejected.
- Checksum mismatch leaves no final GLB, provenance manifest or temporary files.
- Existing same-host HTTPS redirect, allowlist, content-type, maximum-size, GLB structural and atomic-write tests remain passing.
- Add at least one sanitized, provider-shaped metadata fixture; keep synthetic malformed cases for negative testing.

## Current evidence and next action

- Official source: https://tevy.dev/llms.txt (provider URL layout, immutable pinned versions, metadata facts and glTF extensions).
- The official documentation establishes that metadata contains version history and file size/hash data, but not the exact JSON field structure.
- PR #92 candidate index records pinned Tevy LOD0 URLs for 12 candidates; metadata URLs/expected hashes are not independently verified from live responses.
- The downloader currently implements a guessed metadata mapping and tests it with synthetic fixtures. It must not be called live-provider verified.
- Next: obtain one actual metadata JSON response through an accessible official endpoint or a manually supplied provider response; map and test the exact shape; then dispatch the quarantine workflow when workflow-dispatch access is available and inspect the real GLB plus provenance artifact.
