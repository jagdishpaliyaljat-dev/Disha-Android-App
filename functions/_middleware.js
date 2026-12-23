// Routing middleware — Cloudflare replacement for the User-Agent
// conditional rewrites + SPA fallback + sitemap rewrite in vercel.json.
//
// Why direct handler invocation instead of `next({ request })`:
// Empirically (2026-12-13 preview E2E), rewriting the URL via
// `next({ request: new Request(target, request) })` loses the query
// string and crashes with Cloudflare error 1101 for bot routes.
// Calling the adapted Pages Functions directly with a synthetic
// context is deterministic — the same code paths verified directly
// at /api/og-crawler?route=/, /api/question-seo?id=..., /api/sitemap.
//
// Also handled here (because _redirects splat rewrites did not fire
// for /news/*, /topics/*, /exam/*, /sitemap.xml on the preview):
// - SPA fallback for browser UAs on known app routes -> index.html asset
// - /sitemap.xml -> sitemap function
// - dup-slug 301s that collide with the /news/* SPA prefix
// (/auth-callback, /checkout etc. are left to exact _redirects
// rewrites, which work; ASSETS.fetch of those .html files threw 1101.)

import { onRequest as ogCrawler } from "./api/og-crawler.js";
import { onRequest as questionSeo } from "./api/question-seo.js";
import { onRequest as sitemap } from "./api/sitemap.js";

const BOT_UA =
  /(Googlebot|Google-Extended|Bingbot|CCBot|Bytespider|cohere-ai|Google-InspectionTool|facebookexternalhit|WhatsApp|TelegramBot|Twitterbot|LinkedInBot|Slackbot|Discordbot|Pinterest|DuckDuckBot|Applebot|Applebot-Extended|GPTBot|OAI-SearchBot|ChatGPT-User|PerplexityBot|Perplexity-User|ClaudeBot|Claude-SearchBot|Claude-User|Anthropic-AI|meta-externalagent|Meta-ExternalAgent|Amazonbot|YandexBot|Baiduspider|SemrushBot|AhrefsBot|DotBot|SeznamBot)/i;

const SITE_URL = "https://dishapyq.online";

const STATIC_ROUTE_RE =
  /^\/(topics|pyq-vault|live-tests|test-series|news|pricing|about|contact|privacy-policy|terms-of-service|disclaimer)$/;

// Browser SPA routes (exact) and prefixes, mirroring vercel.json rewrites.
const SPA_EXACT = new Set([
  "/topics",
  "/pyq-vault",
  "/live-tests",
  "/test-series",
  "/news",
  "/pricing",
  "/about",
  "/contact",
  "/privacy-policy",
  "/terms-of-service",
  "/disclaimer",
  "/question",
  "/wrong",
  "/revision",
  "/wrong-questions",
  "/wrong_questions",
  "/bookmarks",
  "/profile",
  "/account",
  "/me",
  "/admin",
  "/notifications",
  "/alerts",
  "/analytics",
  "/performance",
  "/stats",
  "/analyzer",
  "/paper-scan",
  "/scan",
  "/ai-notes",
]);
const SPA_PREFIXES = [
  "/news/",
  "/topics/",
  "/question/",
  "/exam/",
  "/test-series/",
  "/test_series/",
  "/series/",
  "/pyq-vault/",
  "/live-tests/",
  "/mock-tests/",
  "/live-test/",
  "/admin/",
  "/ai-notes/",
];

// Extensionsless pretty routes -> concrete standalone HTML assets.
const HTML_SHIMS = {
  "/auth-callback": "/auth-callback.html",
  "/checkout": "/checkout.html",
  "/payment-return": "/payment-return.html",
  "/payment-callback": "/payment-return.html",
  "/delete-account": "/delete-account.html",
};

// Permanent redirects that collide with SPA prefixes (middleware runs
// before _redirects, so /news/* SPA fallback would otherwise swallow
// these). Mirrors the vercel.json dup-slug rules.
const DUP_SLUG_REDIRECTS = {
  "/news/rajasthan-cet-graduate-previous-year-papers-hindi-1":
    "/news/rajasthan-cet-graduate-previous-year-papers-hindi",
  "/news/rajasthan-cet-graduate-previous-year-papers-hindi-2":
    "/news/rajasthan-cet-graduate-previous-year-papers-hindi",
};

