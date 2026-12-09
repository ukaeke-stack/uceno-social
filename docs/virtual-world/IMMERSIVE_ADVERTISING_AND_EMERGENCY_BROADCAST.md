# Work Plan 20 — Immersive Advertising and Emergency Broadcast

## Product objective

Build a persistent, city-integrated advertising network for UCENO Virtual World. Advertising surfaces are real authored objects in city scenes, not UI overlays. The same network provides a separate, administrator-controlled emergency communication channel.

The advertising and emergency systems share display delivery infrastructure but have separate authorization, priority, audit and commercial rules. Emergency broadcasts are never paid inventory and always pre-empt ordinary advertising on affected displays.

## Advertising inventory

Each display is registered against a server-owned virtual world and city identity. Supported surface types:

- Electronic billboards in city centres, commercial avenues, major intersections and landmark plazas.
- Designated digital glass façades on selected skyscrapers.
- Shopping-centre, transit, stadium and entertainment screens.

A display record includes a stable key, city, district/location key, surface type, placement tier, dimensions, enabled state and a display-specific maximum video duration. The city identifier must match the parent virtual world; clients cannot assign a display to a different city.

Inventory must be created only for genuine, visually reviewed 3D surfaces. Do not create placeholder displays or claim a city has advertising inventory until the corresponding Unity scene object and stable display key have been exported and reviewed.

## Creative policy and duration tiers

| Campaign category | Maximum video duration |
|---|---:|
| Short promotion | 30 seconds |
| Standard product advertisement | 60 seconds |
| Product demonstration | 90 seconds |
| Service explanation | 90 seconds |
| Premium business advertisement | 120 seconds |
| Exclusive billboard takeover | 180 seconds |

The effective limit is the lower of the category limit and the selected display's configured maximum. Static images have no media duration but receive a configurable screen slot duration. Supported creative formats are JPEG, PNG, WebP, MP4 and GIF animation. Audio is supported only for video; image and GIF creatives are silent. Captions can be attached to video creatives.

Upload processing must validate actual file signatures, MIME type, size, dimensions, duration, safe asset keys and moderation status. Transcoding and resolution-specific delivery are separate work items; metadata alone is not proof that media has been processed.

## Playlist and booking behaviour

A billboard or glass display can host many campaigns. Its playlist rotates one creative at a time and repeats continuously while campaigns are eligible.

- Each campaign books a display for a defined time window.
- Frequency weights control relative appearance share; premium placement may buy greater frequency, not unlimited monopolization.
- The scheduler avoids adjacent creatives from the same advertiser whenever another eligible advertiser is available.
- A campaign is eligible only when its campaign review is approved, its payment is server-verified, its creative is moderation-approved, its booking is active and its schedule is current.
- Bookings enforce world/display scope and exclusive-takeover conflict rules.
- Impression caps, campaign expiration and playback reporting must be enforced by the serving service, not trusted to the Unity client.
- Expired or cancelled campaigns are removed from the next playlist refresh automatically.

A 180-second exclusive takeover is a separate premium booking mode. It must conflict with overlapping reservations on the same display and must not silently displace already-paid campaigns.

## Audio and accessibility

All advertisements begin muted. Proximity to or visibility of a display never starts audio. A user may explicitly unmute the currently viewed video advertisement after a direct interaction.

Only one advertisement may be audible for a user at a time. Audio stops when the user mutes it, the creative leaves the active viewing context, playback ends, or the user moves away. A user-level preference can disable all advertising audio. Captions are displayed when an approved caption asset exists. Ad audio must not enter spatial voice channels or be relayed to nearby users.

## Emergency live broadcast

Platform administrators with the configured platform-review authorization may create and control emergency broadcasts. Targets are one city, a selected set of cities, or all cities. Optional district targeting is supported.

Emergency content includes a clear emergency label, title, instructions and a live-video stream reference. It is delivered to in-world emergency displays and as a direct in-app notification to users in the targeted city/district. The emergency channel pre-empts commercial playlists, cannot be purchased, and cannot be created by advertisers, world owners or ordinary moderators.

