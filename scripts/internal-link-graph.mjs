#!/usr/bin/env node
// Usage: SITE=https://dishapyq.online node scripts/internal-link-graph.mjs > seo/internal-link-graph.json
// Before editing, write to seo/internal-link-graph.before.json instead, so the after run does not overwrite it.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { basename, join, sep } from 'node:path'

const SITE = (process.env.SITE ?? 'https://dishapyq.online').replace(/\/+$/, '')
const MONEY = /^\/(pricing|compare|topics|pyq-vault|live-tests|test-series|exam)(\/|$)|-alternative$/

// Chrome components whose links appear sitewide (nav/footer/drawers) — counted as sitewide, not contextual.
const CHROME = /(BottomNav|StudentNavigationDrawer|LegalPageHeader|RouteErrorBoundary|NotFoundView)\.[jt]sx?$/i

const COMPONENT_ROUTES = new Map([
  ['src/components/HomeTab.tsx', '/'],
  ['src/components/PricingPage.tsx', '/pricing'],
  ['src/components/TopicsTab.tsx', '/topics'],
  ['src/components/PYQVaultTab.tsx', '/pyq-vault'],
  ['src/components/LiveTestsTab.tsx', '/live-tests'],
  ['src/components/TestSeriesPage.tsx', '/test-series'],
  ['src/components/news/NewsPage.tsx', '/news'],
  ['src/components/AboutPage.tsx', '/about'],
  ['src/components/ContactUsPage.tsx', '/contact'],
  ['src/components/PrivacyPolicyPage.tsx', '/privacy-policy'],
  ['src/components/TermsOfServicePage.tsx', '/terms-of-service'],
  ['src/components/DisclaimerPage.tsx', '/disclaimer'],
])

const walk = (dir, extRe, out = []) => {
  let names
  try { names = readdirSync(dir) } catch { return out }
  for (const n of names) {
    if (n === 'node_modules' || n.startsWith('.')) continue
    const p = join(dir, n)
    if (statSync(p).isDirectory()) walk(p, extRe, out)
    else if (extRe.test(n)) out.push(p)
  }
  return out
}

const norm = (p) => {
  const clean = (p || '/').split('#')[0].split('?')[0]
  if (!clean) return '/'
  return clean.length > 1 ? clean.replace(/\/+$/, '') : clean
}

// Parse ARTICLE_CONFIG from scripts/seo_generate_article_payloads.mjs so md filenames map to live /news/:slug URLs
function loadArticleSlugMap() {
  const map = new Map()
  try {
    const text = readFileSync('scripts/seo_generate_article_payloads.mjs', 'utf8')
    const re = /"([^"]+)":\s*\{\s*dbSlug:\s*"([^"]+)"/g
    for (const m of text.matchAll(re)) {
      map.set(m[1], `/news/${m[2]}`)
    }
  } catch {
    // fallback to filename
  }
  return map
}

// Parse hub routes from api/sitemap.js CORE_ROUTES so data-backed hubs (/exam/*, /topics/*) are tracked
function loadCoreHubRoutes() {
  const hubs = []
  try {
    const text = readFileSync('api/sitemap.js', 'utf8')
    const m = text.match(/const CORE_ROUTES = \[([\s\S]*?)\];/)
    if (m) {
      for (const rm of m[1].matchAll(/path:\s*"([^"]+)"/g)) {
        hubs.push(norm(rm[1]))
      }
    }
  } catch {
    // ignore
  }
  return hubs
}

