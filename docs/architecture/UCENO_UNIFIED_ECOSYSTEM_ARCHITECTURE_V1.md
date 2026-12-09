# UCENO Unified Ecosystem Architecture — Version 1.0

**Status:** Proposed master product and engineering architecture  
**Decision:** Adopt as the governing direction for new UCENO work after reconciling existing implementation and pull requests.  
**Scope:** UCENO Social, Professional, Creator, Business, Learning, Entertainment, Marketplace, and Virtual World experiences.  
**Compatibility:** Preserve the existing UCENO account, social graph, production backend, Neon database, Render deployment, and Unity project. This document does not authorize production migrations, deployments, payment activation, or APK release.

## 1. Product thesis

UCENO is one connected digital ecosystem, not eight separately registered applications. A person uses one UCENO identity to connect, grow, create, work, trade, learn, participate in entertainment, and explore persistent virtual environments.

**Positioning:** Beyond social media. Into a world of opportunities.

The three product pillars are:

1. **Connect** — relationships, communication, communities, and discovery.
2. **Grow** — careers, creator development, business growth, learning, and sustainable earning opportunities.
3. **Experience** — events, entertainment, games, and immersive virtual environments.

UCENO must not claim superiority based only on feature count. It must demonstrate reliability, useful opportunities, creator/business value, user control, and experiences that work end-to-end.

## 2. Product divisions

All divisions share identity, authorization, profiles, discovery, notifications, safety, analytics, and applicable economy services.

| Division | Primary users | Core capabilities |
|---|---|---|
| UCENO Social | Everyone | Profiles, posts, stories, comments, reactions, follows, groups/communities, messaging, voice/video calls, feeds |
| UCENO Professional | Professionals, job seekers, employers | Professional profiles, portfolios, skills, jobs, recruitment, mentorship, industry communities, consultations |
| UCENO Creator | Influencers, artists, publishers | Creator profiles, media publishing, livestreams, analytics, subscriptions, tips/gifts, sponsorships, affiliate offers, digital products |
| UCENO Business | Entrepreneurs, merchants, organizations | Business profiles, storefronts, catalogs, customer messaging, campaigns, bookings, orders, business analytics, AI business assistants |
| UCENO Learning | Students, educators, mentors | Learning communities, courses, study groups, tutoring, webinars, skills pathways, virtual classrooms |
| UCENO Entertainment | Audiences, performers, organizers | Events, ticketing, music/video experiences, livestream performances, virtual concerts, fan communities |
| UCENO Marketplace | Buyers, sellers, service providers | Product/service listings, discovery, transactions, reviews, booking, order status, dispute workflows |
| UCENO Virtual World | Social users, gamers, creators, businesses | Persistent cities, avatars, homes, districts, multiplayer, proximity communication, games, missions, treasure hunts, virtual businesses, AI citizens |

These are product domains and navigation destinations, not a mandate to create eight separately deployed applications or eight independent databases.

## 3. Shared platform foundation

### 3.1 Identity and account
- One account and authentication lifecycle across web, Android, desktop, and future XR clients.
- Stable user identifier; no duplicate registration for Professional, Creator, Business, or Virtual World.
- Account recovery, sessions, device management, logout, account deletion/export workflows, and risk controls.
- Explicitly distinguish personal, professional, creator, and business profile modes while retaining a common owner identity.
- Organization/business membership and delegated roles must be separate from personal account ownership.

### 3.2 Profiles and social graph
- Shared profile primitives with domain-specific extensions.
- Follow relationships are not assumed to be mutual friendships.
- Blocking, reporting, privacy, visibility, and audience rules must be enforced consistently across all domains.
- Virtual avatars and presence link to the same account; a world session must not create a second identity or friend list.

### 3.3 Shared platform capabilities
- Authorization and policy evaluation.
- Notifications and delivery preferences.
- Search, ranking, recommendation, and discovery.
- Media ingestion, moderation, storage, transcoding, CDN delivery, and access control.
- Events and activity feeds.
- Payments, ledger, entitlements, refunds, and settlement.
- Moderation, trust and safety, audit trails, appeals, and administrator controls.
- Analytics, experimentation, observability, localization, accessibility, and feature flags.

