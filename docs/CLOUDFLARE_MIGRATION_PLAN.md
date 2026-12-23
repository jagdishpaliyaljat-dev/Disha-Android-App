# Cloudflare Migration Plan — DishaPYQ

> [!NOTE]
> **Status Update (2026-12-23):** `vercel.json` अब रिपॉज़िटरी से हटाया जा चुका है और **Cloudflare Pages** (`wrangler.toml`, `functions/`, `public/_headers`, `public/_redirects`) + **Cloudflare R2** प्राथमिक सक्रिय आर्किटेक्चर हैं। `api/*.js` single source of truth है (CI `cp -r api functions/_handlers` चलाता है)। नीचे दिया गया दस्तावेज़ माइग्रेशन डिज़ाइन/संदर्भ के लिए सुरक्षित है।

**तारीख:** 2026-12-13 · **कारण:** Vercel free tier CDN Requests limit (10 लाख/महीना) 108% cross,
account 14 Dec 2026 को pause होने की चेतावनी। **लक्ष्य:** ₹0 में Cloudflare Pages पर पूरी site,
बिना किसी downtime के।

> सिद्धांत: Production (`dishapyq.online`) Vercel पर ही रहेगी जब तक Phase 3 (domain switch) न हो।
> हर phase test करके आगे बढ़ेगा। गलत हुआ तो Phase 3 से पहले कोई असर नहीं, बाद में DNS rollback।

---

## 1. Target architecture

```text
                    अभी (Vercel)                बाद में (Cloudflare)
Browser ──► Vercel CDN ──► dist (SPA)     Browser ──► Cloudflare Pages
                     ├────► api/*.js 8 fn              ├────► dist (SPA, unlimited static requests)
Supabase ◄───────────────── direct /sb proxy           ├────► Pages Functions (api/*.js + sb/*)
R2 (curriculum/news JSON) ◄── unchanged                ├────► _middleware.js (bot → SEO HTML)
                                                       └────► Supabase (direct) + R2 (unchanged)
```

- Static files (HTML/JS/CSS/images): **unlimited requests, unlimited bandwidth, ₹0** — यही मुख्य समस्या खत्म करता है।
- Pages Functions (= पुराने `api/*.js`): Workers free quota **1,00,000 requests/दिन** (~30 लाख/महीना)। ज़रूरत पड़ी तो Workers Paid $5/month।
- R2 और Supabase पहले से अलग services हैं — migration में कोई बदलाव नहीं।

## 2. Code में क्या तैयार है (2026-12-13 को बनाया गया)

सभी बदलाव **नई files** हैं; मौजूदा कोई file नहीं बदली, Vercel build पर कोई असर नहीं:

| File | काम |
|---|---|
| `wrangler.toml` | Pages project `dishapyq`, output `dist`, `nodejs_compat` flag (`node:crypto` + `Buffer` के लिए) |
| `functions/_shared/vercel-adapter.js` | पुराने Vercel handlers (`req/res`) को Cloudflare Fetch API पर चलाने वाला shim: query/body parsing, `res.status().json/send/redirect/end`, env injection, `CF-Connecting-IP`, `s-maxage → max-age` mirror |
| `functions/api/*.js` (7) | `ai-proxy`, `curriculum-sync`, `indexnow`, `og-crawler`, `payment-fn`, `question-seo`, `sitemap` — हर एक 2-line wrapper, असली handler `api/*.js` से import |
| `functions/sb/[[path]].js` | `/sb/*` route; Vercel rewrite वाला `__sbpath` खुद inject करता है |
| `functions/_middleware.js` | Bot User-Agent देखकर `/`, `/news/*`, `/question/*` आदि को og-crawler/question-seo पर भेजना (vercel.json rewrites का replacement) |
| `public/_redirects` | vercel.json की सारी 301 redirects + SPA fallback rules (Cloudflare format) |
| `public/_headers` | vercel.json की सारी headers: assets immutable cache, images, sw.js, security headers + CSP |
| `.github/workflows/cloudflare-pages-test.yml` | Manual-only test deploy: GitHub server पर build → Cloudflare preview branch पर deploy → smoke tests |

