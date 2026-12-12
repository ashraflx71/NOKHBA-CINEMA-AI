# NOKHBA CINEMA AI Gateway

This is a separate server-side gateway intended to keep the Cinema application
credential out of browser JavaScript and forward bounded text requests to
NOKHBA AI CORE.

## Security status: intentionally not publicly deployed

The gateway is **not ready for public use**. The Worker now fails closed unless
Cloudflare Access supplied `ctx.access`, `getIdentity()` returned an email, and
that email matches the server-side `ACCESS_ALLOWED_EMAIL` allowlist. Browser
Origin checks and rate limits remain defense-in-depth, not authentication. The
server-side `CINEMA_APP_KEY` authenticates the gateway to AI CORE; it does not
authenticate a person calling this gateway.

For that reason, `workers_dev = false` and `preview_urls = false` are mandatory
containment settings. Do not re-enable a public Workers.dev endpoint until a
real identity layer is deployed and tested. The studio AI button remains
disabled until that work is complete.

## Preferred private-user deployment path (decision)

For this project, the first release is a private, owner-operated studio rather than a
public multi-user API. Prefer **Cloudflare Access protecting the gateway Worker itself**
with an explicit allow policy for the owner's verified email address. Do not use an
"Everyone" or "all valid emails" allow rule.

Cloudflare's Worker-level Access integration exposes the authenticated identity through
the third `ctx` argument (`ctx.access` and `await ctx.access.getIdentity()`). The
gateway should fail closed when Access did not authenticate the request, and should
derive any per-user quota key from a verified identity rather than a browser-supplied
email or header. Keep the existing per-IP limiter as an additional abuse-control layer.
Only use identity fields returned by Access; never trust client-supplied identity data.

Before enabling the Worker hostname, create and verify the Access application and its
allow policy in Zero Trust. Then enable the required Worker hostname while Access is
already protecting that Worker. Test both an unauthenticated request (must be denied)
and the owner's authenticated request (may proceed). Do not expose an unprotected
Workers.dev URL or preview URL during setup.

**Frontend constraint:** the current studio is a separate static-site origin. Browser
fetches to an Access-protected gateway need a deliberately tested login/session and
CORS flow; do not assume an Access login redirect from an API fetch will work. Prefer
serving the studio and gateway behind a compatible Access-protected same-site flow,
or implement and test a deliberate browser login hand-off before enabling the AI button.
Do not add reusable Access service tokens or application secrets to browser code.

Turnstile may be added as bot mitigation, but it is not a user identity provider.
Its token must be checked server-side through Siteverify and it does not replace Access
identity verification.

The initial Access policy should be owner-only. A future public-user product needs a
separate account, authorization, abuse, and quota design before the policy is widened.

## Required future authentication design

Use a protected Cloudflare Access application or another server-verified
identity provider. The gateway must receive a Worker invocation authenticated by Cloudflare Access
and validate the identity through `ctx.access.getIdentity()` against the exact
server-side `ACCESS_ALLOWED_EMAIL` allowlist before any quota reservation or AI
CORE request. Cloudflare documents this Worker-level integration and its
`ctx.access` contract. Do not replace it with a browser-supplied email, Origin,
service token, or reusable secret. Do not put Access service tokens, application
keys, or other secrets in the browser.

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
- `ACCESS_ALLOWED_EMAIL`: exact email address permitted to use the private
  gateway. Configure it as a Worker variable; the Worker compares it with the
  authenticated identity returned by Cloudflare Access. Do not use a wildcard.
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
