# Agnes AI for NOKHBA Advertising — Evaluation and Safe Integration Plan

**Status:** evaluation only; no provider calls enabled  
**Date:** 2026-12-12  
**Target:** NOKHBA CINEMA AI advertising workflow

## Decision

Evaluate Agnes AI as an optional provider for commercial-ad creative work. Do not make it a required dependency and do not replace NOKHBA AI CORE or existing local workflows.

The initial product experience should be **text-first**: the user enters a product/service description and the system prepares an ad brief, script, shot list, captions, and prompts. Image/video generation is a separate, explicitly requested step.

## Evidence and uncertainty

- Agnes AI's current public website advertises a Free API and showcases Agnes Video 2.5 and Agnes Image 2.5 Flash: https://agnes-ai.com/
- The public GitHub model catalog currently documents an older API snapshot, including `agnes-video-v2.0`, asynchronous video task creation, and a `video_id` polling flow: https://github.com/AgnesAI-Labs/AgnesAI-Models
- The public catalog warns that model availability, quotas, rate limits, and pricing can change. Its older reference table lists a low free/default video request rate, but it does not establish today's exact model access or a permanent unlimited allowance.
- Therefore, **do not hard-code the older model identifier or claim unlimited free video**. Confirm the exact model ID, request schema, price, quota, retention, and commercial-use terms in the authenticated Agnes platform console and current model documentation before enabling production requests.

## Current model/API correction (checked 2026-12-12)

The newer public AgnesAI-Labs model reference in the official `AgnesAI-Labs/skills` repository supersedes the older `agnes-video-v2.0` snapshot above:

- Text: `agnes-2.5-flash` at `POST /v1/chat/completions`.
- Image: `agnes-image-2.5-flash` at `POST /v1/images/generations`.
- Video: `agnes-video-2.5` and `agnes-video-2.5-flash` at `POST /v1/videos`.
- Video 2.5 is asynchronous. Use the returned `video_id` and poll the documented `/agnesapi?video_id=...&model_name=...` route; stop on terminal `completed` or `failed` status.
- The published reference lists standard Video 2.5 as paid by output second ($0.025/sec at 720P, $0.040/sec at 1080P/1K, $0.055/sec at 2K). The Flash model is described as a limited-time $0/sec promotion at 720P. A promotion is not a permanent free-tier guarantee.

**Implementation rule:** If we later add an adapter, default only to `agnes-video-2.5-flash` behind a disabled feature flag and a strict owner-triggered quota cap, and only after the live Agnes console confirms the current $0 price, available quota, account eligibility, and commercial-use/data terms. Never silently fall back to paid `agnes-video-2.5`. If the free promotion or quota is absent, keep generation disabled and offer the no-cost local/text workflow instead. Do not call the provider as part of CI.

The model identifiers and polling guidance are sourced from the provider organization's newer public reference: https://github.com/AgnesAI-Labs/skills/blob/main/agnes-ai-models/references/model_catalog.md and https://github.com/AgnesAI-Labs/skills/blob/main/agnes-ai-models/SKILL.md. The published price/promotion and free/default video execution-rate reference is operational, changeable information; confirm in the authenticated platform console before any production request: https://github.com/AgnesAI-Labs/AgnesAI-Models/blob/main/docs/TOKEN_PLAN_FAQ.md.

## Staged implementation

### Stage 0 — no-cost local workflow

- Accept a product/service description without requiring image uploads.
- Prepare an Arabic ad brief, target audience, truthful benefit statements, CTA, scene plan, captions, and text-to-video prompt.
- Classify the idea as an advertisement using the existing deterministic production router where available.
- Ask for clarification rather than inventing product facts, prices, guarantees, or discounts.
- Keep the current local script and project-saving path available.

### Stage 1 — optional text generation

- Prefer the existing NOKHBA AI CORE route when its Cloudflare Access identity path is verified.
- Evaluate Agnes text generation separately; never expose an Agnes API key in browser code, static assets, logs, or Git history.
- Keep provider selection server-side and feature-flagged. The default must remain disabled until an owner-only end-to-end test passes.

### Stage 2 — image/video generation

- Use a separate server-side provider adapter behind the authenticated gateway.
- Require an explicit user action for each billable or quota-consuming generation.
- Start with one short, low-resolution text-to-video test after the current model identifier, parameters, quota, and billing state are verified.
- Treat video generation as asynchronous; persist only the provider task identifier and poll through a server-side, bounded endpoint.
- Never automatically retry a video-creation POST after a timeout or ambiguous response; a retry could create a second task.
- Do not enable image-to-video as a prerequisite. Text-to-video must work from the written ad brief alone.

## Security and cost gates

All of the following are required before activating provider requests:

1. Cloudflare Access authenticates the owner; the gateway validates the verified identity and exact allowlist.
2. Agnes API credentials are stored only as a Cloudflare Worker secret (for example, `AGNES_API_KEY`).
3. A server-side feature flag defaults to disabled (for example, `AGNES_VIDEO_ENABLED=false`).
4. The gateway pins the official HTTPS API host and fixed documented routes; redirects are not followed.
5. Validate request size, prompt length, model identifier, output dimensions, duration/frame count, and response size.
6. Apply per-user and per-IP rate limits, plus a separate daily generation cap.
7. No automatic background generation, no unattended retries, and no multi-scene fan-out by default.
8. Check the account's displayed price/quota before the first live request; stop if any charge or paid plan is required.
9. Never send passwords, API keys, customer records, private analytics, or unnecessary personal data in prompts.
10. Keep the provider disabled if commercial-use rights, data handling, or output ownership terms are unclear.

## Advertising quality and rights

- Product specifications, prices, availability, warranties, discounts, and performance claims must be sourced from current approved product data.
- Do not fabricate testimonials, endorsements, scarcity, before/after results, or guarantees.
- Use only user-owned, licensed, or provider-authorized visual/audio assets.
- Do not imitate a real person's voice or likeness without documented permission.
- Keep ad disclosures and affiliate/sponsorship disclosures visible where applicable.
- Require a human review before any public publication.

## Acceptance criteria

- A user can enter text only and obtain a complete Arabic ad brief and scene plan.
- The local workflow still works when Agnes is unavailable or disabled.
- No browser bundle or static file contains provider credentials.
- Unauthenticated and non-allowlisted requests are denied before provider calls.
- Invalid, oversized, or unsupported requests do not consume provider quota.
- One deliberate test request creates at most one provider task.
- Provider status and generated output are handled without exposing raw upstream errors or secrets.
- The user can preview and download the result before any publication.

## Current blocker

The merged Cinema gateway documentation explicitly keeps the gateway unavailable for public use until Cloudflare Access, the owner allowlist, the Durable Object rate limiter, and the server-side Cinema credential are configured and verified. Agnes integration must remain disabled until that identity boundary is operational.

## Official references

- Agnes AI website: https://agnes-ai.com/
- Agnes AI API platform: https://platform.agnes-ai.com/
- Agnes AI developer documentation: https://agnes-ai.com/doc/overview
- Agnes AI public model catalog: https://github.com/AgnesAI-Labs/AgnesAI-Models
- Existing NOKHBA Cinema gateway security notes: ../gateway/README.md
