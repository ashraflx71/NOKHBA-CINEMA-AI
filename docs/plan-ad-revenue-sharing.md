# NOKHBA CINEMA — Ad Revenue Sharing Plan

Status: **policy draft restored; operational and legal decisions remain pending**.

This document records the project owner's previously stated commercial direction. It is not a signed partner agreement, a legal opinion, or evidence that advertising revenue is currently enabled.

## Agreed direction

- Reserve **10% of net advertising revenue** for the partner pool, calculated after the advertising provider's fees/commission.
- Divide that pool equally among partners who meet the agreed partner definition.
- For this plan, the owner's stated definition is that a partner remains active on an ongoing basis; eligibility, start/end dates, and dispute handling still need written agreement.
- Provide each approved partner with a private in-site account/dashboard.
- Reconcile and settle monthly using provider reports as the primary automated source.
- Permit more than one advertising format, subject to provider policy, user experience, privacy, and applicable law.
- Rights-holder agreements must expressly authorize the relevant commercial, ad-supported exhibition and the required hosting/internal playback, territories, languages/subtitles, artwork, and any adaptations. No content is published until evidence is reviewed and recorded in the catalogue.

## Calculation and reporting

Proposed calculation:

`Partner pool = 10% × (eligible gross ad receipts − provider fees/commission)`

The agreement must define treatment of refunds, invalid-traffic deductions, chargebacks, withholding/tax, currency conversion, rounding, minimum payout thresholds, unpaid balances, and reporting corrections. Do not count sponsorship or direct-sale income as advertising-provider revenue unless a separate written policy expressly includes it.

Provider statements are the reconciliation source, not a promise of guaranteed income. No provider has been selected or integrated as part of this plan.

## Decisions still required before launch

1. Select an advertising provider only after checking eligibility in Egypt, payout methods, minimum thresholds, content rules, and privacy/consent requirements. No paid plan or account upgrade is authorized.
2. Decide in a written addendum whether direct sponsorships are excluded from the 10% pool or included under a separate calculation.
3. Define partner admission, proof of identity/business status where lawful, inactive/disputed partner handling, equal-share denominator, joining/leaving dates, and unclaimed balances.
4. Obtain signed agreements defining rights, revenue calculation, reporting access, payment schedule, taxes, disputes, termination, and audit/correction rights.
5. Publish a privacy/cookie notice and implement any required consent controls before non-essential advertising or tracking.
6. Verify the actual payment method and legal/tax requirements for each payee before enabling payouts.

## Content and rights gate

The catalogue currently has no published items. This is intentional: an empty catalogue is safer than invented titles or unverified rights.

Each item must have documented evidence for:
- commercial exhibition and ad-supported use in each territory;
- hosting and internal playback;
- source/provenance and review date;
- audio, music, poster/artwork, and subtitle/adaptation rights where applicable;
- a real local media asset and safe same-origin `/media/` path.

A source being publicly accessible, marked public domain in one country, or carrying a Creative Commons label does not by itself prove all rights needed for commercial hosting and exhibition in Egypt. Review the exact asset licence and applicable territorial rights before approval.

## Current implementation boundary

- This file records policy only. It does not enable ads, create partner accounts, collect personal data, or initiate payments.
- The internal catalogue is currently empty; do not populate it with unverified titles.
- Backblaze B2 playback requires the Worker configuration variables `B2_ENDPOINT`, `B2_BUCKET`, `B2_KEY_ID`, and `B2_APPLICATION_KEY` as read by `b2-media.mjs`. The configured bucket name and application key must be set privately in Worker secrets/settings; never commit credentials or share them in chat. A key ID alone is insufficient.
- Verify live Worker configuration and a real authorized test object before claiming B2 playback is operational.

## Launch checklist

- [ ] Rights-holder agreement and asset-specific evidence approved.
- [ ] Catalogue record and local media/poster/subtitle files pass repository tests.
- [ ] B2 secrets match the exact variable names expected by the Worker.
- [ ] Authorized test playback, byte-range streaming, territory restriction, and failure behavior verified on the deployed Worker.
- [ ] Advertising provider selected and integration reviewed.
- [ ] Partner terms, dashboard access controls, privacy/consent, tax and payout process approved.
- [ ] Monthly reconciliation tested against a provider statement.
- [ ] Owner explicitly approves launch.

No advertising or payout launch is authorized by this document.
