# UCENO Photorealistic Human Intelligence System

Status: Proposed architecture; implementation and runtime validation pending  
Date: 2026-12-03  
Parent: `feature/uceno-unity-foundation` at `881bcc76902a805af3d28059f7542674d31ae41e`

## Product requirement

UCENO's default humanoid standard is high-end, human-realistic presentation comparable in intent to Emma's live digital-human experience. This applies to:
- player-controlled avatars;
- AI citizens;
- AI business assistants;
- personal AI avatars.

The requirement covers both appearance and behaviour. A photorealistic still render is not sufficient: active characters must listen, speak, show context-appropriate expressions, maintain eye gaze, gesture, and synchronize mouth movement with speech.

No placeholder humanoids, static talking heads, generic loop-only conversational behaviour, or scripted-only business assistants may satisfy acceptance.

## Existing-engine constraint

The current Virtual World client is Unity 6. Do not introduce an Unreal-only runtime dependency or assume MetaHuman assets can be imported, licensed, animated, and shipped in Unity without a verified supported pipeline. MetaHuman is a quality reference and a candidate only if export rights, runtime compatibility, facial rig fidelity, Android delivery, and redistribution terms are proven.

Select a production character pipeline only after a comparative technical-art spike demonstrates:
1. Unity 6 import and deterministic build;
2. full-body rig, facial blendshapes/rig, eye gaze and phoneme visemes;
3. high-quality skin, hair, eyes, teeth and clothing materials;
4. LODs and scalable texture/mesh variants;
5. Android GPU/CPU/memory performance on representative mid-range devices;
6. clear commercial runtime and asset redistribution rights;
7. reproducible asset provenance and automated validation.

## Runtime architecture

Keep character rendering independent from conversational intelligence. Define stable contracts between:

- **Character presentation:** meshes, materials, skeleton, facial rig, animation graph, LOD and asset manifests.
- **Embodiment controller:** locomotion, posture, gaze, gesture selection, facial expression and animation state.
- **Conversation session:** streaming user audio, partial/final transcripts, interruption/barge-in, generated speech chunks, turn state and cancellation.
- **Speech I/O:** device capture, voice activity detection, speech recognition and speech synthesis adapters.
- **Dialogue orchestrator:** persona, policy, context retrieval, tool permissions, memory policy and provider routing.
- **World action bridge:** permission-checked actions for navigation, business inventory/booking, events and world interactions.
- **Presence/network layer:** authoritative identity, proximity, session ownership, replication and graceful handoff.

Provider-specific AI must be behind adapters. Do not bind the product to Nuance Labs/Nuplex or any single vendor. Evaluate providers for full-duplex latency, interruption handling, voice quality, expression/viseme signals, streaming API stability, regional availability, data handling, commercial terms and cost.

## Character tiers

### Tier 1: Ambient simulation
- Real high-quality humanoid assets, not proxy capsules or low-quality substitutes.
- Locomotion, idles, social spacing, gaze, gestures and scheduled world behaviours.
- Deterministic/local or server-authored lightweight behaviour when not engaged.
- No continuously running large language model or speech stream for every ambient citizen.

### Tier 2: Active conversation
Promote an ambient citizen to an active session when an eligible user engages:
- full-duplex or low-latency streaming conversation;
- interruption and cancellation support;
- speech-aligned visemes and facial expression;
- gaze, listening cues, turn-taking and non-verbal reactions;
- persona-specific dialogue and memory boundaries;
- permission-checked world/business tools;
- session timeout, rate limits, abuse controls and graceful fallback.

Tier promotion must be budgeted by proximity, relevance, concurrency and server capacity. It must not imply that all visible citizens run independent premium AI sessions.

## Persona classes

- **AI citizen:** city-aware guide/social participant with a bounded persona and only explicitly permitted memory.
- **Business assistant:** role-specific assistant connected to authenticated business APIs. It must confirm transactions and never invent inventory, prices, reservations or ticket status.
- **Personal AI avatar:** user-controlled assistant with explicit consent for personal context and clear disclosure that it is AI.
- **Player avatar:** user-owned identity and appearance; user speech and movement are not synthesized as an autonomous AI unless explicitly enabled.

All AI identities must be visibly distinguishable from human players. No impersonation of real people without appropriate authorization and consent.

## Privacy and safety

- Camera access is opt-in, purpose-specific and visibly indicated. Default conversation mode must work without camera access.
- Do not infer or retain sensitive traits from face, voice or surroundings.
- Persist only purpose-limited memory with user controls, retention limits and deletion pathways.
- Encrypt transport; keep provider credentials server-side; do not ship secrets in the APK.
- Enforce moderation, reporting, blocking, age-appropriate access, rate limits and tool authorization.
- Business actions require server-side authorization and transaction confirmation.
- Provide mute, leave, report and disable-AI controls.

## Mobile-first delivery

- The base APK must launch and operate without downloading city-scale character packs or AI models.
- Download versioned character/voice/animation bundles on demand, with integrity checks, resumable downloads, cache limits and clear progress.
- Keep essential bootstrap, account/session, fallback UI and minimum avatar functionality in the base app.
- Use LODs, texture streaming, GPU skinning where supported, animation update budgets and visibility/proximity culling.
- Measure on representative Android devices; do not assume desktop MetaHuman-class assets are mobile-ready.
- Do not reduce the accepted visual standard to meet APK size. Stream high-quality assets instead.

## First production milestone: one complete humanoid

One representative character must pass all of the following before the system is generalized:
1. Approved high-quality full-body human asset with documented commercial rights.
2. Unity 6 import, build and runtime loading from a versioned content bundle.
3. Facial rig, eye gaze, blink, emotion states and speech-aligned lip sync.
4. Full-body locomotion, idle, listening, turn-taking and conversational gestures.
5. Streaming speech recognition and synthesis with interruption/barge-in and cancellation.
6. Distinct persona and policy-controlled context/memory.
7. At least one real, permission-checked UCENO world action.
8. Network/session lifecycle tests and concurrent-user load tests.
9. Android profiling for frame time, memory, download size, thermal behaviour and battery.
10. Accessibility, privacy, moderation and failure-state tests.

A desktop video or rendered mockup is not acceptance evidence. Require a working Unity runtime build and Android device evidence.

## Release gates

- **Asset gate:** provenance, licence, visual review, rig validation, LOD and bundle integrity.
- **Runtime gate:** Unity compilation, automated animation/conversation tests and no placeholder assets.
- **AI gate:** measured first-audio latency, interruption latency, speech/viseme alignment, tool correctness and safety.
- **Scale gate:** active-session capacity, provider quotas, cost per active minute and degradation strategy.
- **Android gate:** representative physical-device profiling and offline/poor-network behaviour.
- **Product gate:** end-to-end citizen, business assistant, personal assistant and player-avatar flows.

No production migration, provider purchase, API secret, deployment, Addressables publication or APK release is authorized by this architecture document.

## Immediate engineering sequence

1. Inventory the existing Unity humanoid animation, avatar appearance, voice, gateway and content-delivery code before adding duplicate systems.
2. Write an adapter contract and test harness around existing code.
3. Run a character-pipeline comparison against Unity 6 and Android constraints.
4. Implement one end-to-end representative humanoid, not ten partial characters.
5. Expand to the four persona classes only after the milestone passes.
