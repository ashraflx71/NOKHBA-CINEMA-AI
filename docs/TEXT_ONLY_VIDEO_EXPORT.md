# Text-only browser video export — implementation contract

Status: isolated implementation track; no production deployment and no external provider enabled.

## Product goal
Let a user enter a written idea and produce a downloadable, locally rendered motion-graphics video without uploading images, adding API keys, or paying for a generation provider.

This is a deterministic browser renderer, not an AI footage-generation service. The interface and export metadata must say so clearly. It can be a useful first sellable feature, but must never be marketed as cinematic AI footage until a real, verified video model is integrated.

## Phase 1 — local text-to-motion export
- Input: Arabic or English text only; no image upload is required.
- Convert the brief into a small, editable sequence of title/caption scenes using deterministic rules.
- Render original typography, gradients, geometric motion, and transitions to a canvas.
- Export WebM only in this phase (prefer WebM/VP9, then WebM/VP8, then WebM). MP4 remains disabled until a real MP4 file is produced and verified playing on the target Android devices.
- Show the exact output format, dimensions, duration, and file size after recording.
- Keep rendering on-device; do not send the user's text to a server.
- Provide a clear warning before recording if the browser lacks MediaRecorder, canvas.captureStream, or a supported codec.
- Use bounded duration, dimensions, frame rate, and canvas size to avoid exhausting phone memory or battery.
- Provide cancel/cleanup behavior that stops tracks, stops the recorder, revokes object URLs, and releases animation resources.
- Respect reduced-motion preferences in the preview; export animation may be reduced or disabled by the user.

## Phase 2 — validation and mobile QA
- Unit-test pure scene-splitting, duration allocation, aspect-ratio, and filename helpers.
- Run JavaScript syntax checks and the repository's security/quality workflows.
- Manually test Android Chrome: Arabic RTL text, long text, short text, recording, download, playback, interrupted recording, and low-memory handling.
- Verify that the downloaded file plays in a common Android video player.
- Verify the exported MIME is `video/webm`, the file extension is `.webm`, and the downloaded file plays in Android Chrome and a common Android video player.
- MP4 export is explicitly out of scope until actual encoded MP4 output and device playback are independently verified.

## Phase 3 — optional audio and real AI providers
- Browser speech synthesis is not considered recorded narration unless an actual audio track is captured and verified in the final file.
- Add audio only after a test proves synchronized audio/video output on supported browsers.
- A text-to-video provider is a separate adapter. It remains disabled until official documentation confirms model availability, free quota, rate limits, output rights, data retention, and no required billing for the intended use.
- No paid fallback, automatic billing, browser-side secret, or unapproved provider activation.

## Release gates
- This feature is called “text-to-motion video” or “local motion-graphics export,” not AI video generation.
- A file is reported as ready only after MediaRecorder completes and a non-empty Blob exists.
- Production publishing, paid features, and provider credentials are outside this branch.
- No merge to main until automated checks and Android playback QA pass.
