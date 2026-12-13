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

const STATIC_ROUTE_RE =
  /^\/(topics|pyq-vault|live-tests|test-series|news|about|contact|privacy-policy|terms-of-service|disclaimer)$/;

// Browser SPA routes (exact) and prefixes, mirroring vercel.json rewrites.
const SPA_EXACT = new Set([
  "/topics",
  "/pyq-vault",
  "/live-tests",
  "/test-series",
  "/news",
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
];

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

  const questionMatch = pathname.match(/^\/question\/([^/]+)$/);
  if (questionMatch) return `/api/question-seo?id=${encodeURIComponent(questionMatch[1])}`;

  if (STATIC_ROUTE_RE.test(pathname)) {
    return `/api/og-crawler?route=${encodeURIComponent(pathname)}`;
  }

  if (
    /^\/topics\/[^/]+$/.test(pathname) ||
    /^\/exam\/[^/]+$/.test(pathname) ||
    /^\/exam\/[^/]+\/[^/]+$/.test(pathname) ||
    /^\/exam\/[^/]+\/[^/]+\/[^/]+$/.test(pathname)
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

async function serveAsset(context, assetPath) {
  const { request, env, next } = context;
  const assetUrl = new URL(assetPath, request.url);
  const assetRequest = new Request(assetUrl.toString(), { method: "GET", headers: request.headers });
  if (env && env.ASSETS) {
    return env.ASSETS.fetch(assetRequest);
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

  // NOTE: /auth-callback, /checkout, /payment-return, /payment-callback
  // and /delete-account are intentionally NOT intercepted here.
  // Serving those .html assets via env.ASSETS.fetch crashed with
  // Cloudflare error 1101 on preview E2E, while the exact-path
  // rewrites in public/_redirects work reliably
  // (/auth-callback -> /auth-callback.html 200, etc.). Direct .html
  // URLs get Pages' pretty-URL 308 to the extensionless route, which
  // then rewrites back to the file — one internal hop, correct content.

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
  if (BOT_UA.test(ua)) {
    const target = botTarget(pathname);
    if (target) {
      const fn = target.startsWith("/api/question-seo") ? questionSeo : ogCrawler;
      return dispatch(fn, context, target);
    }
    return next();
  }

  if (SPA_EXACT.has(pathname) || SPA_PREFIXES.some((p) => pathname.startsWith(p))) {
    return serveAsset(context, "/index.html");
  }

  return next();
}
