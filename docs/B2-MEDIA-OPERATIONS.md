# NOKHBA CINEMA — Backblaze B2 media operations

## Current implementation

The Cloudflare Worker already imports `b2-media.mjs` and routes `/media/*` through it before static assets. The handler:

- reads only catalog entries with `rights.status: "approved"` and `rights.commercialUse: true`;
- checks the declared territory against Cloudflare's country code;
- signs private Backblaze S3 GET/HEAD requests inside the Worker;
- forwards a single byte range for video seeking;
- blocks redirects and keeps storage credentials server-side;
- leaves local assets untouched when B2 is not configured.

The dependency-free tests are in `scripts/b2-media.test.mjs` and run in the NOKHBA Cinema CI workflow.

This is an implementation, not proof that a Backblaze bucket or Cloudflare Worker secrets have been configured. Do not claim internal B2 playback is live until a real object passes the end-to-end checks below.

## Required Worker settings

The Worker reads these exact runtime bindings:

- `B2_ENDPOINT`: HTTPS S3 endpoint for the bucket's actual Backblaze region, e.g. `https://s3.us-west-004.backblazeb2.com` only if the bucket is in that region.
- `B2_BUCKET`: exact private bucket name.
- `B2_KEY_ID`: bucket-scoped Backblaze application key ID.
- `B2_APPLICATION_KEY`: matching application key secret.

Create a **private** bucket. Do not put credentials in Git, `wrangler.jsonc`, client-side JavaScript, issue comments, or logs.

### Separate least-privilege keys

Use different Backblaze application keys for playback and upload:

1. **Worker playback key:** scope it to this bucket and grant only file-read capability required for GET/HEAD playback. Never give the Worker the upload key.
2. **Upload/verification key:** scope it to this bucket and grant only the file listing, writing, and read-back capabilities required by the upload tool. Keep it on the trusted upload machine only.

Set the four Worker values through the Cloudflare Worker secret interface or Wrangler's interactive prompts. For example, from the repository root:

```sh
npx wrangler secret put B2_ENDPOINT
npx wrangler secret put B2_BUCKET
npx wrangler secret put B2_KEY_ID
npx wrangler secret put B2_APPLICATION_KEY
```

Each command prompts for its value. Do not append a value to the command or paste secrets into chat. Confirm the endpoint region and bucket name against the Backblaze account before entering them.

Deploy the Worker only after the values are configured and the normal project checks pass. A repository change alone does not configure Cloudflare secrets.

## Safe candidate upload: Valkaama

Valkaama is currently recorded as `candidate_not_approved`. Its full file has not been downloaded, inspected, or accepted. Therefore:

- Do not upload it to an `approved/` object path.
- If the owner chooses to proceed after checking available storage and costs, upload only to a private quarantine key such as `review/valkaama-2010/Valkaama_720p.mkv`.
- Keep it out of `library/catalog.json`; the Worker must not serve quarantine objects.
- Use the upload-only key, not the Worker playback key.
- Record the source URL, file size, SHA-256, Backblaze checksum, and upload timestamp in the review evidence.
- Run FFprobe against the complete local file; verify the 93-minute runtime, video/audio streams, codecs, language tracks, and file integrity. Run a full decode check before acceptance.
- Confirm the exact soundtrack and preserve attribution for all contributors.
- Do not reuse the poster/artwork unless that exact asset is separately cleared. The official project identifies a separate CC BY-ND 3.0 picture license.
- Review the ShareAlike obligations for any Arabic subtitle/adaptation. Do not add DRM, exclusivity, or territorial restrictions that conflict with the work's CC BY-SA 3.0 permissions.

Only after the legal and technical review is complete may a human reviewer move/copy the accepted object into an approved storage key and create a complete catalog entry with evidence references. For a CC BY-SA work, the rights record must preserve worldwide permissions and required attribution/ShareAlike notices; do not apply a country restriction or paid exclusivity to it.

## End-to-end acceptance checklist

- [ ] Private bucket exists and its region/endpoint are verified.
- [ ] Worker read-only key and separate upload key are created with bucket scope.
- [ ] Four Worker bindings are configured without exposing secret values.
- [ ] Worker deployment completes successfully.
- [ ] A small, already-approved test object is uploaded and verified first.
- [ ] Same-origin `/media/<path>` GET and HEAD work.
- [ ] HTTP Range returns 206 with a correct Content-Range; seeking works on a phone.
- [ ] Unknown, pending, non-commercial, or out-of-territory catalog items are denied.
- [ ] No B2 URL, key ID, or application key is exposed to the browser.
- [ ] Only then begin any candidate-film transfer; candidates remain quarantined until review.

## Cost and storage safeguards

Check the current Backblaze account's free allowance, remaining capacity, transaction limits, and egress terms before transferring a multi-gigabyte file. Do not enable paid upgrades, automatic top-ups, or paid services as part of this runbook. Keep the first transfer to one approved/test object and verify the playback path before scaling.
