# Work Plan 20 — Immersive Advertising and Emergency Broadcast

## Scope
Build the server-side foundations for strategic in-world advertising displays and high-priority administrator emergency broadcasts. This is additive to UCENO's existing account, world and campaign systems.

## Implemented in this branch

- Migration 044 adds city-bound advertising display inventory for billboards, glass façades, mall, transit and stadium screens.
- Creative metadata supports still images, MP4 video and GIF animation. Video duration policy is enforced server-side by campaign category:
  - short promotion: 30 seconds
  - standard product advertisement: 60 seconds
  - product demonstration: 90 seconds
  - service explanation: 90 seconds
  - premium business: 120 seconds
  - exclusive takeover: 180 seconds
- Multiple creatives and display bookings can be associated with the same display. Booking frequency weights and per-hour caps are stored for the rotation scheduler.
- Exclusive takeover overlaps are rejected under a per-display row lock.
- The servable playlist view excludes disabled displays, inactive/expired bookings, unapproved campaigns, campaigns without verified payment, and unapproved creatives.
- Playlist API is scoped to a specific display key and world.
- Advertiser creative submission endpoint and administrator creative moderation queue/decision path.
- Booking endpoint validates campaign ownership, creative ownership, campaign approval, payment verification, moderation approval, display availability and duration limits.
- Playback telemetry endpoint is idempotent and records start/completion/click/audio events. These are client-reported telemetry only and are not independently billable viewability proofs.
- User ad-audio preference endpoint is available. Client playback contract is autoplay muted; only an explicit user gesture may unmute, and the client must enforce one audible ad at a time and mute when no longer viewed.
- Emergency broadcast schema supports one city, selected cities or all ten registered cities, target snapshots, LiveKit room references and administrator audit records.
- Emergency broadcast API is restricted to IDs in `ADMIN_USER_IDS`, creates a LiveKit publisher token, serves city-targeted viewer tokens and supports immediate termination.
- Emergency broadcasts are separate from paid ad inventory and are not suppressed by campaign scheduling.

## API surfaces

- `POST /api/ad-campaigns` — create a draft campaign; accepts `advertiserCategory`.
- `POST /api/ad-campaigns/:campaignId/creatives` — submit creative metadata for moderation.
- `GET /api/ad-campaigns/:campaignId/creatives` — list advertiser-owned creatives.
- `GET/POST /api/admin/ad-displays` — platform-admin inventory listing and registration; new records are disabled until a real scene placement is attested.
- `PATCH /api/admin/ad-displays/:displayId` — verify-and-enable a scene placement or disable it.
- `POST /api/ad-bookings` — schedule an approved/paid creative on an enabled display.
- Admin campaign review endpoint supports activate/pause only after review approval and server-recorded payment verification.
- `GET /api/ad-displays/:displayKey/playlist?worldId=<uuid>&city=<city>` — read currently servable playlist items.
- `POST /api/ad-playback-events` — idempotent playback telemetry.
- `GET/PUT /api/ad-audio-preference` — user opt-in permission for ad audio; video still starts muted.
- `GET /api/emergency-broadcasts` — active emergency broadcasts for the authenticated user's current world city, using a short-lived world bearer token.
- `POST /api/emergency-broadcasts` — administrator starts one-city, selected-city or all-city broadcast and receives publisher token.
- `PATCH /api/emergency-broadcasts/:broadcastId` with `{"action":"end"}` — administrator ends a live broadcast.

## Security and financial invariants

- No endpoint in this branch debits Purchased Credits or claims real-money payment.
- Campaigns cannot become servable until a trusted payment integration sets `payment_verified_at`; this branch does not implement the payment webhook or settlement path.
- Campaign approval alone does not activate a campaign.
- Creatives remain non-servable until moderator approval.
- Client-reported playback telemetry must not be used as billable impression proof without independent viewability validation and anti-fraud controls.
- Emergency broadcaster authorization is server-side via `ADMIN_USER_IDS`; LiveKit secrets remain server-only.
- Configure `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` and `ADMIN_USER_IDS` before attempting live emergency broadcasts.
- Do not seed placeholder billboard objects or fabricated city coordinates. Display records must be registered against real imported city scenes and reviewed placements.

## Not yet verified / remaining integration gates

1. Run the migration against a disposable database with the full prior migration chain; production application is not authorized by this source change.
2. Run Next.js build and smoke tests on a CI-enabled PR base.
3. Connect the approved media uploader and asset signing/CDN resolver; the creative endpoint accepts storage keys, not raw file uploads. GIF metadata is stored but the current Unity player does not decode GIF; convert approved GIFs to MP4 before enabling them.
4. Implement and test the client-side playlist player, weighted rotation scheduler, muted-by-default audio controls, one-audible-ad lock and glass-façade material binding in Unity.
5. Connect emergency LiveKit publisher/viewer tokens to the actual Unity/mobile live player and emergency overlay; this branch provides token and targeting APIs, not the finished video UI.
6. Add reliable push delivery/fallback polling, stream health checks, failover, recording retention policy and operator runbook.
7. Add independent viewability and fraud-resistant analytics before monetizing impressions.
8. Import and visually approve genuine strategic billboard/glass façade locations in each city. The existing nine-city imported-art gate remains a blocker; no fake city assets are introduced here.
9. Complete payment verification, pricing, refunds, invoicing and settlement integration before campaigns can be sold or activated.

## Acceptance tests required
- City/world mismatch rejected for display registration.
- Every video duration category enforced, including category-change checks against existing creatives.
- Two advertisers can reserve the same display in non-conflicting windows.
- Conflicting exclusive takeover rejected atomically.
- Unpaid, unapproved, unmoderated, paused, expired and disabled inventory never appears in the servable view.
- Repeated event keys do not duplicate telemetry.
- Unauthenticated and non-admin users cannot start/end emergency broadcasts.
- One-city, selected-city and all-city targeting produce the exact target set.
- Ad audio starts muted; explicit unmute is local and exclusive; audio stops on exit/end.
- Emergency broadcast overlays take precedence over ad playback without changing campaign inventory.
