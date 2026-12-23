# Apple in-app purchase preparation

This is a draft, not a live payment path. Do not change the current release or web checkout gates.

- Proposed consumable: `com.miahomeai.mobile.credits3`, three render credits, target US price $4.99 (confirm in App Store Connect).
- Owner must complete Paid Apps Agreement, banking and tax forms, and confirm app/product tax category.
- Create the consumable in App Store Connect and implement native StoreKit purchase flow with the signed-in account UUID as appAccountToken.
- Install and pin Apple's official server library, configure trusted Apple root certificates, the exact bundle ID and production Apple app ID; use separate sandbox and production verification.
- Integrate the verifier with authenticated backend endpoint, grant credits only via a transactional ledger with a unique environment+transaction ID, enforce ownership and reject replay across accounts. Never accept credit amount or price from client.
- Handle signed App Store server notifications and refunds/revocations idempotently; reconcile purchase state and restore interrupted delivery. Finish StoreKit transactions only after confirmed delivery.
- Validate signed real sandbox transactions end-to-end, duplicate delivery, refunds, identity mismatch, network failures, credit balances and existing free limits.
- Submit the first in-app purchase with a new app version for Apple review. Activate only after approval and verification. No paid web checkout until appropriate tax obligations are resolved.
