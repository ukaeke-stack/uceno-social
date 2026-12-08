# UCENO Virtual World — remote content delivery

## Architecture

The Android APK remains the primary test client and contains only the boot scene,
authentication/session code, core movement/runtime code, UI, and the minimum
content required to enter the world. Large world regions, optional interiors,
activities, high-detail variants, and later cosmetic packs are delivered through
Unity Addressables.

The browser client is a separate compatible client target. It must use the same
UCENO Social identity, world APIs, gateway admission rules, moderation and social
services; it does not reuse an Android APK.

## Runtime behavior

- Remote Addressables catalog initialization is demand-driven: the delivery component has no startup `Start` hook that contacts the catalog. The first valid `EnsureContent` or `AcquireContent` request enters the shared content path and initializes Addressables/catalog before resolving the requested label. Local login and bootstrap must not depend on remote catalog availability.

- `WorldAreaContentBinding` installs itself beside the active `WorldGatewayClient` after scene load and creates `WorldContentDelivery` when one is not already present. The delivery component survives with the gateway object.
- Configure `remoteCatalogUrl` to the versioned HTTPS Addressables catalog URL.
  Do not commit signed URLs, credentials, or storage secrets.
- Secondary catalog loading is additive: a loaded catalog locator cannot be unloaded. The delivery service records successfully loaded catalog URLs for the current process and skips a second registration if a later catalog-update check fails and initialization is retried. The catalog update check still runs against the already-loaded catalog. Validate this behavior against the pinned Addressables 2.7.6 package in Unity before release.
- Mark content groups with stable labels such as `world-city-core`,
  `world-city-district-west`, `home-interiors`, `activity-sports`,
  `activity-racing`, and `avatar-cosmetics`.
- Home and event entry now run a client-side content preflight before the gateway
  sends `home_enter` or `event_join`. The player remains in the current area
  while Addressables resolves and downloads the required label. Only after a
  successful preload does the client send the admission request; the server
  remains authoritative and may still reject it.
- A failed download cancels the travel request and leaves the player in the
  current area. The transition overlay reports the failure. Reattempting travel
  invokes the Addressables size/cache check again.
- The post-admission binding remains as a safety net for confirmed location
  changes and cached-content verification. It should not cause another network
  download when the label is already cached.
- Addressables uses Unity's persistent bundle cache for downloaded bundles. This
  disk cache is distinct from runtime memory residency: the cache remains available
  after an area is unloaded and is reused on later visits.
- WorldContentDelivery.AcquireContent loads the assets assigned to a label into
  memory and returns a reference-counted residency lease. Every caller must pair
  a successful acquisition with ReleaseContent when it leaves that area. The
  currently active district is retained while the next district loads; the
  previous district is released only after the server accepts the transition.
- Home interiors and event venues acquire their labels after confirmed entry and
  release them on exit. Repeated references to the same label share one Addressables
  handle; the handle is released only when the final caller exits.
- The runtime allows at most four simultaneously resident labels by default.
  This is a defensive label-count cap, not a byte-accurate RAM budget: actual
  memory must still be profiled on low-end Android devices. If the cap is reached,
  the new area fails closed rather than releasing assets still in use.
- ReleaseContent releases the Addressables handle and requests Unity's
  asynchronous unused-asset sweep. This does not delete downloaded bundles from
  the persistent disk cache.
- District labels use a separate additive-scene lifecycle: labels beginning
  `world-city-district-` resolve to Addressable scene entries whose address is
  the same as the label. The scene is activated before the gateway receives
  `district_content_ready`; the scene handle is unloaded when its final lease is
  released. Other labels continue to load asset collections through
  `LoadAssetsAsync`. Scene-only labels must not be treated as ordinary asset packs.
- Keep bundle/catalog versions immutable and publish a new catalog for content
  updates; do not overwrite already-published bundle files at the same URL.
- Configure a developer-only preload list for selected labels or all test
  labels. Expose that control only in development builds and preferably prompt
  for Wi-Fi; never make manual pre-download a requirement for ordinary players.
- Preflight also covers joining known playable activity sessions. The session's
  server-provided kind maps to `activity-sports`, `activity-racing`,
  `activity-dance`, or `activity-adventure`; the join packet is not sent until
  the corresponding content is ready. Unknown activity kinds retain the
  existing server admission flow and should not be assigned a guessed bundle.
- District streaming now uses operator-authored server rectangles in the same
  X/Z coordinate system as the Unity city. The gateway validates unique IDs,
  non-overlapping bounds, world limits and the
  `world-city-district-<name>` content-label namespace.
- On crossing a district boundary, the server pauses horizontal movement and
  issues a one-time district/content nonce. Unity preloads the server-selected
  Addressables label and acknowledges with that nonce; the gateway allows
  movement only after the matching acknowledgement. Turning back cancels the
  pending transition. The client cannot choose the district, geometry or label.
- The editor scene builder partitions generated city objects into four
  additive scenes: south (-120 to -60 Z), central-south (-60 to 0 Z),
  central-north (0 to 60 Z), and north (60 to 120 Z). Shared terrain, road,
  player, camera and session objects remain in the boot scene. The collision
  map is exported before partitioning so it still covers the complete city.
- The builder creates/updates the `UCENO Remote District Scenes` Addressables
  group, assigns each scene an address and label matching
  `world-city-district-<district>`, and uses Pack Separately with remote build/load
  path variables. Gateway rectangles must match these exact scene bounds; see
  the runtime gateway README example.
- Configure matching `WORLD_DISTRICTS` or `WORLD_DISTRICTS_FILE` metadata in
  each gateway instance and publish the matching district labels in the
  platform-specific Addressables catalog. No production CDN or catalog is
  configured by this source change.
- Keep content delivery separate from gameplay authorization. The server still
  decides whether a user may enter a world, home, event, or activity.

## Publishing pipeline

1. Create Addressables groups for boot/core and separately downloadable content.
2. Set the Android and Web content build paths/load paths to a versioned HTTPS
   object-storage/CDN location.
3. Build Addressables content and publish the catalog plus bundles atomically.
4. Deploy the matching catalog URL/configuration to the client build.
5. Verify catalog and bundle hashes, HTTPS access, cache reuse, interrupted
   downloads, retry, low-storage failure, and rollback to the previous catalog.
6. Keep platform-specific bundles separate; Android bundles cannot be assumed
   compatible with WebGL bundles.

No CDN/storage provider, production URL, Addressables group layout, or build
profile has been provisioned by this source change. Those deployment details
must be configured before a live content download can succeed.

## Size and quality policy

Do not reduce geometry, texture quality, avatar quality, or world features merely
to shrink the APK. Use platform-appropriate LODs and texture variants where
needed, but keep high-quality source assets and deliver optional content remotely.
The first install should remain small; content loads automatically on demand and
is cached for subsequent visits. Provide a development preload mode for broad
coverage testing over Wi-Fi.