## 4. Architecture principles

1. **Modular domain boundaries first.** Keep clear domain modules, ownership, API contracts, and database boundaries in the current deployable architecture. Do not introduce microservices solely for appearance. Extract independently deployable services only when scale, reliability, security isolation, or team ownership justifies the operational cost.
2. **One identity, shared graph.** All clients and divisions resolve the same account and authorized relationships.
3. **Server-authoritative decisions.** Permissions, money, rewards, inventory, moderation outcomes, ad eligibility, and important game state are validated server-side.
4. **Contract-first integration.** Publish versioned API/event contracts; avoid direct cross-domain writes into another domain's tables.
5. **Privacy by design.** Minimize data collection, apply purpose limitation and retention, and enforce consent and visibility at every access boundary.
6. **Accessible, mobile-first delivery.** Android and constrained networks are first-class; support responsive web and later desktop/XR without degrading the core mobile experience.
7. **Progressive content delivery, not reduced world quality.** The initial app package must contain everything essential to install, launch, authenticate, and reach the gateway. Large optional city content can be versioned, downloaded on demand, cached, retried, and integrity-checked through Addressables.
8. **No fake completeness.** Placeholders, mock records, empty city shells, source-only checks, or draft PRs do not count as production capabilities.
9. **External platform coexistence.** Allow users and creators to share public UCENO content externally; do not require abandoning existing networks to participate.
10. **Operational simplicity.** Prefer proven infrastructure and measured capacity planning over speculative complexity.

## 5. Domain ownership and integration

| Domain | Owns | Must expose |
|---|---|---|
| Identity & Access | Accounts, sessions, roles, consent, authorization | Authentication and policy APIs |
| Social Graph | Follows, blocks, relationships, communities | Relationship and audience APIs/events |
| Content & Media | Posts, stories, assets, processing, visibility | Publishing, delivery, moderation hooks |
| Messaging & Calls | Conversations, delivery, call lifecycle | Realtime messaging/call APIs |
| Professional | Career profiles, jobs, applications, mentorship | Opportunity and application APIs |
| Creator | Creator status, content analytics, monetization eligibility | Creator dashboard and payout eligibility APIs |
| Business & Commerce | Organizations, catalogs, orders, bookings | Storefront, order and customer APIs |
| Marketplace | Listings, search, transactions, reviews, disputes | Listing and transaction APIs |
| Learning & Events | Learning content, sessions, event registration | Course, event and ticket APIs |
| Virtual World | Worlds, cities, sessions, presence, world state | Gateway, world-session and content APIs |
| Economy | Immutable ledger, balances, entitlements, payment reconciliation | Ledger, wallet and settlement APIs |
| Trust & Safety | Reports, moderation cases, enforcement, appeals, audit | Policy and moderation APIs |
| Intelligence | AI tools, retrieval boundaries, agent permissions, evaluations | Scoped assistant and agent APIs |

A domain may initially be implemented inside the existing application or gateway. Logical ownership and contracts must exist before physical service separation.

## 6. Cross-domain user journeys

The architecture is only integrated when these journeys work end-to-end:

- A creator publishes a video, shares it to a community, receives analytics, collaborates with a business, and sells an eligible product.
- A professional maintains a profile, publishes expertise, discovers a job or client, schedules a meeting, and participates in a virtual conference.
- A business creates a storefront, publishes a campaign, receives customer messages, processes an order, and operates a verified virtual shop.
- An event organizer publishes an event, sells tickets, sends reminders, and hosts an online or virtual-world event.
- A user signs in once, follows people, messages authorized users, enters a city with the same account, and sees consistent block/privacy enforcement.
- A student joins a learning community, attends a class, works with a mentor, and builds a professional portfolio.
- A user earns eligible activity rewards and sees them separately from purchased credits and cash balances.

Each journey requires integration tests across the involved domains, not only unit tests within each feature.

## 7. Economy and commercial controls

