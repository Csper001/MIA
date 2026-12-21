# App Store listing draft — broader creative photo release

Do not submit this description or screenshots until the creative modes are actually enabled and proven in the submitted binary.

**Name:** Mia Home AI
**Subtitle:** AI Photo & Home Makeovers

Meet Mia — My Imagination Assistant.
Imagine it. Make it yours.

Redesign your spaces. Explore personal style. Reimagine your photos with AI.

Upload a photo, describe your vision, and let Mia create a visual concept.

- Home & spaces: Explore rooms, remodels, exteriors and landscaping.
- Personal style: Try creative outfit, hairstyle, makeup and portrait concepts, including full-body styling.
- Creative photos: Imagine different backgrounds, artistic portraits, fantasy scenes and pet photo transformations.
- Compare before and after, refine your creation, and revisit saved makeovers in your private account.

Eligible newly verified accounts receive three welcome makeovers at launch. No subscription or paid purchase is required in the free-only launch. Do not describe paid packs as available until Apple IAP is implemented and approved.

Use only photographs you have the rights and permission to upload and edit. Before the first edit, explicitly allow Mia to send selected photos and editing instructions to OpenAI for AI editing and safety checks. You can review privacy information and withdraw this permission in Account. You must still have permission to share and edit each individual photo. AI results are creative illustrations, not construction plans, medical advice, or guarantees of real-world appearance.

Privacy and support: https://miahomeai.com/legal

## Release checklist
- New scope picker is gated by EXPO_PUBLIC_CREATIVE_PHOTOS_ENABLED and native auth/generation. Public backend requires MIA_CREATIVE_PHOTOS_ENABLED and existing customer gates; private beta requires MIA_CREATIVE_BETA_ENABLED, verified tester access, existing five-attempt allowance, and enhanced v2 consent. Both backend feature flags default off. The private creative-testflight build profile keeps public accounts off and has a separate update channel.
- Coordinate backend/API and mobile version before enabling. Test personal portrait and full-body outfit, creative background and fantasy, home regression, before/after, refinement, gallery, one-time versioned AI-sharing permission (same account/device), account switching, consent revocation, declined sharing, unrecognized scope and unsafe requests. Confirm credits are refunded on technical failures and test cost/latency for portrait and landscape as well as square.
- Confirm actual model, usage costs, App Store age rating, privacy disclosure, applicable likeness rights and final legal terms. Text screening and provider image safeguards are not a complete moderation system; verify provider safety and abuse/reporting workflow; never send known or suspected CSAM to general moderation.
- Update screenshots with original/permissioned home and personal creative examples. Do not advertise disabled functionality.
