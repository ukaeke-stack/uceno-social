# Work Plan 11 — APK and remote-content measurement protocol

Date: 2026-12-12

## Purpose

Measure whether remote Addressables delivery reduces the installed APK without silently reducing world quality, breaking offline startup, or shifting unacceptable costs into first-entry latency, storage, memory, or frame time. This protocol is evidence-driven: no size reduction or performance target is considered achieved until measurements from the same Unity revision and device profile are attached.

## Build variants

Create two Android builds from the same commit, Unity version, scripting backend, architecture, stripping settings, graphics settings, quality settings, and signing configuration:

1. Baseline: world content included in the application build using the current approved baseline packaging method.
2. Remote: bootstrap and essential launch assets in the APK; city/district and optional experience content delivered through the configured Addressables remote catalog.

Do not compare builds with different assets, texture settings, LODs, scenes, compression, or quality profiles. Record any unavoidable difference and treat the comparison as invalid until controlled.

## Required build record

- Git commit SHA and PR head.
- Unity editor version and Addressables package version.
- Android device model, Android version, ABI, available storage and memory.
- Build profile, scripting backend, managed stripping level, graphics API and texture-compression target.
- APK file size in bytes and MiB; installed application size after install; separately record downloaded bundle/cache size.
- Addressables catalog hash/version, remote content build ID, bundle count, total compressed bytes and largest individual bundle.
- Build logs, content-build logs, dependency layout and a checksum manifest for APK and remote bundles.

## Required test scenarios

### Bootstrap and offline behavior

1. Install the remote build on a clean device with network disabled.
2. Launch, authenticate where available, reach the safe bootstrap experience and navigate its basic UI.
3. Confirm the app does not crash, show a blank world, or require a remote city bundle merely to start.
4. Attempt entry into unavailable remote content; show a clear retryable state and do not send a world-admission request until required content is resident.

### Cold and warm entry

1. Clear application data and Addressables cache; measure first city/district entry over a controlled network.
2. Record time to first byte, total download time, bytes transferred, progress behavior, retries and time until the area is interactive.
3. Exit and re-enter the same area without clearing cache; record network bytes and entry time.
4. Repeat after publishing a new catalog and changed bundle; confirm only changed dependencies transfer.

### Quality and runtime performance

1. Compare identical camera paths and scenes at identical quality settings.
2. Record average and 1% low frame rate, frame-time spikes, peak memory, resident content memory, thermal state and battery impact.
3. Inspect visual parity for geometry, materials, textures, lighting, shadows, animation and LOD transitions.
4. Test low-storage conditions and a download interrupted by network loss; confirm clear failure reporting, no false-ready state and successful retry.

### Lifecycle and scale

1. Enter adjacent districts; verify incoming scene activation precedes outgoing lease release.
2. Return to the prior district; verify cache reuse and correct reference-counted residency.
3. Enter and leave homes/events; confirm resident assets are released after the final lease.
4. Exercise the resident-label cap and verify active areas are not evicted to admit a new area.

## Reporting calculations

- APK reduction (bytes) = baseline APK bytes minus remote APK bytes.
- APK reduction (%) = reduction bytes divided by baseline APK bytes, multiplied by 100.
- First-entry transfer = bytes received after clean install until the target area becomes interactive.
- Warm-entry transfer = bytes received on repeat entry with cache retained.
- Total footprint = installed application bytes plus Addressables cache bytes after the scenario.

Report raw values and test conditions. Do not present APK reduction alone as a success metric; include total footprint, first-entry latency, warm-entry latency, visual parity and frame-time results.

## Release gate

Remote delivery passes only when:

- The bootstrap launches and remains usable offline without essential remote files.
- City and district content loads on demand and cannot be entered before successful residency/admission.
- Warm revisits reuse cached bundles; catalog updates transfer only changed content dependencies.
- No quality setting, approved asset, texture, LOD, animation or city content is removed to improve the APK number.
- Interrupted downloads, low storage, failed catalogs and retry behavior pass on device.
- Memory, frame time, thermal behavior and total installed-plus-cache footprint are reported on the target Android device profile.
- Baseline and remote build artifacts, checksums, logs and measurements are attached to the acceptance report.

Until a licensed Unity workstation and target Android runtime test are available, this protocol is defined but not executed. No APK reduction percentage is claimed.