- Maintain separate, explicit accounting categories for Earned Credits, Purchased Credits, cash balances, refunds, and any future reward entitlements.
- Use an append-only, auditable ledger with idempotent transaction processing and reconciliation.
- Do not represent virtual credits as cash or promise cash redemption unless a legally reviewed, funded, operational payout product exists.
- Creator payouts require identity/risk checks, transparent eligibility, fraud controls, settlement reconciliation, and supported payment providers.
- Marketplace transactions require order state, refunds, disputes, seller/buyer protections, and auditable payment events.
- Advertising requires consent/preferences where applicable, creative moderation, frequency limits, payment verification, and independent fraud/viewability controls.
- Video advertisements with audio start muted; explicit user action is required to unmute, with one audible ad at a time.
- Emergency broadcasts are a separate, administrator-authorized safety capability, never paid advertising inventory. Targeting, authorization, audit, delivery priority, and failover must be tested.

## 8. Trust, safety, privacy, and governance

- Consistent block, report, mute, age-appropriate protections, content controls, and enforcement across web, mobile, messaging, marketplace, ads, and virtual world.
- Role-based and least-privilege administrator access; sensitive actions require audit records.
- Agent and AI permissions are scoped, consent-aware, revocable, and auditable. AI agents must not bypass user permissions or moderation.
- User controls for discoverability, profile visibility, messages, calls, personalization, and advertising preferences.
- Secure media handling, signed access where appropriate, retention controls, abuse detection, incident response, and appeal paths.
- Emergency broadcast authority must be restricted to designated administrators, support city/selected-city/all-city targeting, and log who initiated, changed, and ended each broadcast.

## 9. Virtual World requirements

- Persistent social identity and avatar continuity with UCENO Social.
- Central world-selection gateway before city, home, adventure, private, or social destinations.
- At least ten genuinely distinct cities; no placeholder cities or fabricated asset manifests.
- Real imported and visually approved assets, city-specific environments, district navigation, homes and interiors, and populated activity spaces.
- Unity Addressables with versioned remote catalogs, on-demand downloads, caching, progress, retry, integrity verification, and offline-safe startup.
- Initial APK contains essential launch, login, gateway, and recovery functionality; city content separation must not strip required gameplay or visual quality.
- Multiplayer scales through instances, zones/shards, interest management, authoritative state, and voice capacity controls.
- Proximity voice/text, private rooms, presence, moderation, reporting, and safe transitions.
- AI citizens and assistants must have bounded capabilities, consistent world state, safety rules, and measurable usefulness.
- No city or feature is considered complete until assets, scene integration, server contracts, performance, and device acceptance are verified.

## 10. AI and intelligent services

AI is a shared capability with separate product experiences:
- Personal assistant for discovery, organization, and user-authorized tasks.
- Creator assistant for planning, editing support, analytics interpretation, and brand collaboration.
- Business assistant for catalog support, customer service, and workflow automation.
- Professional assistant for skills, career preparation, and opportunity discovery.
- Learning assistant for explanations, practice, and tutoring support.
- Virtual citizens for bounded, contextual interactions inside cities.

All agents require explicit scopes, least privilege, consent where needed, rate/cost controls, auditability, evaluation, human escalation, and clear disclosure that users are interacting with AI.

## 11. Discovery, growth, and market entry

- Build quality and retention in a focused set of communities before broad acquisition.
- Recruit cohorts that bring both supply and demand: creators with audiences, businesses with customers, professional groups with members, educators with learners, and event organizers with attendees.
- Provide public sharing and import/onboarding tools that do not violate third-party terms or copy private data.
- Support local languages, relevant regional payment rails, affordable Android devices, low-bandwidth media modes, and international expansion.
- Measure user value by successful outcomes, not registrations or time spent alone.

## 12. Measurement

