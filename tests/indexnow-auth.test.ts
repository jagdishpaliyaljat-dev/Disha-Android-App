// Regression (E2E audit P2): api/indexnow.js previously authorized ANY
// authenticated student account and compared the admin secret with ===.
// Only staff-role accounts (or the secret) may trigger submissions, and
// the secret comparison must be constant-time.
// Also covers the vercel.json cache-header split (hashed /assets stay
// immutable; unhashed public images no longer get a 1-year immutable
// cache; /sw.js must revalidate).
import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

process.env.SUPABASE_URL = "https://example.supabase.co";
process.env.SUPABASE_ANON_KEY = "anon-test-key";
process.env.INDEXNOW_ADMIN_SECRET = "test-admin-secret-value";

const USERS: Record<string, { id: string; role: string; staff_role?: string }> = {
  "student-token": { id: "stu-1", role: "student" },
  "admin-token": { id: "adm-1", role: "admin" },
  "support-token": { id: "sup-1", role: "student", staff_role: "support_agent" },
};

vi.stubGlobal("fetch", async (url: string, opts: any = {}) => {
  const u = String(url);
  if (u.includes("/auth/v1/user")) {
    const auth = String(opts.headers?.Authorization || "");
    const token = auth.replace(/^Bearer\s+/i, "");
    const user = USERS[token];
    if (!user) return { ok: false, status: 401, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => ({ id: user.id, app_metadata: {} }) };
  }
  if (u.includes("/rest/v1/profiles")) {
    const token = String(opts.headers?.Authorization || "").replace(/^Bearer\s+/i, "");
    const user = USERS[token];
    if (!user) return { ok: true, status: 200, json: async () => [] };
    return { ok: true, status: 200, json: async () => [{ role: user.role, staff_role: user.staff_role || null }] };
  }
  if (u.includes("api.indexnow.org")) {
    return { ok: true, status: 200, json: async () => ({}) };
  }
  return { ok: false, status: 404, json: async () => ({}) };
});

function makeRes() {
  const res: any = {
    headers: {},
    statusCode: 200,
    body: undefined,
    setHeader(k: string, v: string) { this.headers[k] = v; },
    status(c: number) { this.statusCode = c; return this; },
    json(b: any) { this.body = b; return this; },
  };
  return res;
}

let ipCounter = 0;
function makeReq(headers: Record<string, string>) {
  ipCounter++;
  return {
    method: "POST",
    headers: { "x-forwarded-for": `203.0.113.${ipCounter}`, ...headers },
    body: JSON.stringify({ urls: ["https://dishapyq.online/news/test-article"] }),
  } as any;
}

describe("api/indexnow.js authorization (P2 regression)", () => {
  let handler: any;
  beforeEach(async () => {
    handler = (await import("../api/indexnow.js")).default;
  });

  it("rejects a student JWT (role=student)", async () => {
    const res = makeRes();
    await handler(makeReq({ authorization: "Bearer student-token" }), res);
    expect(res.statusCode).toBe(401);
  });

  it("allows an admin-role JWT", async () => {
    const res = makeRes();
    await handler(makeReq({ authorization: "Bearer admin-token" }), res);
    expect(res.statusCode).toBe(200);
    expect(res.body?.submittedCount).toBe(1);
  });

  it("allows a staff_role (support_agent) JWT", async () => {
    const res = makeRes();
    await handler(makeReq({ authorization: "Bearer support-token" }), res);
    expect(res.statusCode).toBe(200);
  });

  it("allows the admin secret header and rejects a wrong secret without throwing", async () => {
    const ok = makeRes();
    await handler(makeReq({ "x-indexnow-secret": "test-admin-secret-value" }), ok);
    expect(ok.statusCode).toBe(200);

    const bad = makeRes();
    await handler(makeReq({ "x-indexnow-secret": "test-admin-secret-valuX", authorization: "Bearer student-token" }), bad);
    expect(bad.statusCode).toBe(401);
  });
});

describe("public/_headers cache headers (P2 regression)", () => {
  const raw = readFileSync(join(process.cwd(), "public/_headers"), "utf8");
  const cacheFor = (pattern: string) => {
    const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const m = raw.match(new RegExp(`^${escaped}\\s*\\n(?:  [^\\n]*\\n)*?  Cache-Control:\\s*([^\\n]+)`, "m"));
    return m ? m[1].trim() : "";
  };

  it("hashed /assets stay immutable", () => {
    expect(cacheFor("/assets/*")).toContain("immutable");
  });

  it("unhashed public images are NOT locked in for a year", () => {
    for (const ext of ["/*.png", "/*.jpg", "/*.jpeg", "/*.webp", "/*.avif", "/*.svg", "/*.ico", "/*.gif"]) {
      const v = cacheFor(ext);
      expect(v, ext).toBeTruthy();
      expect(v, ext).not.toContain("31536000");
      expect(v, ext).not.toContain("immutable");
    }
    const imgs = cacheFor("/images/*");
    expect(imgs).toBeTruthy();
    expect(imgs).not.toContain("31536000");
    expect(imgs).not.toContain("immutable");
  });

  it("/sw.js must revalidate", () => {
    expect(cacheFor("/sw.js")).toContain("max-age=0");
  });
});
