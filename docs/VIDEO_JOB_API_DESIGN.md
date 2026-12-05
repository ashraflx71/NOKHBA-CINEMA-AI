# NOKHBA CINEMA AI — Video Job API Design

Status: design only. No video endpoint is deployed or enabled by this document.

## Goals
- Accept a title and idea without requiring user-uploaded images.
- Prepare a script and shot list before consuming video-generation quota.
- Generate multiple short clips asynchronously and assemble them into a longer film only when a supported assembly service exists.
- Keep provider credentials server-side and never expose them to the browser.
- Fail closed whenever the free-tier entitlement, provider configuration, quota, or output rights cannot be verified.

## Proposed public API (same-origin Pages/Worker backend)

### POST /api/video/script
Request:
```json
{
  "title": "A journey through the history of Alexandria",
  "idea": "A respectful educational documentary...",
  "language": "ar",
  "target_seconds": 60,
  "aspect_ratio": "16:9",
  "narration": true,
  "captions": true
}
```

Response:
```json
{
  "status": "draft",
  "script": "…",
  "scenes": [
    {
      "scene": 1,
      "duration_seconds": 8,
      "narration": "…",
      "visual_prompt": "…"
    }
  ],
  "estimated_clips": 8,
  "generation_requires_confirmation": true
}
```

This endpoint uses the authenticated Cinema-scoped AI Core text capability. The server, not browser code, supplies the Cinema credential. It must validate title/idea lengths, supported languages, target duration, and output schema. The browser must not receive or store the AI Core key.

### POST /api/video/jobs
Accept only a reviewed script/storyboard plus an explicit confirmation flag. Revalidate the draft server-side; do not trust client-supplied provider/model/price fields.

Response:
```json
{
  "job_id": "opaque-random-id",
  "status": "queued",
  "provider": "agnes",
  "model": "agnes-video-2.5-flash",
  "clip_count": 8,
  "resolution": "720P"
}
```

### GET /api/video/jobs/{job_id}
Return only the requesting user's job state and safe progress metadata:
- draft
- queued
- generating
- assembling
- ready
- failed
- quota_limited

A ready response may include a short-lived download URL only after the final file is actually available. Never expose upstream provider credentials, raw provider error bodies, or another user's job data.

### POST /api/video/jobs/{job_id}/cancel
Cancel only jobs owned by the authenticated user, when upstream cancellation is supported. Otherwise mark cancellation requested and stop further scene submissions.

## Provider adapter: Agnes Video 2.5 Flash (candidate, not enabled)
- Create: `POST https://apihub.agnes-ai.com/v1/videos`
- Poll: `GET https://apihub.agnes-ai.com/agnesapi?video_id={video_id}&model_name=agnes-video-2.5-flash`
- Model: `agnes-video-2.5-flash`
- Published Flash limits in the current public reference: 720P, 4–12 seconds per clip, asynchronous task.
- The current pricing page lists a $0/second Angel User Trial Price against a $0.025/second list price. Its notes say limited-time zero-price model trials apply to default users and do not apply to Agent Plan usage; the account bill and account eligibility are authoritative. Therefore do not label this provider free for this project until eligibility and $0 billing are verified in the actual account.
- No paid model or paid fallback is permitted. If the account is not eligible for the $0 trial, disable generation and explain that the free quota is unavailable.
- The provider API key must be held only in a server-side secret named `AGNES_API_KEY` (or an approved secret binding). Never place it in GitHub, HTML, browser JavaScript, logs, or user-visible output.
- Before activation, confirm provider terms, commercial-use rights, privacy/data retention, output ownership, quota, rate limits, and any watermark restrictions.

## Multi-clip film assembly
The candidate provider returns short clips, not a complete long-form film. A long-form deliverable requires:
1. A scene plan with clip lengths within the provider's supported range.
2. Consistent visual prompts and character descriptions across scenes.
3. Server-side storage for generated clips.
4. A trusted media assembly pipeline to concatenate clips, normalize audio, add captions/title cards, and encode MP4.
5. Final duration, resolution, audio, subtitle, and playback validation.

Do not promise narration, music, subtitles, MP4, or full-film assembly until the selected backend actually implements and tests each capability. Use only licensed/royalty-free audio and assets.

## Security and operational requirements
- Authenticate every endpoint; do not treat CORS as authentication.
- Use separate Cinema-scoped authorization and rate limits.
- Enforce per-user and per-project quotas before calling the provider.
- Add idempotency keys to job creation to prevent accidental duplicate billing.
- Bound prompt size, scene count, target duration, provider polling time, and output file size.
- Sanitize upstream errors; use exponential backoff for transient failures and respect Retry-After.
- Keep job ownership and provider IDs server-side.
- Never silently route to paid models or services.
- Do not add/modify production secrets, Cloudflare account settings, production deployments, or main branch as part of this feature branch.
- Production release requires separate explicit approval.

## Acceptance tests
- A user can create a script with title and idea only; no image upload is required.
- Empty or oversized input is rejected.
- Script response is schema-validated and does not start video generation.
- No video job starts without explicit confirmation.
- Missing/invalid Cinema credential returns a generic safe error.
- Missing Agnes key, unverified $0 eligibility, or exhausted free quota blocks upstream calls.
- Browser assets and network responses never contain provider or AI Core keys.
- Job IDs cannot be used to read another user's job.
- Paid model names and paid fallbacks are rejected server-side.
- Provider failure, timeout, 429, and quota errors are handled without exposing upstream internals.
- A ready state is shown only after a real assembled file is verified.