| User group | Outcome measures |
|---|---|
| Everyday users | Meaningful interactions, returning relationships, retention, safety |
| Creators | Returning audience, eligible earnings, payout reliability, creator retention |
| Professionals | Qualified connections, applications, interviews, hires, client engagements |
| Businesses | Qualified leads, conversion, repeat customers, order completion |
| Learners | Course completion, skill progression, mentoring outcomes |
| Event organizers | Attendance, ticket completion, repeat participation |
| Marketplace users | Successful transactions, dispute rate, refund time, repeat purchase |
| Virtual World users | Session stability, activity participation, return visits, content download success |

Guard against optimizing solely for engagement. Include user satisfaction, safety, reliability, and economic outcomes.

## 13. Engineering delivery sequence

### Phase 0 — Repository and capability reconciliation
- Inspect current main, active PRs, migration state, CI, production configuration boundaries, and existing capability audit.
- Map every requirement to existing, partial, missing, blocked, or verified.
- Identify stacked PR dependency chains and prevent duplicate implementations.
- Update the master requirements ledger and this architecture with repository evidence.

### Phase 1 — Shared foundation and production reliability
- Identity, profiles, social graph, authorization, notifications, media, audit, safety, search, and API contracts.
- Complete existing social reliability and trust/safety gaps.
- Establish cross-domain test fixtures and contract tests.

### Phase 2 — High-value connected experiences
- Creator, Professional, Business, Learning, Entertainment, and Marketplace domains.
- Deliver coherent end-to-end journeys in dependency order, not disconnected feature lists.
- Establish creator/business analytics and commercial safety before enabling monetization.

### Phase 3 — Virtual World integration
- Resolve genuine asset acquisition/import and Unity license/device-validation blockers.
- Complete gateway, Addressables, city content, avatar lifecycle, multiplayer, safety, and AI citizen integration.
- Preserve full visual quality and offline-safe essential startup.

### Phase 4 — Economy, intelligence, and global operations
- Payment provider activation only after reconciliation, legal/compliance, fraud, and release gates.
- Creator/business payouts and marketplace settlement.
- AI assistants and citizens with scoped permissions and evaluations.
- Localization, regional payment support, capacity, disaster recovery, and global operations.

Phases may overlap only when tasks are independent and do not create conflicting schema, API, or branch changes. Dependency order and production safety take precedence over parallel activity count.

## 14. Definition of done

A capability is not complete until all applicable items are true:

1. Requirements and acceptance criteria are documented.
2. Domain ownership, permissions, and API contracts are defined.
3. Implementation is integrated with the actual shared account and relevant domains.
4. Database migrations are reviewed, ordered, reversible where feasible, and tested on a disposable database.
5. Unit, integration, authorization, concurrency, abuse, and regression tests pass.
6. CI passes on the exact commit being reviewed.
7. Mobile/responsive behavior and accessibility are verified.
8. Operational monitoring, audit, rollback, and failure handling exist.
9. Production migration/deployment has explicit approval and verification.
10. Real device or provider acceptance is completed where required.

Track statuses separately: **Designed → Implemented → Integrated → Tested → Production deployed → Verified**. A draft PR, green source-only workflow, or GitHub mergeable flag is not proof of production readiness.

## 15. Existing work and migration policy

- Preserve the existing repository, production database, deployment, and Unity project. Do not create a parallel UCENO product or a second user identity system.
- Audit and reconcile existing roadmap/capability documents (including prior UCENO Social roadmap and capability audit) rather than replacing them blindly.
- Review current PRs as a dependency graph. Do not merge stacked PRs independently of their required base branches or merge based only on GitHub's mergeable flag.
- Do not apply migrations, alter production secrets, activate payments/escrow, publish Addressables, deploy production, or build/release an APK as part of adopting this document.
- Preserve the existing full-quality Virtual World requirements and unresolved release gates.
- Record all conflicts between this architecture and existing code as explicit ledger items with evidence and a safe resolution plan.

## 16. Governance decision

This document is the proposed master product and engineering architecture for UCENO. New feature proposals and work plans must map to one product division, one or more shared platform capabilities, relevant cross-domain journeys, and measurable acceptance criteria.

The first implementation action is a repository-backed architecture reconciliation and requirements ledger update. Do not treat this document's existence as evidence that the product capabilities are implemented.