function botTarget(pathname) {
  if (pathname === "/") return "/api/og-crawler?route=/";

  const newsMatch = pathname.match(/^\/news\/([^/]+)$/);
  if (newsMatch) return `/api/og-crawler?slug=${encodeURIComponent(newsMatch[1])}`;
  if (pathname.startsWith("/news/")) return `/api/og-crawler?route=${encodeURIComponent(pathname)}`;

  const questionMatch = pathname.match(/^\/question\/([^/]+)$/);
  if (questionMatch) return `/api/question-seo?id=${encodeURIComponent(questionMatch[1])}`;

  if (STATIC_ROUTE_RE.test(pathname)) {
    return `/api/og-crawler?route=${encodeURIComponent(pathname)}`;
  }

  if (
    pathname.startsWith("/topics/") ||
    pathname.startsWith("/pyq-vault/") ||
    /^\/exam\/[^/]+$/.test(pathname) ||
    /^\/exam\/[^/]+\/[^/]+$/.test(pathname) ||
    /^\/exam\/[^/]+\/[^/]+\/[^/]+$/.test(pathname) ||
    pathname.startsWith("/exam/")
  ) {
    return `/api/og-crawler?route=${encodeURIComponent(pathname)}`;
  }

  return null;
}

function dispatch(fn, context, targetPath) {
  const url = new URL(targetPath, context.request.url);
  const request = new Request(url.toString(), {
    method: context.request.method,
    headers: context.request.headers,
  });
  return fn({
    request,
    env: context.env,
    params: {},
    waitUntil: context.waitUntil,
    next: context.next,
    passThroughOnException: context.passThroughOnException,
  });
}

