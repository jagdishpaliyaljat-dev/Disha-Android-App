// Build-time static sitemap generation (2026-12-15).
//
// Pages Functions are not registered on this project's deployments
// (verified live: /api/* and /sitemap.xml 404 on production AND
// preview despite successful bundle uploads), so the dynamic
// api/sitemap.js handler never runs in production. This script
// invokes the SAME handler at build time with a mock response and
// writes its XML to dist/sitemap.xml, which Pages serves as a plain
// static asset — no function registration required.
//
// Core routes + fallbacks always ship even if Supabase is
// unreachable (handler degrades gracefully), so the output is
// valid either way; the count guard below fails the build rather
// than deploying an (almost) empty sitemap.

import fs from "node:fs";
import path from "node:path";
import handler from "../api/sitemap.js";

const outPath = path.join(process.cwd(), "dist", "sitemap.xml");

let statusCode = 0;
let xml = "";
const mockRes = {
  headers: {},
  setHeader(k, v) {
    this.headers[k] = v;
  },
  status(code) {
    statusCode = code;
    return this;
  },
  send(body) {
    xml = String(body || "");
    return this;
  },
};

await handler({}, mockRes);

if (statusCode !== 200 || !xml.includes("<urlset")) {
  console.error(`sitemap generation failed: status=${statusCode}, body starts: ${xml.slice(0, 120)}`);
  process.exit(1);
}

const urlCount = (xml.match(/<loc>/g) || []).length;
// Floor = 36 core routes + 3 bundled fallback articles. Below that the
// handler is truly broken. At the floor the Supabase REST lookup timed out
// in CI (degraded-but-valid output by design) — warn, don't block deploy.
if (urlCount < 39) {
  console.error(`sitemap generation suspiciously small: ${urlCount} urls (expected >= 39)`);
  process.exit(1);
}
if (urlCount < 40) {
  console.warn(`sitemap generation degraded (Supabase REST unreachable?): ${urlCount} urls — core + fallbacks only`);
}

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, xml);
console.log(`sitemap.xml written: ${urlCount} urls, ${xml.length} bytes -> ${outPath}`);
