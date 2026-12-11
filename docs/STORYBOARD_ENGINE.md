# NOKHBA CINEMA — Storyboard Engine

The storyboard engine turns a reviewed list of scene descriptions into a deterministic, time-coded draft package. It is an offline JavaScript module and does not call an AI provider, create images, record audio, render video, publish content, or incur usage charges.

## Input

Call `createStoryboard(job, scenes)` with a valid production job and an ordered array of scenes. Each scene requires:

- `sceneId`: unique stable identifier.
- `title`: short scene title.
- `durationSeconds`: integer from 1 to 900.
- `visualDescription`: concise description of the intended shot.

Optional fields are `narration`, `dialogue`, `onScreenText`, `assetIds`, `sourceRefs`, and `factualClaims`.

The sum of all scene durations must exactly match `job.targetDurationSeconds`. Asset IDs must already exist in the job's asset ledger. Source references are zero-based indexes into `job.sourceLedger`. Every factual claim must exactly match a `supports` statement in at least one referenced source. This exact-match rule is a traceability check, not proof that a source is authoritative or that the claim is true.

## Output and safeguards

The output contains ordered start/end timecodes, the target aspect ratio and locale, and explicit draft status. It also flags factual, rights, and safety review requirements. `storyboardToMarkdown(storyboard, job)` exports a review document in Arabic only after revalidating the draft against the supplied production job. It rejects changed claims, source references, asset IDs, or evidence snapshots that no longer match the validated job; callers must rebuild and revalidate the draft before exporting stale evidence.

The engine does not decide whether a religious narration, historical claim, image, voice, or soundtrack is appropriate. Human source, rights, safety, and editorial review remain mandatory. No generation or public release is authorized by creating a storyboard.

## Local validation

Run with Node.js 22:

```sh
node --check production/storyboard-engine.mjs
node --test production/*.test.mjs
```
