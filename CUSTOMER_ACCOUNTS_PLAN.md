# Mia customer accounts and credits

## Approved product experience
- Passwordless email signup with verified magic link.
- Three free makeovers for each new verified customer, subject to anti-abuse controls and a global free-trial spend cap.
- Provisional $5 package adds three makeover credits after verified payment; keep live payments disabled. Native iOS purchases require a separately reviewed Apple sandbox implementation.
- Credits persist across devices.

## Security and architecture requirements
- Use managed authentication (e.g., Supabase Auth) and durable transactional database (Postgres).
- Verify authentication tokens on the server; never trust a browser-supplied user ID or credit balance.
- Atomically reserve and decrement credits for each generation; ensure retry-safe request IDs and clearly defined refund behavior on failures.
- Enforce a global daily free-trial limit and per-account limits; email verification alone cannot prevent repeated signups.
- Link Stripe Checkout Sessions to the authenticated user on the server and grant credits only from signature-verified, idempotently processed webhook events.
- Keep the shared Basic-auth beta protection until authentication, webhook processing, and credit checks are tested end to end.
- Do not activate the current prototype /api/checkout endpoint in production until durable account and credit enforcement exists.
- Do not commit secret keys, service-role credentials, or webhook secrets.

## Launch verification
1. Verify signup and magic link on mobile.
2. Confirm exactly three free renderings per new verified account, including simultaneous requests; reject the fourth without calling the image provider. Verify failed attempts restore credits without bypassing global attempt caps.
3. Verify checkout cancellation grants no credits.
4. Verify one successful sandbox payment grants exactly three credits, including repeated webhook deliveries.
5. Confirm credits persist across sessions/devices and zero balance blocks generation.
6. Confirm password-protected beta and cost caps remain in place until launch readiness.