Every create, target, start, end, cancel and stream-failure action is audited. All-city broadcasts resolve against the server's canonical ten-city catalogue. Target city IDs are validated server-side and recorded as an immutable target snapshot for one-city and selected-city broadcasts.

The live-video provider must use server-issued, short-lived publish/subscribe credentials, private room naming, transport encryption, participant authorization, stream health monitoring and a fallback text emergency notice. Never accept a client-supplied playback URL or room name as proof of an authorized live stream.

## Data and code introduced in this workstream

- `db/migrations/040_virtual_advertising_emergency_broadcast.sql`: additive schema for display inventory, creatives, bookings, playback events, user ad-audio preference, emergency broadcasts, city/district targets and audit events. It also adds a payment-verification field and prevents campaign activation without both approved review metadata and verified payment.
- `runtime/world-gateway/src/advertising-policy.ts`: pure policies for duration tiers, weighted fair rotation, emergency target matching and explicit single-ad audio selection.
- `runtime/world-gateway/tests/advertising-policy.test.mjs`: regression coverage included in the gateway activity test command.

## Status and release gates

| Capability | Current status |
|---|---|
| Database schema for inventory, creatives, bookings, playlist events, audio preferences and emergency records | Source added in migration 040; migration not applied |
| Duration tiers and pure scheduling/target/audio policies | Source added; CI result pending |
| Physical 3D billboards and glass façades in city scenes | Not implemented/verified |
| Advertiser UI for creative upload and space booking | Not implemented |
| Media upload validation/transcoding/CDN delivery | Not implemented |
| Playlist API, live scheduler, playback cap enforcement and analytics pipeline | Not implemented |
| Payment verification and Purchased Credits debit for ad bookings | Not implemented; existing campaign budgets are declarations only |
| Emergency admin control panel, notification fan-out and broadcast APIs | Not implemented |
| Live video provider rooms and Unity emergency playback | Not implemented |
| Production migration, deployment, Unity Editor/device validation | Not performed |

## Security and rollout rules

1. Do not apply migration 040 to production as part of this PR.
2. Do not activate campaigns from approval metadata alone. Activation requires verified payment and approved creative.
3. Keep Paystack and Purchased Credit debits behind the existing payment-verification and rollout gates.
4. Keep emergency creation/start/end endpoints platform-admin-only; use the existing `ADMIN_USER_IDS` allowlist initially, then move to durable role grants before production.
5. Do not mark an emergency broadcast as live until a provider room is created and its publish path is healthy.
6. Do not claim advertising surfaces exist in a city until Unity scene objects, city manifests, display IDs and visual review are complete.
7. Keep all changes on the dedicated Work Plan 20 branch until exact-head CI and review pass. Production migrations, deployment and APK/device testing remain separate approvals.

## Native Unity authentication acceptance

The billboard playlist and playback-event APIs are consumed by the native Unity client, not only by a browser. They therefore authenticate the short-lived bearer token returned by the world-entry exchange. They must not depend on the browser-only `uceno_session` cookie.

Before enabling a display, verify:

- [ ] A request without a bearer token is rejected.
- [ ] Expired tokens, incorrect issuer/audience, malformed subject/world/instance IDs and unsupported client types are rejected.
- [ ] A valid token for world A cannot request a playlist for world B.
- [ ] Unpublished worlds, disabled/suspended users, blocked owner relationships and revoked private-world membership are rejected.
- [ ] Playback events are accepted only for the booking, creative and display in the token's authenticated world.
- [ ] The Unity client sends its current in-memory `WorldSessionClient.AccessToken` on playlist and event requests; it never writes the token to logs or persistent storage.
- [ ] Token refresh updates the next playlist/event request without requiring a scene reload.

These checks establish API authentication wiring only. They do not prove display placement, media delivery, live emergency-stream delivery or Android playback quality.
