# NOKHBA CINEMA — Video Provider Free-Tier Audit

**Review date:** 2026-12-05  
**Scope:** Research only. No provider is enabled by this document.

## Decision

Keep video generation disabled by default. Do not add a provider key, billing method, paid fallback, or automatic provider routing until the provider passes the gates below and the project owner explicitly approves the credential setup.

The existing Cloudflare Workers AI free allocation is 10,000 Neurons per day. Cloudflare's Workers AI-hosted model catalog is distinct from its broader unified catalog, which also lists third-party providers and video models. A model appearing in the broader catalog is not evidence that it is included in the Workers AI free allocation. Confirm the actual provider and price for every model before use.

## Candidate assessment

| Candidate | Current evidence | Decision |
|---|---|---|
| Cloudflare Workers AI | Official pricing page documents 10,000 Neurons/day on Workers Free. The Workers AI model catalog is separate from the broader unified model catalog. | Keep as first choice for script text and supported tasks. Do not assume it supplies free video rendering. |
| Agnes AI video API | A third-party comparison updated in late November 2026 reports a free video Flash model, around one request per minute, and describes the offer as a limited-time promotion. | Research candidate only. Not approved as permanent-free; verify official terms, data use, output rights, quota, and endpoint stability before any integration. |
| Zhipu BigModel / CogVideoX-Flash | Third-party current comparisons report a free model listing, but public quota and rate limits are not clearly established in the evidence reviewed here. | Research candidate only. Do not route traffic or store a key until official pricing and terms are verified. |
| Self-hosted open video models | Open-weight options exist, but practical generation generally needs a capable GPU or rented compute. | Not suitable as a zero-cost hosted backend for this Android-first workflow unless suitable free compute is independently verified. |

## Required approval gates

A provider can be activated only after all of these are documented:

1. Official provider documentation confirms the exact model, API endpoint, free quota, rate limits, and whether the free allowance renews.
2. No payment card, paid upgrade, prepaid credit, or automatic billing is required for the intended usage.
3. Terms permit the intended publishing and monetization use; watermark and attribution rules are understood.
4. Data retention, training use, privacy, geographic restrictions, and account eligibility are reviewed.
5. The API key is stored only as a server-side secret. Never put it in HTML, JavaScript delivered to browsers, Git, logs, or public configuration.
6. Requests have hard duration, size, concurrency, and daily limits. Paid fallback and automatic billing remain disabled.
7. A test branch passes security review and tests before any production activation.

## Production boundary

- No provider key or secret is created or changed by this audit.
- No Cloudflare account setting or production deployment is changed.
- The homepage and `main` branch remain untouched.
- Video provider integration remains disabled until separate approval.
- If no provider passes the free-tier gates, continue with script preparation, storyboards, licensed still assets, captions, narration, and programmatic editing/assembly without claiming that AI text-to-video is active.

## Research references

- Cloudflare Workers AI pricing: https://developers.cloudflare.com/workers-ai/platform/pricing/
- Cloudflare Workers AI-hosted model catalog: https://developers.cloudflare.com/workers-ai/models/
- Cloudflare broader AI model catalog: https://developers.cloudflare.com/ai/models/
- Independent current comparison of free video APIs (use only as a lead; verify against official provider terms): https://aifree.dev/learn/free-video-generation-api
