import fs from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";

const ROOT = path.resolve(__dirname, "..");

describe("CSP script-src hardening (no unsafe-inline)", () => {
  it("removes 'unsafe-inline' from script-src in public/_headers", () => {
    const headers = fs.readFileSync(path.join(ROOT, "public/_headers"), "utf8");
    const cspLine = headers
      .split("\n")
      .find((line) => line.trim().startsWith("Content-Security-Policy:"));
    expect(cspLine).toBeTruthy();

    const scriptSrc = (cspLine || "").match(/script-src\s+([^;]+)/i)?.[1] || "";
    expect(scriptSrc).toContain("'self'");
    expect(scriptSrc).toContain("https://eu-assets.i.posthog.com");
    expect(scriptSrc).toContain("https://us-assets.i.posthog.com");
    expect(scriptSrc).toContain("https://static.cloudflareinsights.com");
    expect(scriptSrc).not.toContain("'unsafe-inline'");
    expect(scriptSrc).not.toContain("'unsafe-eval'");
  });

  it("extracts all executable inline scripts from index.html into public/boot/*.js", () => {
    const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
    const scriptMatches = Array.from(html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi));
    expect(scriptMatches.length).toBeGreaterThanOrEqual(5);

    for (const [, attrs, body] of scriptMatches) {
      const isDataBlock = /type=["']application\/ld\+json["']/i.test(attrs);
      const hasSrc = /\bsrc=/i.test(attrs);
      if (!isDataBlock && !hasSrc) {
        expect(body.trim(), `Unexpected executable inline script with attrs: ${attrs}`).toBe("");
      }
    }

    for (const file of [
      "bootstrap-guard.js",
      "chrome74-polyfills.js",
      "gtag-init.js",
      "theme-prepaint.js",
    ]) {
      expect(html).toContain(`src="/boot/${file}"`);
      expect(fs.existsSync(path.join(ROOT, "public/boot", file))).toBe(true);
    }
  });

  it("does not emit inline onload handlers from vite.config.ts", () => {
    const viteCfg = fs.readFileSync(path.join(ROOT, "vite.config.ts"), "utf8");
    expect(viteCfg).not.toContain('onload="this.media=\'all\'"');
    expect(viteCfg).not.toContain("onload=\"this.media='all'\"");
  });
});
