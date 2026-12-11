# NOKHBA CINEMA AI Gateway

This is a separate server-side gateway intended to keep the Cinema application
credential out of browser JavaScript and forward bounded text requests to
NOKHBA AI CORE.

## Security status: intentionally not publicly deployed

The gateway is **not ready for public use**. The current request handler checks
browser Origin and rate limits, but neither is user authentication. A non-browser
client can forge an Origin header. The server-side `CINEMA_APP_KEY` authenticates
the gateway to AI CORE; it does not authenticate a person calling this gateway.

For that reason, `workers_dev = false` and `preview_urls = false` are mandatory
containment settings. Do not re-enable a public Workers.dev endpoint until a
real identity layer is deployed and tested. The studio AI button remains
disabled until that work is complete.

## Required future authentication design

Use a protected Cloudflare Access application or another server-verified
identity provider. The gateway must validate the signed identity assertion
(server-side, including issuer, audience, signature, and expiry) before any
quota reservation or AI CORE request. CORS/Origin checks remain defense-in-depth
only. Do not put Access service tokens, application keys, or other secrets in
the browser. A static site must not receive a reusable secret.

Before activation, add tests for missing identity, malformed/invalid signature,
wrong issuer/audience, expired identity, valid identity, rate-limit behavior,
and upstream failures. Verify the protected route and frontend Content-Security-
Policy together, then test the deployed flow end-to-end.

## Runtime configuration (future deployment)

- `AI_CORE_URL`: pinned in `wrangler.toml` to the exact HTTPS NOKHBA AI CORE
  endpoint ending in `/api/ai`.
- `CINEMA_APP_KEY`: server-side secret matching the Cinema application
  credential configured in NOKHBA AI CORE. Never paste it into GitHub or
  website source.
- `IP_RATE_LIMITER`: Durable Object binding and SQLite migration declared in
  `wrangler.toml`.

## API

- `GET /health`: basic health response.
- `POST /api/ai`: accepts one bounded user message.
- `OPTIONS /api/ai`: browser preflight for configured frontend origins.

The API currently validates request shape, content type, origin, message size,
and per-IP quotas. These controls do **not** replace authentication.

## Deployment boundary

Keep this Worker separate from the static site. Do not deploy it publicly or
enable `workers.dev` until identity verification and negative/positive tests
are complete. Configure secrets only in Cloudflare, never in this repository.
The gateway provides text AI access only; it does not generate images or video.
