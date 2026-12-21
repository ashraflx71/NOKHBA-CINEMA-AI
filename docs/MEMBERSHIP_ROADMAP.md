# NOKHBA CINEMA — Membership and paid-film roadmap

## Product decision

- Keep a permanent free catalogue available to every visitor.
- Offer an optional monthly membership for films that NOKHBA is explicitly licensed to distribute through a subscription video-on-demand (SVOD) service.
- Keep any separately licensed pay-per-view title outside the membership unless its licence expressly includes it.
- Do not interrupt a member's film playback with advertisements.
- Do not imply that membership grants rights to films that NOKHBA does not own or license.

## Verified starting point (2026-12-21)

- The public site is currently a static HTML/CSS/JavaScript application.
- The inspected home page has no account, sign-in, membership, checkout, or payment flow.
- The current cinema Worker handles archive search and metadata routes only.
- The separate AI gateway is documented as owner-only and intentionally not public; it is not a customer identity or membership service.
- No subscription/payment integration or entitlement database was found in the inspected files.
- This document is a plan only. It does not activate accounts, charge customers, change playback, or publish paid films.

## Required implementation phases

### Phase 0 — rights and commercial readiness

Before listing a paid title, record the rights holder, licence evidence, permitted countries, term, streaming/SVOD permission, subtitle/dubbing permission, advertising restrictions, and any DRM or hosting requirements. Reject a title if these rights are unclear.

Before choosing a payment provider, verify that it currently onboards an Egypt-based individual/business in the project's actual legal status, supports recurring monthly payments and refunds, documents fees and payout currency, and does not require a paid plan or credit-card commitment that the owner has not approved. Do not collect payments until provider eligibility and applicable Egyptian legal/tax obligations are confirmed.

### Phase 1 — customer accounts and identity

- Select a maintained identity solution that supports public customers; Cloudflare Access owner-only policy is not suitable as the public membership system.
- Use server-verified identity. Never trust an email, user ID, role, or membership flag supplied by browser JavaScript.
- Add account creation, sign-in, sign-out, email verification, account recovery, and account deletion/data export processes.
- Define a privacy notice and retain only the minimum account data required.
- Add automated tests for unauthenticated access, invalid/expired sessions, account isolation, and abuse/rate limits.

### Phase 2 — subscription and payment lifecycle

- Store membership status and provider customer/subscription identifiers server-side.
- Activate or renew membership only after verifying a signed provider webhook or authoritative server-to-server status.
- Handle pending, active, past-due, cancelled, refunded, chargeback, and expired states explicitly.
- Make webhook processing idempotent; reject forged, replayed, or incorrectly signed events.
- Never store card numbers or security codes.
- Provide clear price, billing interval, renewal date, cancellation method, refund terms, and customer support contact before checkout.
- Do not expose provider secrets or privileged API keys in static site files.

### Phase 3 — content entitlements and playback

- Keep free titles accessible without an account where their licences permit it.
- Check paid-title entitlement on the server for every protected playback session or media URL issuance.
- Use short-lived signed playback URLs/tokens where supported by the licensed host; do not rely on hiding a button or JavaScript flag.
- Enforce territory, expiry, concurrency, and device limits only where contractually required and technically supported.
- Do not bypass DRM, paywalls, download restrictions, or a rights holder's access controls.
- Preserve the existing player; integrate entitlement checks around it rather than rewriting it without a demonstrated need.

### Phase 4 — test, pilot, and release

- Test the full lifecycle with provider sandbox/test mode and test accounts; no real charges during development.
- Verify that free viewing remains available and cancelled/expired accounts lose paid access at the correct time.
- Test refunds, failed renewals, duplicate webhooks, invalid signatures, account takeover protections, and mobile playback.
- Launch only after rights, payment eligibility, legal disclosures, security checks, and owner approval are complete.

## Cost and release guardrails

- Prefer existing free-tier infrastructure where it meets security and legal requirements.
- No new paid service, paid credits, card entry, production payment activation, or public paid catalogue without explicit approval.
- A free tier is not unlimited; check current quotas and limits before choosing storage, databases, identity, or media delivery.
- Do not claim a feature is live until the deployed production flow has been tested end to end.

## Open decisions (must be verified, not guessed)

1. Which public identity provider is eligible and sustainable for this deployment?
2. Which payment provider can legally onboard the owner in Egypt and support recurring billing?
3. What legal/business/tax requirements apply to this specific paid streaming activity?
4. Which titles have written SVOD rights for the intended countries and subtitle rights?
5. Which licensed media host can enforce access without exposing unrestricted source files?

## Arabic films and series catalogue expansion

The editorial catalogue should cover Arabic and international works without implying that a listing grants streaming rights.

### Planned catalogue sections

- Arabic films: Egyptian, Levantine, Gulf, and Maghrebi cinema.
- Arabic series: Egyptian, Syrian, Gulf, Levantine, and pan-Arab productions.
- International series with Arabic subtitles or dubbing only where localization rights and subtitle quality are verified.
- Arabic classics, documentaries, animation, and cultural programming where the relevant rights permit the intended use.

### Rights-first acquisition routes

- Approach rights holders and authorized distributors directly for written AVOD (ad-supported), SVOD (subscription), or TVOD (rental/purchase) permissions as applicable.
- Potential industry contacts to investigate, not pre-approved suppliers: Rotana Studios for Arabic film catalogues; Aroma Studios for Egyptian films and series. Availability, pricing, territory, exclusivity, and SVOD permission must be confirmed title by title.
- A public video on YouTube, a broadcaster's channel, or a streaming service is not permission to copy, embed, download, rehost, monetize, or translate it.
- For works offered through an official player, embed only where the provider's terms and rights expressly allow it; otherwise link to the official viewing page and do not gate or monetize that external playback as NOKHBA content.
- Public-domain status and commercial reuse must be checked under the law applicable to the work and territory; do not assume that age or an online upload makes a film free to use.

### Metadata required for every title

Record title, original title, production country, year, language, synopsis source, rights holder, distributor, licence document reference, permitted territories, permitted platform/use (AVOD/SVOD/TVOD), licence start/end dates, subtitle/dubbing rights, poster/artwork licence, playback/hosting restrictions, and review status.

A title remains unpublished or marked “official link only” until its rights status is verified. Never advertise a title as “included with membership” unless the signed licence expressly permits SVOD for the intended territory and term.
