import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

const ROOT = path.resolve(__dirname, "..");
const scriptSrc = fs.readFileSync(path.join(ROOT, "scripts/generate_sitemap.mjs"), "utf8");
const workflowSrc = fs.readFileSync(path.join(ROOT, ".github/workflows/cloudflare-pages-test.yml"), "utf8");
const redirectsSrc = fs.readFileSync(path.join(ROOT, "public/_redirects"), "utf8");

describe("Static build-time sitemap (Pages Functions workaround)", () => {
  it("generator reuses the api/sitemap handler via a mock response", () => {
    expect(scriptSrc).toContain('from "../api/sitemap.js"');
    expect(scriptSrc).toContain("dist");
    expect(scriptSrc).toContain("sitemap.xml");
  });

  it("generator fails the build on an empty or suspicious sitemap", () => {
    expect(scriptSrc).toContain("urlCount < 40");
    expect(scriptSrc).toContain("process.exit(1)");
  });

  it("deploy workflow runs the generator after the web build", () => {
    const buildIdx = workflowSrc.indexOf("pnpm run build");
    const genIdx = workflowSrc.indexOf("generate_sitemap.mjs");
    expect(buildIdx).toBeGreaterThan(-1);
    expect(genIdx).toBeGreaterThan(buildIdx);
  });

  it("_redirects no longer rewrites /sitemap.xml to the unregistered function", () => {
    expect(redirectsSrc).not.toContain("/sitemap.xml /api/sitemap 200");
  });
});
