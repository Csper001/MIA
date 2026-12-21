# Launch follow-up: pricing and creative photo editing (draft)

## Pricing research before enabling mobile purchases
- Compare U.S. App Store listings for home-design tools and general photo-editing tools, including Remodel AI, Home AI/room redesign products, Remini, Facetune, and Photoleap; verify exact publisher/product identity.
- Record free trials/credits, weekly/monthly/annual subscriptions, consumable packs, recurring credit replenishment, retry/refund rules, quality or resolution limits, and effective cost per completed generation. Separate listed prices from known quotas; mark unknowns.
- Benchmark against Mia's actual generation cost, failure/retry overhead, storage, support and applicable Apple commissions. Decide between consumable credits and recurring plans only after evidence; retain spending safeguards and free-only launch first. No purchase feature or price is authorized by this note.
- Verify current App Review in-app purchase rules before implementation: https://developer.apple.com/app-store/review/guidelines/

## Broaden positioning while retaining Mia Home AI identity
- Suggested draft positioning: “Redesign your spaces. Explore personal style. Reimagine your photos with AI.”
- Supported creative examples to test: home/interior/exterior redesign, outfits, hair and makeup, portrait styling, and imaginative photo transformations. Keep examples truthful and avoid medical, body-change, or cosmetic-outcome promises.
- Update consent text, privacy disclosures, App Store listing and support/terms to cover both home and personal-photo edits. Require permission to upload and edit people's likenesses; prohibit deception/impersonation, harassment, non-consensual intimate imagery, exploitation, and other unlawful or harmful uses. No identity or sensitive inference. Apply provider content safeguards and avoid presenting AI output as proof of a real event or actual attainable appearance.
- Retain explicit pre-generation disclosure that the selected photo/instructions are shared with OpenAI for the requested edit and results are saved to private account-linked storage. Explain account deletion and retention accurately, and include accessible privacy and support links.
- Review the actual data flow, age-rating and moderation needs, and relevant privacy/publicity rights; get qualified legal review of final language as needed. A disclaimer alone does not establish compliance.
- References: https://developer.apple.com/app-store/review/guidelines/ ; https://openai.com/policies/usage-policies/ ; https://openai.com/policies/service-terms/

These are follow-up items, not active pricing or published legal terms. Prioritize tested free-only App Store submission as the immediate milestone.

## Research snapshot — December 20, 2026 (U.S. storefront)
Published offers, not live account-specific checkout quotes:
- [Home AI by HUBX](https://apps.apple.com/us/app/home-ai-ai-interior-design/id6464476667): $4.99–$14.99 weekly and $19.99–$39.99 yearly; trial offer listed; equivalent render quota unknown.
- [Remodel AI by ReImage AI](https://apps.apple.com/us/app/remodel-ai-home-design/id6446040791): $4.99–$9.99 weekly, $6.99–$9.99 monthly, $39.99–$89.99 yearly; limited trial per developer FAQ, exact quota not verified.
- [Remini](https://apps.apple.com/us/app/remini-ai-photo-enhancer/id1470373330): $4.99–$7.99 weekly Lite, $9.99 weekly Pro, $9.99 one-month listing; equivalent generation quota unknown.
- [Glow](https://apps.apple.com/us/app/glow-ai-video-photo-effects/id6475712447): weekly $1.99–$3.99, Basic monthly $4.99, and credits (50/$0.99, 250/$4.49); conversion from credits to comparable full image edits not established.
- [Lumia](https://apps.apple.com/us/app/lumia-ai-photo-editor/id6757132420): starter credits $3.99, Pro monthly $9.99; starter credit count not verified.
- [Remodel AI Studio](https://studio.remodelai.io/pricing) (separate web product): 30 basic credits $9.99, 100 $19.99; Pro renders use four credits.
- Recommendation: start with three welcome credits and no mandatory subscription. Offer non-expiring consumable packs via Apple IAP only once generation costs, conversion, refund controls, pricing and purchase verification are validated. Keep one credit per successfully delivered edit across home and creative modes as the proposed simple model. Do not advertise a paid price until approved; test cost for each scope and aspect ratio before finalizing packs.
- Review [Apple IAP rules](https://developer.apple.com/app-store/review/guidelines/) and [Small Business Program](https://developer.apple.com/app-store/small-business-program/) eligibility; the 15% rate requires approved enrollment.
- OpenAI [image API docs](https://developers.openai.com/api/docs/guides/image-generation) and [retired model notice](https://developers.openai.com/api/docs/models/gpt-image-1.5): verify Render's configured model and use actual usage counters to measure per-edit costs. The staged fallback has been updated without overriding the live environment.

## Implementation status
- Mobile scope picker and consent flow implemented behind opt-in flag; App Store listing draft in app-store-creative-listing-draft.md.
- Backend feature changes isolated in draft PR #12; existing public generation, payment and deletion gates remain unchanged. Backend and app flags must be coordinated only after release readiness, actual device testing and content/privacy review.

## Private creative TestFlight path and cost measurement

- The dedicated EAS profile `creative-testflight` has public accounts and account deletion disabled; existing `testflight` and `production` profiles remain unchanged. It has an independent update channel.
- Before building: verify and deploy the staged backend with public mobile and paid purchases disabled; enable only the private beta scope flag for existing verified testers after reviewing the five-attempt allowance and durable daily/monthly limits. Keep the account-deletion launch work separate. Do not publish broader features until private device testing and policy review pass.
- Before any paid API work: verify the configured image model and establish the approved maximum spend. New creative requests use the existing tester slot; a refused/failed beta request can consume an attempt. Public reserved credits are refunded on safety rejection or upstream failure.
- Exercise home, portrait/full-body and creative modes on permissioned non-sensitive example photos with one attempt per mode; capture only the model, dimensions and usage counters from server logs. Validate consent refusal and invalid scopes with mocked requests. No actual image or text needs to be kept in cost logs.
- Check the moderation endpoint model remains supported; the text-only screen uses OpenAI's free moderation API, with failures preventing an image call. Verify provider image safeguards, age and reporting rules before public release. This does not establish complete compliance.
- After model costs are measured, compare small consumable packs with applicable Apple proceeds, storage, failed generation overhead and trial conversion. No paid purchases or pricing are live.

## December 21 — approved brand and private beta refinement
- Brand expansion: **Mia — My Imagination Assistant**. Tagline: **Imagine it. Make it yours.** Retain the existing Mia Home AI listing name, bundle identifier, and website for now; trademark/name availability and final store positioning remain subject to review.
- Replace repeated legal checkboxes with a separate, one-time explicit AI-sharing grant (account/device scope; policy version and timestamp). Retain the brief rights reminder before every generation, accessible privacy/terms links and withdrawal in Account; verify on device before public release. A server-side consent/audit mechanism and legal/privacy review remain public-release considerations.
- Observed one successful 1024×1024 private image request using `gpt-image-2`: 1452 image input tokens, 164 text input tokens, 781 image output tokens. At published standard rates ($8/$5/$30 per million respective tokens), estimated model cost $0.035866. Not a billing receipt or representative average; no hosting, storage, failed requests or other per-user overhead included. Source: https://developers.openai.com/api/docs/pricing?image-pricing-expanded=true&latest-pricing-expanded=true&site_locale=en . Measure other modes and dimensions, and test replacement for deprecated model before pricing or wider release.
- App Store display name, native dependencies, public generation flags and purchases remain unchanged. Set local iOS build number to 3 (the latest verified TestFlight build); the existing private profile auto-increments it to 4 for the next new build. Do not re-run the same commit if Apple already has build 4; sync remote version management when authenticated in Expo.
