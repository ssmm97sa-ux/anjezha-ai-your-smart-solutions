# Roadmap

## Cloud orders and administration
- [x] Enable Lovable Cloud and confirm the first administrator email.
- [x] Add private customer, order, attachment, payment, profile and role storage with row-level security.
- [x] Add validated server-side checkout saving, idempotency, private uploads and exact existing Ziina routing.
- [x] Add admin-only sign-in, Arabic order/customer management, manual Ziina reconciliation, verified revenue, search, filters and CSV export.
- [x] Assign the first administrator automatically when its Cloud user is created.
- [x] Test signed-out and authenticated non-admin denial, direct private-row/file blocking, checkout durability, admin sign-in and zero test revenue.
- [x] Verify all paid service-card routes and exact prices without charges; retain pending status for every test payment.
- [x] Clear all known production dependency advisories and rerun pricing, payment-safety, type and browser checks.
- [ ] Confirm actual FormSubmit inbox receipt; the draft checkout sent the real notification request, but inbox delivery is not observable here.
- [ ] Automated project security scanners cannot inspect drafts; rerun them only if the user later chooses to accept the draft. Do not publish automatically.

## Existing storefront safeguards
- [x] Preserve all 12 services, prices, creator scope, designs and existing Ziina links.
- [x] Keep checkout fail-closed until durable order saving exists.

## Pre-launch hardening
- [ ] Add durable checkout rate limits after confirmation of the ad-hoc database-backed tradeoff.
- [ ] Neutralize spreadsheet formulas in admin CSV exports and test risky inputs.
- [ ] Restrict private-data grants while preserving administrator and secure checkout access.
- [ ] Document the safe owner invitation path without creating an account or sending email.
