# Backblaze B2 — same-origin media delivery

## Purpose

The Worker can proxy approved video objects from a private Backblaze B2 bucket while the browser continues requesting a same-origin `/media/...` URL. The browser never receives the B2 endpoint, bucket name, object key, or application credentials. The proxy forwards a single HTTP byte range so the built-in player can seek.

This integration is optional and disabled until all four B2 settings are supplied. Without them, the Worker continues serving `/media/` files from Cloudflare Static Assets as before. The `/media/*` path is routed through the Worker first, which then passes non-B2 assets back to Static Assets.

## Required Worker settings

Set these only after the owner has created and secured a private B2 bucket:

| Setting | Type | Purpose |
|---|---|---|
| `B2_ENDPOINT` | non-secret variable | Exact HTTPS S3 endpoint, e.g. `https://s3.us-west-004.backblazeb2.com` |
| `B2_BUCKET` | non-secret variable | Private bucket name |
| `B2_KEY_ID` | secret | Dedicated B2 application key ID |
| `B2_APPLICATION_KEY` | secret | Dedicated B2 application key |

Use a dedicated application key scoped to this bucket and only the permissions needed to read objects. Do not use a master key. Do not place credentials in GitHub files, source code, browser JavaScript, catalog entries, or chat messages.

No bucket, key, secret, paid plan, or billing setting is created by this code change. Backblaze and Cloudflare usage limits and current pricing must be checked before uploading or enabling delivery.

## Catalog mapping

A rights-approved media item may include:

- `mediaPath`: the same-origin URL used by the player, e.g. `/media/sample-feature.mp4`.
- `storageKey`: the exact object key inside the configured private bucket, e.g. `approved/sample-feature.mp4`.
- `rights.status`: `approved`.
- `rights.commercialUse`: `true`.
- `rights.basis`, `rights.reviewedAt`, `rights.evidenceRef`, and `rights.territory`: all required and non-empty.

The media path must remain a canonical local `/media/` path. Object keys are never accepted from request parameters; they are read only from the approved catalog record. Unknown paths, missing records, and records without a B2 storage key continue to the static-assets handler so local posters, subtitles, and existing local media remain available. A record with a storage key but incomplete rights is denied.

Do not add a title to the catalog until the complete master, rights, territory, commercial streaming permission, source provenance, attribution, runtime, checksum, and any subtitle adaptation have been reviewed.

## Delivery behavior

- Only GET and HEAD are accepted for B2-backed media.
- Single byte ranges such as `Range: bytes=0-1048575` and suffix ranges are forwarded; malformed and multi-range requests are rejected.
- Upstream redirects are blocked. Only 200, 206, 404, and 416 responses are passed through.
- The proxy returns the media type, length, content range, ETag, last-modified value, and byte-range support when supplied by B2.
- The B2 endpoint and credentials remain server-side.
- The Worker does not expose a B2 public URL, add an external player, or add a download control.

## Safe activation sequence

1. Review current B2 and Cloudflare free-tier limits, storage, operations, egress, and any applicable charges.
2. Create a private bucket and a narrowly scoped read-only application key only after explicit owner approval.
3. Configure the endpoint and bucket as Worker variables and the key ID/application key as Worker secrets.
4. Upload one rights-cleared test master, then verify its SHA-256, full duration, format, and end credits.
5. Add one reviewed catalog entry with its same-origin `mediaPath` and exact `storageKey`.
6. Test GET, HEAD, partial byte ranges, seeking, mobile playback, and access denial for an unapproved record.
7. Monitor actual usage before considering any larger library import.

Until those steps are completed, B2 delivery remains dormant and the production catalog stays empty.
