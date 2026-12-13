// Bot routing middleware — Cloudflare equivalent of the User-Agent
// conditional rewrites in vercel.json. Browsers get the SPA (index.html
// via _redirects fallback); crawlers/social scrapers get server-rendered
// SEO HTML from /api/og-crawler or /api/question-seo.
//
// IMPORTANT (test on *.pages.dev before production switch): this relies
// on `next({ request })` request replacement. Verify with:
//   curl -s -A "Googlebot" https://<project>.pages.dev/news/<slug> | head
//   curl -s -A "Mozilla/5.0" https://<project>.pages.dev/news/<slug> | head -c 200
// If request replacement does not reach the target function on the test
// deployment, fall back to importing the handlers directly here.

const BOT_UA =
  /(Googlebot|Google-Extended|Bingbot|CCBot|Bytespider|cohere-ai|Google-InspectionTool|facebookexternalhit|WhatsApp|TelegramBot|Twitterbot|LinkedInBot|Slackbot|Discordbot|Pinterest|DuckDuckBot|Applebot|Applebot-Extended|GPTBot|OAI-SearchBot|ChatGPT-User|PerplexityBot|Perplexity-User|ClaudeBot|Claude-SearchBot|Claude-User|Anthropic-AI|meta-externalagent|Meta-ExternalAgent|Amazonbot|YandexBot|Baiduspider|SemrushBot|AhrefsBot|DotBot|SeznamBot)/i;

const STATIC_ROUTE_RE =
  /^\/(topics|pyq-vault|live-tests|test-series|news|about|contact|privacy-policy|terms-of-service|disclaimer)$/;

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

export async function onRequest(context) {
  const { request, next } = context;
  const url = new URL(request.url);

  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/assets/") ||
    url.pathname.startsWith("/sb/")
  ) {
    return next();
  }

  const ua = request.headers.get("user-agent") || "";
  if (!BOT_UA.test(ua)) return next();

  const target = botTarget(url.pathname);
  if (!target) return next();

  const rewrittenUrl = new URL(target, url.origin);
  return next({ request: new Request(rewrittenUrl.toString(), request) });
}
