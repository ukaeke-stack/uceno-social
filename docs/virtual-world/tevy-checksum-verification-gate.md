# Tevy source-checksum verification gate

**Status:** design requirement; not implemented or verified.  
**Applies to:** the candidate-only Tevy GLB quarantine downloader in PR #92.

## Why this gate is required

The downloader currently computes SHA-256 after retrieval and uses that digest for content-addressed quarantine filenames and provenance. That proves the identity of the bytes after download, but it does not prove that the bytes match the provider's published file. Tevy documents per-file byte sizes and SHA-256 values in each model's JSON metadata, alongside pinned version URLs. The intake pipeline should compare against that independent provider value before structural validation or promotion.

## Required acquisition contract

1. For a Tevy candidate, resolve the metadata document from the canonical model slug and pinned source version. Do not derive the slug from an arbitrary download URL; use an explicit, validated metadata URL or candidate metadata reference.
2. Require the metadata document to identify the exact pinned version and the exact requested LOD0 file. A latest-version alias is not acceptable for a pinned candidate.
3. Require a well-formed 64-character hexadecimal SHA-256 and a positive declared byte size. Reject missing, ambiguous, duplicate, or mismatched metadata entries.
4. Stream the GLB to a temporary file while computing SHA-256 and byte count. Reject if either differs from provider metadata. Do not rename, retain, or write a successful provenance manifest for mismatched bytes.
5. Only after provider checksum/size verification should the existing GLB structural validator run. Then perform the existing atomic content-addressed quarantine promotion.
6. Record the metadata URL, pinned version, provider SHA-256, provider byte size, downloaded SHA-256, downloaded byte size, and explicit equality results in the provenance manifest.
7. Keep provider checksum verification distinct from licence review, visual review, measured-dimension review, and Unity import. A checksum match is not asset approval.

## Required tests before enabling the gate

- Exact pinned-version + LOD0 metadata match succeeds.
- Metadata response with missing hash, malformed hash, missing size, duplicate LOD0 entry, wrong version, or wrong file path is rejected.
- Download with matching structure but altered bytes fails the provider checksum comparison.
- Download with correct hash but incorrect provider byte-size metadata is rejected.
- Checksum mismatch leaves no final GLB, provenance manifest, or temporary files.
- Existing same-host HTTPS redirect, allowlist, content-type, maximum-size, GLB structural, and atomic-write tests remain passing.

## Current evidence and next action

- Tevy's public documentation states that each model metadata JSON contains file sizes, SHA-256 values, and version history; pinned version URLs are immutable: https://tevy.dev/docs
- Current PR #92 candidate index records pinned Tevy LOD0 URLs for 12 candidate records, but does not yet store provider metadata URLs or expected hashes.
- Current downloader computes its own SHA-256 but does not compare it with a provider-published expected digest.
- Therefore no Tevy model should be described as provider-checksum-verified until this contract is implemented, tested, and a real quarantine workflow artifact is inspected.