function escapeAttr(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function withQueryNoindex(resp, url) {
  const hasQuery = Boolean(url.search && url.search !== "?");
  if (!hasQuery || !resp) return resp;
  const headers = new Headers(resp.headers);
  const existing = (headers.get("x-robots-tag") || "").toLowerCase();
  if (!existing.includes("noindex")) {
    headers.set("X-Robots-Tag", "noindex, follow");
  }
  return new Response(resp.body, {
    status: resp.status,
    statusText: resp.statusText,
    headers,
  });
}

function dynamicCheckTarget(pathname) {
  if (pathname.startsWith("/news/")) {
    const segs = pathname.slice("/news/".length).split("/").filter(Boolean);
    if (segs.length !== 1) return null;
    return `/api/og-crawler?slug=${encodeURIComponent(segs[0])}&check=1`;
  }
  if (pathname.startsWith("/topics/")) {
    const segs = pathname.slice("/topics/".length).split("/").filter(Boolean);
    if (segs.length !== 1) return null;
    return `/api/og-crawler?route=${encodeURIComponent(pathname)}&check=1`;
  }
  if (pathname.startsWith("/pyq-vault/")) {
    const segs = pathname.slice("/pyq-vault/".length).split("/").filter(Boolean);
    if (segs.length !== 1) return null;
    return `/api/og-crawler?route=${encodeURIComponent(pathname)}&check=1`;
  }
  if (pathname.startsWith("/exam/")) {
    return `/api/og-crawler?route=${encodeURIComponent(pathname)}&check=1`;
  }
  return undefined;
}

async function serve404(context, url) {
  const { request, env } = context;
  let body = "<!doctype html><html lang=\"hi\"><head><meta charset=\"UTF-8\" /><meta name=\"robots\" content=\"noindex, nofollow\" /><title>404 Page Not Found | DishaPYQ</title></head><body><h1>404 — Page Not Found</h1><p><a href=\"/\">DishaPYQ Home</a></p></body></html>";
  if (env && env.ASSETS) {
    try {
      const assetUrl = new URL("/404.html", request.url);
      const assetResp = await env.ASSETS.fetch(assetUrl.toString());
      if (assetResp && assetResp.ok) {
        body = await assetResp.text();
      }
    } catch {
      // Fall back to inline 404 HTML if ASSETS lookup fails.
    }
  }
  const resp = new Response(request.method === "HEAD" ? null : body, {
    status: 404,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
  return withQueryNoindex(resp, url);
}

function rewriteCanonicalHtml(html, canonicalUrl) {
  const safeCanonical = escapeAttr(canonicalUrl);
  return html
    .replace(
      /<link\s+rel=["']canonical["']\s+href=["']https:\/\/dishapyq\.online\/["']\s*\/?>/i,
      `<link rel="canonical" href="${safeCanonical}" />`
    )
    .replace(
      /<link\s+rel=["']alternate["']\s+hreflang=["']hi["']\s+href=["']https:\/\/dishapyq\.online\/["']\s*\/?>/i,
      `<link rel="alternate" hreflang="hi" href="${safeCanonical}" />`
    )
    .replace(
      /<meta\s+property=["']og:url["']\s+content=["']https:\/\/dishapyq\.online\/["']\s*\/?>/i,
      `<meta property="og:url" content="${safeCanonical}" />`
    )
    .replace(
      /<meta\s+name=["']twitter:url["']\s+content=["']https:\/\/dishapyq\.online\/["']\s*\/?>/i,
      `<meta name="twitter:url" content="${safeCanonical}" />`
    );
}

async function serveIndexForRoute(context, pathname, url) {
  const resp = await serveAsset(context, "/index.html");
  const cleanPath = pathname.length > 1 ? pathname.replace(/\/+$/, "") : "/";
  const contentType = resp.headers.get("content-type") || "";
  if (cleanPath !== "/" && resp.status === 200 && contentType.includes("text/html")) {
    const html = await resp.text();
    const canonicalUrl = `${SITE_URL}${cleanPath}`;
    const rewritten = rewriteCanonicalHtml(html, canonicalUrl);
    const headers = new Headers(resp.headers);
    headers.delete("content-length");
    const out = new Response(context.request.method === "HEAD" ? null : rewritten, {
      status: resp.status,
      statusText: resp.statusText,
      headers,
    });
    return withQueryNoindex(out, url);
  }
  return withQueryNoindex(resp, url);
}

async function serveAsset(context, assetPath) {
  const { request, env, next } = context;
  if (env && env.ASSETS) {
    try {
      // String form (docs-standard for ASSETS.fetch). The previous
      // Request-object form with copied headers worked for
      // /index.html (SPA fallback) but threw error 1101 for the
      // standalone .html shim files on preview E2E.
      const assetUrl = new URL(assetPath, request.url);
      return await env.ASSETS.fetch(assetUrl.toString());
    } catch (err) {
      console.error(`serveAsset failed for ${assetPath}:`, err);
      return new Response("Failed to load page", {
        status: 500,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }
  }
  // Fallback if the ASSETS binding is unavailable: let the edge serve it.
  return next();
}

export async function onRequest(context) {
  const { request, next } = context;
  const url = new URL(request.url);
  const { pathname } = url;

  if (
    pathname.startsWith("/api/") ||
    pathname.startsWith("/sb/") ||
    pathname.startsWith("/assets/")
  ) {
    return next();
  }

  // Normalize trailing slashes on non-root routes to prevent HTTP 200
  // SPA-shell fallthrough with homepage canonical (e.g. /exam/reet/,
  // /topics/rajasthan-history/, /news/). Preserves query string.
  if (pathname.length > 1 && pathname.endsWith("/")) {
    const trimmed = pathname.replace(/\/+$/, "") || "/";
    return new Response(null, {
      status: 308,
      headers: { Location: `${url.origin}${trimmed}${url.search}` },
    });
  }

  // Standalone HTML routes (auth callback, checkout, payment return,
  // delete-account): serve the concrete .html asset directly. Leaving
  // these to _redirects loops: Pages pretty-URL 308s /checkout.html ->
  // /checkout, and the _redirects rewrite /checkout -> /checkout.html
  // 200 bounces straight back into the 308 (self-loop, verified on
  // preview). serveAsset uses the string form of ASSETS.fetch, which
  // is the docs-standard invocation.
  const shimAsset = HTML_SHIMS[pathname];
  if (shimAsset) return withQueryNoindex(await serveAsset(context, shimAsset), url);
  if (
    pathname === "/auth-callback.html" ||
    pathname === "/checkout.html" ||
    pathname === "/payment-return.html" ||
    pathname === "/delete-account.html"
  ) {
    return withQueryNoindex(await serveAsset(context, pathname), url);
  }

  const dupTarget = DUP_SLUG_REDIRECTS[pathname];
  if (dupTarget) {
    return new Response(null, {
      status: 301,
      headers: { Location: new URL(dupTarget, request.url).toString() },
    });
  }

  if (pathname === "/sitemap.xml") {
    return dispatch(sitemap, context, "/api/sitemap");
  }

  const ua = request.headers.get("user-agent") || "";
  const hasQuery = Boolean(url.search && url.search !== "?");
  if (BOT_UA.test(ua)) {
    const target = botTarget(pathname);
    if (target) {
      const fn = target.startsWith("/api/question-seo") ? questionSeo : ogCrawler;
      const canCache = !hasQuery && request.method === "GET" && typeof caches !== "undefined" && caches.default;
      const cacheKey = canCache
        ? new Request(`${url.origin}/__bot_cache__${pathname}`, { method: "GET" })
        : null;
      if (cacheKey) {
        try {
          const cached = await caches.default.match(cacheKey);
          if (cached) {
            const hitHeaders = new Headers(cached.headers);
            hitHeaders.set("X-Bot-Cache", "HIT");
            return new Response(cached.body, { status: cached.status, headers: hitHeaders });
          }
        } catch {
          // Fail open to live render if Cache API lookup fails.
        }
      }
      const resp = await dispatch(fn, context, target);
      if (cacheKey && resp && resp.status === 200) {
        const ct = resp.headers.get("content-type") || "";
        if (ct.includes("text/html")) {
          const outHeaders = new Headers(resp.headers);
          outHeaders.set("Cache-Control", "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400");
          outHeaders.set("X-Bot-Cache", "MISS");
          const outResp = new Response(resp.body, { status: resp.status, headers: outHeaders });
          if (typeof context.waitUntil === "function") {
            context.waitUntil(caches.default.put(cacheKey, outResp.clone()).catch(() => {}));
          }
          return outResp;
        }
      }
      return withQueryNoindex(resp, url);
    }
    return withQueryNoindex(await next(), url);
  }

  const checkTarget = dynamicCheckTarget(pathname);
  if (checkTarget === null) {
    return serve404(context, url);
  }
  if (typeof checkTarget === "string") {
    const checkCacheKey =
      typeof caches !== "undefined" && caches.default
        ? new Request(new URL(`/__edge_check__${checkTarget}`, url.origin).toString(), { method: "GET" })
        : null;
    if (checkCacheKey) {
      try {
        const cachedCheck = await caches.default.match(checkCacheKey);
        if (cachedCheck) {
          if (cachedCheck.status === 404) {
            return serve404(context, url);
          }
          const resp = await serveIndexForRoute(context, pathname, url);
          const outHeaders = new Headers(resp.headers);
          outHeaders.set("X-Check-Cache", "HIT");
          return new Response(resp.body, { status: resp.status, headers: outHeaders });
        }
      } catch {
        // Fail open to live check if Cache API lookup fails.
      }
    }

    const checkResp = await dispatch(ogCrawler, context, checkTarget);
    const checkStatus = checkResp && checkResp.status === 404 ? 404 : 200;
    if (checkCacheKey && typeof context.waitUntil === "function") {
      const ttl = checkStatus === 200 ? 300 : 60;
      const cacheableCheck = new Response(null, {
        status: checkStatus,
        headers: { "Cache-Control": `public, max-age=${ttl}, s-maxage=${ttl}` },
      });
      context.waitUntil(caches.default.put(checkCacheKey, cacheableCheck).catch(() => {}));
    }

    if (!checkResp || checkResp.status === 404) {
      return serve404(context, url);
    }
    const resp = await serveIndexForRoute(context, pathname, url);
    const outHeaders = new Headers(resp.headers);
    outHeaders.set("X-Check-Cache", "MISS");
    return new Response(resp.body, { status: resp.status, headers: outHeaders });
  }

  if (SPA_EXACT.has(pathname) || SPA_PREFIXES.some((p) => pathname.startsWith(p))) {
    return serveIndexForRoute(context, pathname, url);
  }

  return withQueryNoindex(await next(), url);
}
