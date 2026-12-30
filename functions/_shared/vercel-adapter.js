// Adapter: run existing Vercel-style handlers (api/*.js) on Cloudflare Pages Functions.
//
// The handlers in api/ use the Node/Vercel signature `handler(req, res)` with
// res.setHeader / res.status().json() / .send() / .redirect() / .end().
// Cloudflare Pages Functions use the Fetch API (`onRequest(context)`).
// This shim builds a minimal Vercel-like req/res pair per request so the
// original handler code can be reused unchanged during migration.
//
// Cloudflare-specific fixes applied here:
// - context.env values are mirrored onto process.env (nodejs_compat) for
//   handlers that read process.env.* at call time. (Module-level constants
//   in api/*.js already carry hard-coded Supabase fallbacks, so they keep
//   working even before the first per-request injection.)
// - req.socket.remoteAddress is populated from CF-Connecting-IP, which
//   Cloudflare always sets; several handlers read it for rate limiting.
// - `s-maxage` in Cache-Control is mirrored as `max-age` because
//   Cloudflare's edge cache keys off max-age, not s-maxage alone.

function injectEnv(env) {
  try {
    const proc = globalThis.process;
    if (proc && proc.env && env) {
      for (const [key, value] of Object.entries(env)) {
        if (typeof value === "string" && proc.env[key] === undefined) {
          proc.env[key] = value;
        }
      }
    }
  } catch {
    // process.env unavailable in this runtime: handlers fall back to
    // their hard-coded defaults. Non-fatal by design.
  }
}

function parseQuery(url) {
  const query = {};
  for (const [key, value] of url.searchParams.entries()) {
    if (key in query) {
      query[key] = Array.isArray(query[key]) ? [...query[key], value] : [query[key], value];
    } else {
      query[key] = value;
    }
  }
  return query;
}

async function parseBody(request) {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return undefined;
  const contentType = (request.headers.get("content-type") || "").toLowerCase();
  if (contentType.includes("application/json")) {
    const text = await request.text().catch(() => "");
    if (!text) return undefined;
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }
  if (contentType.includes("application/x-www-form-urlencoded")) {
    const text = await request.text().catch(() => "");
    if (!text) return undefined;
    return Object.fromEntries(new URLSearchParams(text).entries());
  }
  if (
    contentType.startsWith("text/") ||
    contentType.includes("xml") ||
    contentType.includes("javascript")
  ) {
    const text = await request.text().catch(() => "");
    return text || undefined;
  }
  const buf = await request.arrayBuffer().catch(() => null);
  if (!buf || buf.byteLength === 0) return undefined;
  return typeof Buffer !== "undefined" ? Buffer.from(buf) : new Uint8Array(buf);
}

// `s-maxage=3600, stale-while-revalidate=86400` -> keep s-maxage, also emit
// max-age=3600 when no explicit max-age is present (Cloudflare edge cache).
function translateCacheControl(headers) {
  const value = headers.get("cache-control");
  if (!value) return;
  const sMaxAge = value.match(/s-maxage=(\d+)/);
  if (sMaxAge && !/(?:^|,)\s*max-age=/.test(value)) {
    headers.set("cache-control", value.replace(/s-maxage=(\d+)/, `max-age=$1, s-maxage=$1`));
  }
}

/**
 * Wrap a Vercel handler as a Pages Function.
 * prepare(context, url): optional hook to mutate the URL before the
 * request is handed to the handler (used by the /sb/* route to inject
 * the __sbpath query param the Vercel rewrite used to provide).
 */
export function adaptVercelHandler(handler, prepare) {
  return async function onRequest(context) {
    injectEnv(context.env);

    const url = new URL(context.request.url);
    if (prepare) prepare(context, url);

    const headers = {};
    context.request.headers.forEach((value, key) => {
      headers[key.toLowerCase()] = value;
    });

    const req = {
      method: context.request.method,
      url: `${url.pathname}${url.search}`,
      headers,
      query: parseQuery(url),
      body: await parseBody(context.request),
      socket: {
        remoteAddress:
          headers["cf-connecting-ip"] ||
          (headers["x-forwarded-for"] || "").split(",")[0].trim() ||
          "unknown",
      },
    };

    const responseHeaders = new Headers();
    let statusCode = 200;
    let body = null;

    const res = {
      setHeader(name, value) {
        responseHeaders.set(name, String(value));
        return res;
      },
      getHeader(name) {
        return responseHeaders.get(name) || undefined;
      },
      status(code) {
        statusCode = code;
        return res;
      },
      json(payload) {
        if (!responseHeaders.has("content-type")) {
          responseHeaders.set("content-type", "application/json; charset=utf-8");
        }
        body = JSON.stringify(payload ?? null);
        return res;
      },
      send(payload) {
        if (payload !== null && typeof payload === "object" && !(payload instanceof Uint8Array)) {
          return res.json(payload);
        }
        if (!responseHeaders.has("content-type") && typeof payload === "string") {
          responseHeaders.set("content-type", "text/html; charset=utf-8");
        }
        body = payload ?? null;
        return res;
      },
      end(payload) {
        body = payload ?? null;
        return res;
      },
      redirect(statusOrUrl, maybeUrl) {
        if (typeof statusOrUrl === "number") {
          statusCode = statusOrUrl;
          responseHeaders.set("location", String(maybeUrl || "/"));
        } else {
          statusCode = 302;
          responseHeaders.set("location", String(statusOrUrl || "/"));
        }
        body = null;
        return res;
      },
    };

    await handler(req, res);

    translateCacheControl(responseHeaders);
    const finalBody = [204, 205, 304].includes(statusCode) ? null : body;
    return new Response(finalBody, { status: statusCode, headers: responseHeaders });
  };
}