function extractLinks(rawText, sourceRoute) {
  let text = rawText
  if (SITE) text = text.split(SITE).join('')
  text = text.replace(/https?:\/\/(www\.)?dishapyq\.online/gi, '')
  const links = new Set()
  const patterns = [
    /\]\((\/[^)\s"'#?]*)/g,
    /href=\{?\s*["'`](\/[^"'`#?\s]*)/g,
    /navigateInApp\(\s*["'`](\/[^"'`#?\s]*)/g,
  ]
  for (const re of patterns) {
    for (const m of text.matchAll(re)) {
      const target = m[1]
      if (!target || target.includes('${')) continue
      if (/\.(jpg|jpeg|png|webp|svg|avif|css|js|ico|woff2?)$/i.test(target)) continue
      if (target.startsWith('/seo/articles/images/') || target.startsWith('/images/')) continue
      if (target.startsWith('/api/')) continue
      const n = norm(target)
      if (n && n !== sourceRoute) links.add(n)
    }
  }
  return links
}

function extractOgCrawlerHubs(pages, inbound, sitewide) {
  let text
  try { text = readFileSync('api/og-crawler.js', 'utf8') } catch { return }

  // 1. Sitewide nav & footer in og-crawler
  const navMatch = text.match(/function renderPrimaryNavHtml\(\)[\s\S]*?^\}/m)
  const relMatch = text.match(/function renderRelatedLinksHtml[\s\S]*?^\}/m)
  for (const block of [navMatch?.[0], relMatch?.[0]]) {
    if (!block) continue
    for (const l of extractLinks(block, null)) sitewide.add(l)
  }

  // 2. EXAM_HUB_CONTENT -> /exam/<slug>
  const examBlock = text.match(/const EXAM_HUB_CONTENT = \{([\s\S]*?)\n\};/)
  if (examBlock) {
    const entryRe = /"([^"]+)":\s*\{[\s\S]*?topics:\s*(\[[\s\S]*?\]\s*),?\s*\}/g
    for (const m of examBlock[1].matchAll(entryRe)) {
      const route = norm(`/exam/${m[1]}`)
      if (!pages.has(route)) pages.set(route, 'api/og-crawler.js#EXAM_HUB_CONTENT')
      for (const lm of m[2].matchAll(/"(\/[^"]+)"/g)) {
        const target = norm(lm[1])
        if (target !== route) (inbound.get(target) ?? inbound.set(target, new Set()).get(target)).add(route)
      }
    }
  }

  // 3. TOPIC_HUB_CONTENT -> /topics/<slug>
  const topicBlock = text.match(/const TOPIC_HUB_CONTENT = \{([\s\S]*?)\n\};/)
  if (topicBlock) {
    const entryRe = /"([^"]+)":\s*\{[\s\S]*?exams:\s*(\[[\s\S]*?\]\s*),?\s*\}/g
    for (const m of topicBlock[1].matchAll(entryRe)) {
      const route = norm(`/topics/${m[1]}`)
      if (!pages.has(route)) pages.set(route, 'api/og-crawler.js#TOPIC_HUB_CONTENT')
      for (const lm of m[2].matchAll(/"(\/[^"]+)"/g)) {
        const target = norm(lm[1])
        if (target !== route) (inbound.get(target) ?? inbound.set(target, new Set()).get(target)).add(route)
      }
    }
  }
}

const articleSlugMap = loadArticleSlugMap()
const pages = new Map()
const inbound = new Map()
const sitewide = new Set()

// Ensure all core sitemap hubs exist in pages map
for (const hub of loadCoreHubRoutes()) {
  if (!pages.has(hub)) pages.set(hub, 'api/sitemap.js#CORE_ROUTES')
}

// 1. Markdown articles in seo/articles/*.md -> /news/:dbSlug
for (const file of walk('seo/articles', /\.md$/)) {
  const f = file.split(sep).join('/')
  const prefix = basename(f, '.md')
  const route = articleSlugMap.get(prefix) ?? `/news/${prefix}`
  pages.set(route, f)
  const text = readFileSync(file, 'utf8')
  for (const l of extractLinks(text, route)) {
    (inbound.get(l) ?? inbound.set(l, new Set()).get(l)).add(route)
  }
}

// 2. Compare HTML pages in public/compare/*.html -> /compare or /compare/:slug
for (const file of walk('public/compare', /\.html$/)) {
  const f = file.split(sep).join('/')
  const name = basename(f, '.html')
  const route = name === 'index' ? '/compare' : `/compare/${name}`
  pages.set(route, f)
  const text = readFileSync(file, 'utf8')
  for (const l of extractLinks(text, route)) {
    (inbound.get(l) ?? inbound.set(l, new Set()).get(l)).add(route)
  }
}

// 3. React components in src/components
for (const file of walk('src/components', /\.[jt]sx?$/)) {
  const f = file.split(sep).join('/')
  const text = readFileSync(file, 'utf8')
  if (CHROME.test(f)) {
    for (const l of extractLinks(text, null)) sitewide.add(l)
    continue
  }
  const route = COMPONENT_ROUTES.get(f)
  if (!route) continue
  pages.set(route, f)
  for (const l of extractLinks(text, route)) {
    (inbound.get(l) ?? inbound.set(l, new Set()).get(l)).add(route)
  }
}

// 4. Bot-prerendered hubs in api/og-crawler.js
extractOgCrawlerHubs(pages, inbound, sitewide)

const rows = [...pages]
  .map(([route, file]) => ({
    route,
    file,
    contextualInbound: inbound.get(route)?.size ?? 0,
    linkedFrom: [...(inbound.get(route) ?? [])].sort(),
    inNavOrFooter: sitewide.has(route),
    money: MONEY.test(route),
  }))
  .sort((a, b) => a.contextualInbound - b.contextualInbound || a.route.localeCompare(b.route))

console.log(
  JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      orphanMoneyPages: rows.filter((r) => r.money && r.contextualInbound < 3).map((r) => r.route),
      underlinkedMoneyPages: rows.filter((r) => r.money && r.contextualInbound >= 3 && r.contextualInbound <= 9).map((r) => r.route),
      pages: rows,
    },
    null,
    2
  )
)