**Local verification (2026-12-13):** adapter harness 10/10 PASS — असली `og-crawler`
handler ने `route=/` पर 200 + सही HTML दिया, `sb` wrapper ने invalid path पर 400 दिया
(मतलब `__sbpath` injection काम करता है), query/body/IP/env/cache-translation सब pass।

## 3. Phase 1 — Test deploy (कोई risk नहीं)

**आपको सिर्फ़ 2 secrets डालने हैं (5 मिनट, browser से — secrets chat/code में कभी नहीं):**

1. [dash.cloudflare.com](https://dash.cloudflare.com) → **Workers & Pages** → **Create application** →
   **Pages** → **Upload assets** tab से token बनाने का रास्ता, या **My Profile → API Tokens →
   Create Token → Custom token**: permission `Account` → `Cloudflare Pages` → `Edit`,
   उस account पर scope करें जहाँ Pages project बनेगा।
2. GitHub repo → **Settings → Secrets and variables → Actions → New repository secret**:
   - `CLOUDFLARE_API_TOKEN` = ऊपर वाला token
   - `CLOUDFLARE_ACCOUNT_ID` = Cloudflare dashboard में Workers & Pages page के sidebar/URL में दिखता है
3. GitHub → **Actions → Cloudflare Pages Test Deploy → Run workflow** (branch: main)

Deploy `test-migration` preview branch पर जाएगा — production alias untouched।
Workflow अंत में smoke tests चलाएगा: homepage 200, SPA fallback, `/sitemap.xml`,
bot-UA vs browser-UA title difference।

✅ **Phase 1 go criteria:** preview URL (`https://dishapyq.pages.dev` या workflow output वाला
unique preview URL) पर homepage + एक `/news/<slug>` सही खुले, assets के साथ
`Cache-Control: ... immutable` header आए।

## 4. Phase 2 — Functions की जाँच (preview URL पर)

| Test | Command / तरीका | Expected |
|---|---|---|
| Bot SEO homepage | `curl -A "Googlebot" <preview>/` | og-crawler का HTML, SPA नहीं |
| Browser homepage | `curl -A "Mozilla/5.0" <preview>/` | SPA `index.html` |
| News slug (bot) | `curl -A "WhatsApp" <preview>/news/rajasthan-cet-graduate-previous-year-papers-hindi` | Article SEO HTML + FAQ JSON-LD |
| Question SEO (bot) | `curl -A "Googlebot" <preview>/question/<id>` | question-seo HTML |
| Sitemap | `curl <preview>/sitemap.xml` | 200, `application/xml`, ~70+ URLs |
| SB proxy (गलत path) | `curl <preview>/sb/` | 400 `Invalid Supabase proxy path` |
| SB proxy (असली) | App से preview खोलकर कोई list load करें | Supabase data आना चाहिए |
| AI proxy preflight | `curl -X OPTIONS <preview>/api/ai-proxy -H "Origin: https://dishapyq.online"` | 200 `ok` |
| IndexNow (बिना secret) | `curl -X POST <preview>/api/indexnow -H "Content-Type: application/json" -d '{}'` | 401 `Authentication required` |
| Curriculum sync (GET) | `curl "<preview>/api/curriculum-sync?v=..."` सिर्फ़ Phase 3 के बाद, preview पर public cache path ही test करें | 200 + ETag |

⚠️ **सबसे पहला risk यही है:** `_middleware.js` का `next({ request })` replacement।
Phase 1 smoke test में bot-vs-browser title अंतर यही साबित करेगा। अगर fail हुआ तो
fallback: middleware में handlers को सीधे import करके चलाना (plan का Plan-B, 1 छोटा change)।

**Env vars (Cloudflare dashboard → Pages project → Settings → Environment variables, production + preview दोनों):**
values Vercel dashboard की existing env values से copy करें — chat में कभी न भेजें।

`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
`INDEXNOW_ADMIN_SECRET`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY`,
`GOOGLE_SITE_VERIFICATION` / `VITE_GOOGLE_SITE_VERIFICATION`,
`BING_SITE_VERIFICATION` / `VITE_BING_SITE_VERIFICATION`

(Accessible: Supabase URL/anon key के hard-coded fallbacks handlers में पहले से हैं,
इसलिए test deploy env के बिना भी आंशिक चलेगा — लेकिन AI proxy/IndexNow secrets के बिना नहीं चलेंगे।)

✅ **Phase 2 go criteria:** ऊपर की table के सारे tests pass, खासकर bot routing + sb proxy + sitemap।

## 5. Phase 3 — Production switch (domain) — सिर्फ़ सब pass होने पर

1. **DNS zone Cloudflare में लाएँ:** dishapyq.online को Cloudflare zone में add करें →
   registrar पर nameservers Cloudflare वाले करें → propagation (~5–30 min)।
   *(पुराने Vercel DNS records इस step में replace हो जाएंगे — rollback के लिए records note कर लें।)*
2. **Pages project → Custom domains:** `dishapyq.online` और `www.dishapyq.online` attach करें।
3. **Dashboard Redirect Rules** (host-based, `_redirects` में नहीं हो सकते):
   `www.dishapyq.online/* → https://dishapyq.online/$1` (301)।
   पुराने hosts (`disha2020.in`, `*.vercel.app` subdomains) के लिए वही rule हर host पर —
   ये तभी काम करेगा जब उन hosts का DNS भी Cloudflare पर point हो; वरना वो Vercel पर ही redirect करते रहेंगे, कोई नुकसान नहीं।
4. **Env vars** production environment में डालें (ऊपर की list)।
5. **Verify:** real domain पर homepage, एक news article (browser + bot UA), sitemap,
   login, एक live test, payment return page (`/payment-return`), PWA install prompt,
   Android app WebView। GSC में URL inspection करके देखें कि canonical self है।

## 6. Phase 4 — निगरानी (switch के बाद 2 हफ़्ते)

- **Workers & Pages → Analytics:** Pages Functions invocations/दिन **1,00,000** से नीचे रहे।
  og-crawler/question-seo bots से आते हैं; अगर bot flood दिखे तो:
  (a) aggressive scrapers को robots.txt से सीमित करें, या (b) Workers Paid $5/month लें,
  या (c) og-crawler responses को Cache API से cache करें।
- **Errors:** 5xx rate; `_middleware` और `sb` proxy के logs पहले 3 दिन रोज़ देखें।
- Cloudflare free zone में **WAF rate-limiting rule** भी मुफ़्त में मिलती है — bot flood पर यही पहला हथियार है।

## 7. Rollback

Vercel project Phase 3 के बाद भी कम से कम 30 दिन **उसी तरह रखा रहेगा** (pause वाली
limit billing cycle reset पर फिर खुल जाएगी — deletion कुछ नहीं होगा)। Rollback =
registrar nameservers वापस Vercel DNS पर + Pages custom domain हटाना। 10 मिनट का काम।

## 8. Risks और mitigation

| Risk | असर | Mitigation |
|---|---|---|
| `_middleware` request replacement काम न करे | Bots को SPA मिलेगा, SEO HTML नहीं | Phase 1 smoke test में पकड़ में आएगा; Plan-B: handlers सीधे import |
| `node:crypto` / `Buffer` Workers में | curriculum-sync, indexnow, sb fail | `nodejs_compat` flag लगा है; Phase 2 tests से verify |
| Functions CPU 10ms free limit cross | og-crawler जैसे बड़े handlers error | ज़्यादातर काम static map + 1 fetch है; Cloudflare metrics में CPU ms देखें, cross हो तो Workers Paid ($5) या cache |
| 1,00,000 function requests/दिन cross | API endpoints fail open/closed behavior | Analytics alert; static traffic unaffected (unlimited) |
| CSP में `va.vercel-scripts.com` | Vercel Analytics script Cloudflare पर भी लोड होगा (harmless, site पर script tag ही नहीं है) | Switch के बाद CSP से हटा सकते हैं |
| Deploys के बीच DNS propagation | कुछ मिनट mixed routing | Off-peak समय पर switch; TTL पहले से कम रखें तो बेहतर |

## 9. लागत सारांश

| चीज़ | Cost |
|---|---|
| Cloudflare Pages (static, unlimited requests/bandwidth) | ₹0 |
| Pages Functions (100k requests/दिन तक) | ₹0 |
| DNS zone | ₹0 |
| R2 (पहले से) | ₹0 (10 GB / 10M reads free tier) |
| ज़रूरत पड़ी तो Workers Paid | $5/month (~₹450) — Vercel Pro $20/month के बदले |

## 9.5 E2E results (2026-12-13, preview deployment `3bcae434`, workflow run #7)

Browser MCP + endpoint suite se poora test kiya gaya — **32/32 PASS**:

- **App flow (browser):** homepage → Subjects → राजस्थान इतिहास (1,473 questions) →
  chapter → topic → sub-topic → Practice Mode → MCQ session (timer, 5 options incl. E) →
  answer select → instant feedback + explanation। Live-tests direct URL, news article
  direct URL, checkout standalone page — sab render hue।
- **Bot SEO:** `/` (Googlebot), `/news/<slug>` (WhatsApp) FAQPage JSON-LD के साथ,
  `/topics`, `/exam/reet`, `/question/<id>` — सब SSR HTML मिले (middleware direct dispatch)।
- **Endpoints:** sitemap.xml (70 URLs), sb proxy (400 + असली read 200), ai-proxy OPTIONS,
  indexnow 401, curriculum-sync meta 200, payment-fn OPTIONS — सब pass।
- **Headers/cache:** CSP + nosniff + frame-options, assets immutable, sw.js must-revalidate।
- **Redirects:** सारे 301s (dup-slug `-1/-2` समेत)।

रास्ते में मिले और fix हुए issues (सब commits में दर्ज):
1. wrangler-action pnpm-workspace auto-install fail → runner-only `pnpm add -w wrangler@3.90.0`
2. Pages project missing (8000007) → ensure-project step
3. `next({request})` rewrite से query loss + error 1101 → middleware direct handler dispatch
4. _redirects splat rewrites fire नहीं हुए → middleware SPA fallback (ASSETS)
5. `.html` shims: ASSETS.fetch + pretty-URL 308 redirect loop ("Too many redirects") →
   _redirects की .html rewrite lines हटाई गईं, middleware ASSETS string-form से serve करता है

**अभी बाकी (Phase 3 से पहले):**
- असली login (credential) test — Sign In modal खुलता है, credentials के बिना verify नहीं हुआ
- AI proxy असली POST test — preview पर `GEMINI_API_KEY`/`OPENROUTER_API_KEY` env vars
  set नहीं हैं (Phase 3 env step में डालेंगे); OPTIONS preflight pass है
- Production domain switch (Phase 3) — user decision pending; तब तक production Vercel पर है

## 10. Checklist

- [x] Phase 1: GitHub secrets डाले (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`) — 2026-12-13
- [x] Phase 1: workflow manual run → preview URL live + smoke tests green — run #7 (2026-12-13)
- [x] Phase 2: bot routing / sitemap / sb proxy / ai-proxy / indexnow tests pass — 32/32 E2E suite
- [ ] Phase 2: env vars preview environment में डाले (`GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `INDEXNOW_ADMIN_SECRET` — Phase 3 के साथ)
- [ ] Phase 3: DNS zone + nameservers + custom domains + www redirect rule
- [ ] Phase 3: production verify (browser + bot + login + live test + payment-return + PWA)
- [ ] Phase 4: 2 हफ़्ते analytics निगरानी; Vercel project 30 दिन backup रखें
