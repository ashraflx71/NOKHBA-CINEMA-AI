# NOKHBA CINEMA AI — Full Video Studio Plan

## Product goal
Replace the current image-upload-only short-video workflow with a title-and-idea-first studio. A visitor enters a title and a short brief; the system prepares a script, scene plan, narration text, captions, and a production job. The system must not imply that a finished video exists until a video provider has actually returned a render.

## Current verified baseline
- `create-video.html` on `main` is a browser-only Canvas/MediaRecorder tool.
- It requires 1–12 user-uploaded images and exports a 15- or 30-second WebM.
- It does not generate images, motion scenes, narration, music, subtitles, or a full film.
- `NOKHBA-AI-CORE` currently exposes authenticated `GET /health` and `POST /api/ai` text inference only. It has no video-generation route.
- The AI Core requires a server-side application credential, validates origins and requests, and enforces rate limits. Do not place its key in browser JavaScript.

## Product behavior
1. Ask for a title and idea/script. Image uploads are optional, never required.
2. Let the user choose format (vertical, horizontal, square), target duration, language, narration, and captions.
3. Generate a script and scene-by-scene storyboard using the existing text AI gateway once Cinema's server-side credential is confirmed.
4. Show the proposed script/storyboard for review before spending any generation quota.
5. Submit scene prompts to an approved video-generation provider through a server-side adapter.
6. Track asynchronous jobs and show honest states: draft, queued, generating, assembling, ready, failed, or quota-limited.
7. Assemble scenes, narration, captions, and licensed/royalty-free audio only when the required capabilities are actually available.
8. Provide a downloadable final video and disclose duration, resolution, provider, and any limits.

## Free-first and safety rules
- Free providers only. Paid routes stay disabled.
- Re-check provider free-tier terms, quotas, output rights, and API availability before enabling a provider. A promotional/free offer is not described as permanent.
- If free quota is unavailable or exhausted, stop and explain; never silently switch to a paid service.
- Never expose provider keys or AI Core credentials in HTML, JavaScript, logs, or committed files.
- Do not modify Cloudflare secrets, sensitive settings, production deployment, or production branch as part of this work.
- Use a separate feature branch, tests, and security review. Production release requires separate explicit approval.
- Respect copyright and likeness rights; do not generate deceptive depictions of real people. Use properly licensed audio/assets.

## Delivery phases
### Phase 1 — Capability and integration foundation
- Confirm the Cinema application credential and allowed origin are provisioned in AI Core without displaying or changing secret values.
- Verify the chosen free video provider's current API, quota, terms, and output rights.
- Design a server-side video job API and provider adapter; fail closed when configuration or free quota is unavailable.

### Phase 2 — New title-first interface
- Replace the image-required form with title/idea-first inputs.
- Add script/storyboard preview and explicit user confirmation before video generation.
- Keep the current local image-to-WebM tool available as a clearly labeled optional fallback until the new path is tested.

### Phase 3 — Render and assembly
- Add asynchronous job tracking, scene generation, narration, captions, licensed audio, and final assembly.
- Validate mobile playback/download, errors, quota handling, and accessibility.

### Phase 4 — Review and release
- Run automated tests, security review, provider terms review, and mobile acceptance checks.
- Open a reviewable pull request. Do not merge or deploy without separate approval.

## Current branch
Implementation is isolated on `feature/ai-video-generator`. This document records the baseline and guardrails; it does not claim that video generation is implemented or enabled.
