// Regression (E2E audit P1-6): api/ai-proxy.js previously had ONLY a
// per-IP limit, so one student could burn server AI quota freely (and
// hostel users sharing one IP exhausted each other's bucket). A per-user
// quota keyed by the verified Supabase user id must now cap each account,
// while other accounts on the same IP remain unaffected.
import { describe, it, expect, vi, beforeEach } from "vitest";

const state = vi.hoisted(() => ({ userId: "user-1" }));

process.env.SUPABASE_URL = "https://example.supabase.co";
process.env.SUPABASE_ANON_KEY = "anon-test-key";
process.env.GEMINI_API_KEY = "gemini-test-key";
delete process.env.OPENROUTER_API_KEY;

vi.stubGlobal("fetch", async (url: string) => {
  const u = String(url);
  if (u.includes("/auth/v1/user")) {
    return { ok: true, status: 200, json: async () => ({ id: state.userId }) };
  }
  if (u.includes("generativelanguage.googleapis.com")) {
    return {
      ok: true,
      status: 200,
      json: async () => ({ candidates: [{ content: { parts: [{ text: "answer" }] } }] }),
    };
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
    send(b: any) { this.body = b; return this; },
  };
  return res;
}

function makeReq(ip: string) {
  return {
    method: "POST",
    headers: {
      origin: "https://dishapyq.online",
      authorization: "Bearer token-for-" + state.userId,
      "x-forwarded-for": ip,
    },
    body: JSON.stringify({ prompt: "Explain photosynthesis" }),
  } as any;
}

describe("api/ai-proxy.js per-user quota (P1-6 regression)", () => {
  let handler: any;

  beforeEach(async () => {
    handler = (await import("../api/ai-proxy.js")).default;
  });

  it("caps one account at 30/min even from a fresh IP, other accounts unaffected", async () => {
    state.userId = "user-quota-a";
    let okCount = 0;
    let lastStatus = 200;
    for (let i = 0; i < 34; i++) {
      const res = makeRes();
      await handler(makeReq(`10.0.0.${i}`), res); // rotating IPs defeat IP-only limits
      if (res.statusCode === 200) okCount++;
      lastStatus = res.statusCode;
      if (lastStatus === 429) break;
    }
    expect(okCount).toBe(30);
    expect(lastStatus).toBe(429);

    // A different verified account still gets served immediately.
    state.userId = "user-quota-b";
    const res2 = makeRes();
    await handler(makeReq("10.9.9.9"), res2);
    expect(res2.statusCode).toBe(200);
    expect(res2.body?.text).toBe("answer");
  });

  it("still rejects unauthenticated requests with 401", async () => {
    const req = makeReq("10.1.1.1");
    delete req.headers.authorization;
    const res = makeRes();
    await handler(req, res);
    expect(res.statusCode).toBe(401);
  });
});
