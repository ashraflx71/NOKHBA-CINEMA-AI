# NOKHBA CINEMA — Automated Media Production Foundation

Status: architecture and implementation plan; no media-generation provider or production publishing is enabled by this document.

## Goal

Build a mobile-friendly production workflow for original cartoons, animation, Islamic educational films, documentaries, short films, and longer-form cinema. The workflow should automate repeatable production steps while keeping factual review, rights checks, security, and deployment boundaries explicit.

## Current baseline (verified on main)

- `studio.html` is a local project planner: it creates a basic script template, copies prompts, previews a user-selected local video, and stores up to 30 project records in browser localStorage.
- `create-video.html` is a local photo-to-short-video utility; it is not an AI text-to-video engine.
- The existing studio itself states that AI video generation requires an API integration.
- An isolated gateway proposal already exists in PR #13 (`feature/cinema-ai-core-gateway`). It requires configuration and runtime validation before it can be used; do not assume it is deployed.
- Existing PRs #14 and #15 concern PWA install behavior and image licensing. Keep this production foundation independent of those changes.

## Production pipeline

1. **Brief** — capture title, audience, language, genre, duration, aspect ratio, age suitability, source material, and intended distribution.
2. **Research and source ledger** — collect factual references for documentaries and Islamic educational works. Store source title, publisher, URL, access date, and the claims supported. Never invent hadith grading, Quran quotations, historical evidence, or scholarly attribution.
3. **Script package** — generate synopsis, outline, narration, dialogue, scene list, and a shot-by-shot storyboard. Mark fictionalized scenes and uncertain claims clearly.
4. **Asset plan** — create original character descriptions, visual prompts, sound requirements, and asset provenance records. Do not imitate living artists or use unlicensed characters, footage, music, voices, or celebrity likenesses.
5. **Generation adapters** — use a provider-neutral interface for image, video, speech, music/sound, and subtitle generation. Prefer Cloudflare Workers AI for tasks it actually supports. It must not be represented as a video generator unless a verified video model is available. Other providers may be used only after a confirmed free-tier review and explicit configuration; no paid provider may be silently activated.
6. **Assembly** — combine generated/licensed clips, narration, captions, transitions, and credits into exportable formats. Support resumable jobs and mobile-friendly output sizes.
7. **Quality gates** — run technical checks (file readability, duration, aspect ratio, audio levels, subtitle timing), safety checks, source checks, and rights/provenance checks. Islamic and documentary projects require an additional factual/source review.
8. **Delivery** — save a draft package and a production report. Publishing to a live site, social channel, or public library remains a separate approval action.

## Automation and safety rules

- Automate planning, drafting, storyboarding, generation, assembly, subtitles, internal QA, and reports when a verified provider is available.
- No provider key, app key, or secret may appear in browser code, repository files, prompts, logs, or generated reports.
- All provider calls must pass through a server-side adapter/gateway with per-app authorization, bounded inputs, rate limits, timeouts, and usage controls.
- Fail closed when provider configuration, licensing evidence, source evidence, or safety checks are missing.
- Do not switch to a paid service or incur charges without explicit user approval. Display estimated and actual usage when available.
- Preserve source and license metadata for every external asset. Prefer original generation and public-domain or appropriately licensed assets.
- Do not automatically publish, merge to main, deploy Workers/Pages, alter secrets, or change sensitive Cloudflare settings. Prepare reviewable outputs and isolated branches instead.
- Keep generated media drafts private until the owner approves distribution. Respect privacy and consent for uploaded faces, voices, and personal footage.

## Proposed job contract

A production job should contain:
- `jobId`, `projectId`, `appId`, `contentType`, `locale`
- `brief`, `audience`, `targetDurationSeconds`, `aspectRatio`
- `sourceLedger[]`, `assetLedger[]`, `scriptVersion`, `storyboardVersion`
- `providerPlan[]` (capability, provider, model, free-tier status, estimated usage)
- `status` (draft, researching, scripting, storyboard, generating, assembling, reviewing, ready, blocked, failed)
- `qualityReport`, `rightsReport`, `finalOutput`, `humanApproval`, `createdAt`, `updatedAt`

A public-release candidate must include a verified final video record (`assetId`, SHA-256, MIME type, duration, verification timestamp) that resolves to exactly one video asset in the asset ledger, plus an explicit approval record. The runtime adapter must verify the actual file bytes and derive the hash; the contract record alone does not prove that a file exists. The approval identity must come from authenticated server-side context, not an untrusted browser field.

Never store raw provider secrets in this contract. Store secret references only in server-side configuration.

## Implementation sequence

1. This architecture baseline and a safe, separate feature branch.
2. Inspect and test the existing PR #13 gateway before any integration; resolve missing runtime configuration only through separately approved settings changes.
3. Build a provider capability registry and job schema with no provider enabled by assumption.
4. Add script/storyboard generation through the approved NOKHBA AI CORE route, with Islamic/documentary source-grounding requirements.
5. Add licensed image/video/audio adapters only after provider capability, pricing, free-tier status, and terms are verified.
6. Add assembly/export and automated quality reports.
7. Connect Islamiyat only through a dedicated app identity and its own content/source rules; preserve its Supabase and existing application independence.
8. Run automated tests and security review; open a review PR. No merge or production deployment is included.

## Acceptance criteria

- The interface never claims a film was generated unless a real media file exists and passes validation.
- A text model response is labeled as a script or storyboard, not as a finished video.
- Every external asset has provenance and a rights status; missing evidence blocks public release.
- Public release is blocked unless a real final video file has been validated and its SHA-256 recorded, and an authenticated human approval is recorded.
- Islamic and documentary claims are traceable to sources.
- No secrets are exposed; unauthorized origins and malformed requests are rejected.
- Free-tier/paid status is explicit; paid calls are blocked without approval.
- Production deployment and public publishing require separate approval.
