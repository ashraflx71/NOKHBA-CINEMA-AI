# Arabic subtitle engine — implementation foundation

## Goal

Generate Arabic written subtitles for media the user owns or is licensed to process. The workflow must run from the NOKHBA CINEMA website on a phone, preserve the original video, and export WebVTT and SRT.

## Verified repository state

- `worker.mjs` currently handles only `/api/archive/search` and `/api/archive/metadata/:identifier`; all other paths are served from `ASSETS`.
- `wrangler.jsonc` currently has the `ASSETS` binding but no Workers AI binding.
- The existing movie player and `cinema-player-bridge.mjs` are separate from any subtitle-processing pipeline.
- No subtitle API, transcription worker, subtitle job store, or subtitle tests were found in the inspected files.

## Candidate no-new-service pipeline

1. The browser selects a user-owned/licensed video and checks its type and size locally.
2. Prefer local audio extraction in the browser when supported. Do not upload the full video by default.
3. Split audio into bounded chunks and send one chunk at a time to a protected server endpoint.
4. Use Cloudflare Workers AI Whisper (`@cf/openai/whisper-large-v3-turbo`) for transcription and word timing.
5. Translate bounded text segments to Arabic with Cloudflare Workers AI M2M100 (`@cf/meta/m2m100-1.2b`).
6. Reassemble timestamps, validate ordering/overlap, and generate WebVTT plus SRT.
7. Attach the WebVTT as a native `<track kind="subtitles" srclang="ar">` on the existing video player; keep the original audio/video unchanged.
8. Persist only resumable job metadata and completed subtitle text where the user explicitly chooses. Provide cancel, retry, resume, and delete controls.

## Important security integration blocker

NOKHBA AI CORE's current documented gateway accepts authenticated text-only `POST /api/ai` requests. Its documented request body limit is 16 KiB and it does not expose an audio transcription capability. Its CINEMA application credential is a server-side secret and must never be placed in browser JavaScript.

Before enabling public transcription, the cinema backend must authenticate the actual visitor, enforce per-user and per-IP quotas, validate upload/audio limits, and call the AI provider only from the server. A shared CINEMA gateway key alone is not sufficient visitor authentication. Do not create a public unauthenticated route or embed a secret in the PWA.

## Free-tier and runtime boundaries

- Use Cloudflare Workers AI first; do not enable Gemini, external paid providers, or paid Cloudflare plans.
- Workers AI free allocation is finite and shared with other AI requests. Check quota before starting each chunk; stop cleanly when unavailable and resume after the daily reset or user retry.
- Do not promise unlimited processing. Long videos may need multiple daily quota windows.
- Browser-side audio extraction is best-effort on mobile; test actual Android browsers before claiming broad support.
- Do not promise background processing after the user closes the tab or phone. Keep the job resumable when the user returns.
- Never bypass DRM, paywalls, access controls, or a source's download restrictions.

## Acceptance tests before release

- Unauthenticated requests are rejected before any AI call.
- Wrong application credential/origin and missing rate limiter fail closed.
- Oversized, malformed, unsupported, and empty audio are rejected safely.
- A short licensed sample produces Arabic WebVTT and SRT with monotonic timestamps.
- A long sample resumes after a simulated network interruption without duplicating or skipping chunks.
- Arabic subtitle track can be enabled/disabled on the existing player on Android.
- Quota exhaustion stops processing without a paid fallback or surprise charge.
- Original video/audio is unchanged; no media is retained server-side unless explicitly requested.
- CI, security checks, and a Cloudflare dry-run pass before any release review.

## Current status

Foundation/design only. No transcription endpoint is enabled, no AI binding or secret is provisioned by this change, and no deployment is performed. The next implementation step is to define and test visitor authentication and resumable job storage before adding the audio route.