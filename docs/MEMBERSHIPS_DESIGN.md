# NOKHBA CINEMA — Memberships & Discounts (Design Draft)

**Status:** planning only. This document does not activate memberships, charge users, create database objects, or change production.

## Product decision

Build a transparent membership and loyalty system for NOKHBA CINEMA. The permanent free membership is a core product promise: anyone may keep a free account for life, with no expiry, no automatic conversion to a paid plan, and no charge for remaining a free member.

The lifetime promise applies to the free account and the basic features/content explicitly designated as free. It does not promise unlimited use of costly AI generation, third-party services, or paid creative features. Any fair-use limits must be visible, understandable, and applied without removing access to the basic free experience.

Paid plans are optional upgrades. Do not advertise prices, discount percentages, AI-generation quotas, or paid lifetime access until operating costs, provider limits, payment operations, and legal terms are verified.

### Proposed membership levels

1. **Free — عضوية مجانية مدى الحياة:** permanent free account; browse public content and use features explicitly marked free. It never expires and is never automatically charged or upgraded.
2. **Silver:** optional monthly paid membership with configurable member discounts and offers.
3. **Gold:** optional annual paid membership with a better value proposition, subject to approved pricing.
4. **NOKHBA VIP / المشترك الدائم:** a loyalty status earned after six consecutive successfully paid renewal periods. The loyalty badge can remain on the account, while paid discounts and paid features require an active eligible subscription. A missed/failed payment pauses paid entitlements; a grace policy must be published before launch.

Do not sell a paid “lifetime” product in the first release. It creates an indefinite service obligation before long-term costs and service continuity are known. This restriction does not affect the permanent free membership promise.

## Discount rules

- Store discount rules centrally and evaluate them on the server for each eligible purchase.
- Support fixed-amount and percentage discounts, plan eligibility, start/end dates, per-user limits, global redemption limits, and minimum order/service amount where applicable.
- Coupons are single-use or limited-use according to their configuration; do not stack discounts by default.
- Show the original price, discount, final price, and eligibility before confirmation.
- Do not allow discounts to reduce a transaction below its configured minimum or create a negative amount.
- Keep the discount rate configurable; do not hard-code promotional percentages into the public frontend.

## Subscription lifecycle

Use explicit states: `pending_payment`, `pending_review`, `active`, `past_due`, `cancelled`, `expired`, and `refunded`.

- The free membership does not require payment and does not enter a paid subscription lifecycle.
- A user request or uploaded receipt is not proof of payment.
- Manual payment remains pending until an authorized admin verifies it against the actual payment record.
- If a payment provider is added later, accept confirmation only from a verified server-side webhook or provider API; validate signatures and idempotency.
- No automatic renewal in the first release. Renewal requires a clear user action and confirmation.
- Record who approved/rejected a payment and when; never expose internal payment evidence to other users.
- Publish cancellation, refund, expiry, and grace-period rules before accepting money.

## Security and data model (proposal only)

Potential entities:
- `membership_plans`: plan key, public name, billing interval, price/currency, active flag, feature/discount configuration; include a non-billable free plan.
- `user_subscriptions`: user id, plan id, lifecycle state, period start/end, renewal count, cancellation timestamps. Represent the free membership without an expiry or payment obligation.
- `payment_attempts`: subscription/user reference, amount/currency, method, status, provider reference, reviewer and timestamps; never store full card data.
- `discount_rules`: eligibility, amount/rate, validity window, limits, stacking policy.
- `coupon_redemptions`: coupon/rule, user, order/service reference, applied amount, timestamp.
- `membership_audit_log`: actor, action, target, timestamp, and minimal change metadata.

Security requirements:
- Derive the user identity from a verified server-side auth session, never from a client-supplied user id.
- Users may read only their own subscription and payment status. They cannot directly set plan, payment, verification, VIP, or discount fields.
- Admin authorization must use a trusted server-side role source, not editable user metadata.
- Enable RLS on exposed tables and use least-privilege policies. Keep service-role and payment secrets server-side only.
- Calculate and apply entitlements/discounts on the backend. Frontend display is informational and never authoritative.
- Add rate limits, input validation, audit trails, and idempotency to payment verification and redemption actions.

## Architecture and project boundaries

- Keep NOKHBA CINEMA independent from the NOKHBA shopping site, NOKHBA-STUDIO-DEV, and Islamiyat.
- The static cinema frontend must never contain payment secrets, service-role keys, or private application keys.
- A server-side endpoint must authenticate the user, check the subscription, calculate the discount, and call any protected service.
- The existing NOKHBA AI CORE may be used for AI requests after the separate cinema integration is verified; it is not a payment processor or subscription database by itself.
- A Cinema-specific database/backend must be identified and reviewed before schema changes. Do not reuse the Islamiyat database or an unidentified/inactive Supabase project for cinema membership data.

## Release sequence

1. Confirm the Cinema authentication and database target; inspect existing RLS and migrations.
2. Build a non-production membership UI and read-only plan catalogue, clearly showing the permanent free tier.
3. Implement backend subscription checks and admin payment review.
4. Add tests for free membership permanence, ownership, privilege escalation, expired paid plans, duplicate webhooks, coupon limits, and currency/amount calculations.
5. Test on Android and with sandbox/test payments only.
6. Publish only after owner approval, verified payment operations, privacy/terms/refund copy, and successful security checks.

## Launch gates

- Free membership permanence and its included basic features clearly documented.
- Prices, discount rates, and paid quotas approved after cost analysis.
- Payment method and merchant account verified.
- Terms, privacy notice, cancellation/refund rules published.
- RLS and backend authorization reviewed.
- No secrets in Git history or browser bundles.
- No production deployment or real-money collection before explicit approval.
