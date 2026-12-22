// Regression (E2E audit P2): og-crawler served fabricated indexable 200
// pages for ANY /exam/<slug> or /topics/<slug>. Known exam slugs and
// real (preset or DB-backed) topic slugs still get 200; invented slugs
// must get a real 404 + noindex.
import { describe, it, expect, vi, beforeEach } from "vitest";

const state = vi.hoisted(() => ({ subjectsFail: false }));

vi.stubGlobal("fetch", async (url: string) => {
  const u = String(url);
  if (u.includes("/rest/v1/subjects")) {
    if (state.subjectsFail) throw new Error("db down");
    return { ok: true, status: 200, json: async () => [{ name: "Rajasthan History" }, { name: "Computer Science" }] };
  }
  // Exam validation: "Si" (si-mains) and "RAS" (ras) have published papers;
  // "REET" (reet) is a known hub with 0 published papers yet.
  if (u.includes("/rest/v1/pyq_papers") && (u.includes("*Si*") || u.includes("*RAS*"))) {
    return { ok: true, status: 200, json: async () => [{ id: "paper-1", title: "RAS Prelims 2023", paper_year: "2023", question_count: 150 }] };
  }
  return { ok: true, status: 200, json: async () => [] };
});

function makeRes() {
  const res: any = {
    headers: {},
    statusCode: 200,
    body: "",
    setHeader(k: string, v: string) { this.headers[k] = v; },
    status(c: number) { this.statusCode = c; return this; },
    send(b: string) { this.body = b; return this; },
    json(b: any) { this.body = JSON.stringify(b); return this; },
    end() { return this; },
  };
  return res;
}

describe("og-crawler soft-404 guard (P2 regression)", () => {
  let handler: any;

  beforeEach(async () => {
    state.subjectsFail = false;
    handler = (await import("../api/og-crawler.js")).default;
  });

  const get = async (route: string) => {
    const res = makeRes();
    await handler({ query: { route }, headers: {}, method: "GET" }, res);
    return res;
  };

  it("known exam slug with published papers -> 200 indexable", async () => {
    const res = await get("/exam/ras");
    expect(res.statusCode).toBe(200);
    expect(res.body).not.toContain("noindex");
    expect(res.body).toContain("<table");
  });

  it("known exam slug without published papers (empty hub) -> 200 noindex, follow with pattern table", async () => {
    const res = await get("/exam/reet");
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('<meta name="robots" content="noindex, follow" />');
    expect(res.body).toContain("<table");
    expect(res.body).toContain("currently being uploaded");
  });

  it("invented exam slug -> real 404 + noindex", async () => {
    const res = await get("/exam/totally-fake-exam");
    expect(res.statusCode).toBe(404);
    expect(res.body).toContain("noindex");
    expect(res.headers["Cache-Control"]).toBe("no-store");
  });

  it("DB-backed topic slug -> 200", async () => {
    const res = await get("/topics/computer-science");
    expect(res.statusCode).toBe(200);
  });

  it("invented topic slug -> real 404 + noindex", async () => {
    const res = await get("/topics/fake-subject-xyz");
    expect(res.statusCode).toBe(404);
    expect(res.body).toContain("noindex");
  });

  it("preset topic slug -> 200 without DB", async () => {
    const res = await get("/topics/rajasthan-history");
    expect(res.statusCode).toBe(200);
  });

  it("non-preset exam with published papers (DB-validated) -> 200", async () => {
    const res = await get("/exam/si-mains");
    expect(res.statusCode).toBe(200);
  });

  it("DB outage fails open for topic slugs (no mass-404 during outage)", async () => {
    state.subjectsFail = true;
    const res = await get("/topics/some-new-subject");
    expect(res.statusCode).toBe(200);
  });
});
