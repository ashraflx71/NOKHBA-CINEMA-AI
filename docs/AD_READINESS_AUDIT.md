# NOKHBA CINEMA — advertising readiness audit

Audit date: 2026-12-21  
Scope: inspect the current `main` homepage, film library, Worker routing, and licence helper. This is a code-level readiness review, not a legal opinion or a live ad-network approval.

## Findings

### Advertising UI
- `index.html` contains no advertising slot, ad-network script, consent control, or ad-status logic.
- `movies.html` contains one clearly labelled `.ad-slot` placeholder that explicitly says no advertisement is active. It is a visual placeholder only; it does not load ads or generate revenue.
- The placeholder is located below the film cards, not inside the player. Keep future ad placements outside the playback frame and never interrupt playback.
- Do not add a real ad tag until the site, content rights, privacy disclosures/consent requirements, and ad-network eligibility have been reviewed.

### Membership and ad-free state
- The inspected public homepage has no customer registration, sign-in, membership checkout, or subscription-state UI.
- The existing Worker routes only archive search and metadata requests; it is not a customer identity, payment, or entitlement service.
- No client-side switch or local-storage flag can safely grant ad-free membership. Future ad suppression must rely on a server-verified subscription state.

### Catalogue and rights
- The homepage links featured titles to official Blender project pages and displays licence attribution. This is a useful provenance starting point, but it is not a title-level commercial distribution agreement with every downstream platform or territory.
- The film-library page explicitly says archive results are preliminary, that a public upload does not prove the uploader owns the rights, and that playback remains suspended pending review.
- The licence helper accepts selected Creative Commons and public-domain licence URL patterns. A matching URL alone does not establish that the uploader owns the work, that the licence applies to all included assets, or that commercial streaming/advertising is permitted in every target territory.
- Creative Commons NoDerivatives (BY-ND) licences do not grant permission to publish adapted translations/subtitles by default. Check separate subtitle/dubbing permission before localizing a BY-ND work.
- The current page itself says Arabic subtitles have not been verified for several listed films. Do not market them as Arabic-subtitled until a human has checked subtitle completeness, synchronization, and rights.

## Safe implementation order

1. Build and maintain a per-title rights ledger: owner/authorized licensor, evidence reference, territories, term, AVOD/SVOD/TVOD permissions, subtitle/dubbing permission, poster/image rights, hosting/player restrictions, and reviewer/date.
2. Keep unverified titles in official-link-only or unpublished state. Do not monetize them.
3. After the catalogue and site-content review, apply to a suitable ad network and wait for explicit approval. Until then, leave the existing placeholder visibly inactive.
4. Only after a customer identity and server-side entitlement service exists, suppress every ad placement for a verified active member. Do not use a browser-provided role or membership flag.
5. Test free viewing, member ad-free viewing, expired/cancelled membership, blocked/unverified titles, mobile layout, consent handling, and ad placement isolation from the player.

## Current decision

**Not ready for live advertising or paid membership.** The site has an inactive ad placeholder, no customer membership system, and no title-by-title commercial rights ledger exposed in the inspected UI. No ad scripts, payment integration, credentials, production settings, or live deployment were changed by this audit.
