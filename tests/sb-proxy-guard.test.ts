// Regression (E2E audit P1-3): api/sb.js previously proxied ANY method to
// ANY Supabase sub-path with no throttle. It must now allowlist API
// surfaces (rest/auth/storage/realtime + known Edge Functions), reject
// everything else with 403, and rate-limit per IP with 429.
import { describe, it, expect, vi, beforeEach } from "vitest";

let fetchCalls: string[] = [];

vi.stubGlobal("fetch", async (url: string) => {
  fetchCalls.push(String(url));
  return {
    status: 200,
    headers: { get: () => null },
    arrayBuffer: async () => new ArrayBuffer(0),
  };
});

function makeRes() {
  const res: any = {
    headers: {},
    statusCode: 200,
    body: undefined,
    setHeader(k: string, v: string) { this.headers[k] = v; },
    status(c: number) { this.statusCode = c; return this; },
    json(b: any) { this.body = b; return this; },
    send(b: any) { this.body = b; return this; },
    end() { return this; },
  };
  return res;
}

function makeReq(sbpath: string, ip = "203.0.113.10") {
  return {
    method: "GET",
    headers: { origin: "https://dishapyq.online", "x-forwarded-for": ip },
    query: { __sbpath: sbpath },
    url: `/sb/${sbpath}`,
    body: undefined,
  } as any;
}

describe("api/sb.js proxy guard (P1-3 regression)", () => {
  let handler: any;

  beforeEach(async () => {
    fetchCalls = [];
    handler = (await import("../api/sb.js")).default;
  });

  it("proxies allowed PostgREST paths", async () => {
    const res = makeRes();
    await handler(makeReq("rest/v1/questions"), res);
    expect(res.statusCode).toBe(200);
    expect(fetchCalls.some((u) => u.includes("/rest/v1/questions"))).toBe(true);
  });

  it("proxies known Edge Function paths but rejects unknown functions", async () => {
    const ok = makeRes();
    await handler(makeReq("functions/v1/create-cashfree-order"), ok);
    expect(ok.statusCode).toBe(200);

    const bad = makeRes();
    await handler(makeReq("functions/v1/not-a-real-function"), bad);
    expect(bad.statusCode).toBe(403);
  });

  it("rejects non-API sub-paths with 403 without touching upstream", async () => {
    for (const path of ["account/v1/users", "pg/query", "auth/v1/../rest/v1/questions"]) {
      const res = makeRes();
      await handler(makeReq(path), res);
      expect([400, 403]).toContain(res.statusCode);
    }
    expect(fetchCalls).toHaveLength(0);
  });

  it("rate-limits a single IP after the global budget (429)", async () => {
    const ip = "198.51.100.99";
    let lastStatus = 200;
    // Budget is 900/min per instance; drive past it with the mocked upstream.
    for (let i = 0; i < 905; i++) {
      const res = makeRes();
      await handler(makeReq("rest/v1/questions", ip), res);
      lastStatus = res.statusCode;
      if (lastStatus === 429) break;
    }
    expect(lastStatus).toBe(429);
  });
});
