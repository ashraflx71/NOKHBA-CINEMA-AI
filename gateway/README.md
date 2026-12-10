# NOKHBA CINEMA AI Gateway

This is a separate server-side gateway for the Netlify production frontend. It keeps the
Cinema application credential out of browser JavaScript and forwards validated
text requests to NOKHBA AI CORE.

## Runtime configuration

Configure these values on the **nokhba-cinema-ai-gateway** Worker:

- Variable `AI_CORE_URL`: pinned in `wrangler.toml` to the exact HTTPS NOKHBA AI CORE endpoint ending in `/api/ai`.
- Secret `CINEMA_APP_KEY`: the same application credential configured for the
  `cinema` application in NOKHBA AI CORE. Never paste it into GitHub or the
  website source.
- Variable `ALLOWED_ORIGINS`: the exact Netlify production origin `https://nokhba-cinema-ai.netlify.app`, the legacy Workers.dev frontend origin `https://nokhba-cinema-ai.ashraflx71.workers.dev`, and the GitHub Pages fallback origin `https://ashraflx71.github.io`. The repository path `/NOKHBA-CINEMA-AI/` is not part of a web origin.

The Worker also requires its `IP_RATE_LIMITER` Durable Object binding and the
SQLite migration declared in `wrangler.toml`.

## API

- `GET /health`: basic gateway health response.
- `POST /api/ai`: accepts JSON `{ "messages": [{ "role": "user", "content": "..." }] }`.
- `OPTIONS /api/ai`: browser preflight for the configured frontend origins.

The gateway requires an exact Origin match, JSON content type, bounded message
count and size, a Cloudflare client IP, and both a per-IP limit of 5 requests per
minute and a shared Cinema-wide limit of 5 requests per minute. The shared limit
contains aggregate gateway use across distinct IP addresses; it can also be
exhausted by public traffic, so it is a safety ceiling rather than caller
authentication. Browser Origin checks do not authenticate non-browser clients.
The gateway fails closed if the rate limiter or required runtime configuration
is unavailable. The production scope and enforcement of NOKHBA AI CORE's
separate application quota must be verified independently; do not assume it is
active based on this repository documentation alone.

The gateway uses manual redirect handling and rejects upstream 3xx responses so
the server-side Cinema credential is never forwarded through a redirect.

## Deployment boundary

This folder is intentionally independent from the GitHub Pages static site.
Deploy it as its own Cloudflare Worker using this directory as the Wrangler
working directory. Do not change the existing Pages deployment to publish this
gateway. Before production use, configure the runtime variable and secret in
Cloudflare, verify the Durable Object migration, then test from the deployed
site. No secrets belong in this repository.

The gateway does not generate images or video. It provides text AI access only.
