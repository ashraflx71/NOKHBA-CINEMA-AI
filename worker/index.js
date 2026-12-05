import { handleVideoScript } from "./video-api.js";

const json = (data, status = 404) => new Response(JSON.stringify(data), {
  status,
  headers: {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  },
});

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/video/script") {
      return handleVideoScript(request, env);
    }

    if (url.pathname.startsWith("/api/")) {
      return json({ error: "API route not found." }, 404);
    }

    if (!env.ASSETS || typeof env.ASSETS.fetch !== "function") {
      return json({ error: "Static asset service is unavailable." }, 503);
    }

    return env.ASSETS.fetch(request);
  },
};
