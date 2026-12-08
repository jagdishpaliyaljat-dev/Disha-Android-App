import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
// @ts-expect-error -- Vercel Node ESM route without .d.ts declaration
import handler from "../api/curriculum-sync.js";

function createMockRes() {
  const headers: Record<string, string> = {};
  const res: any = {
    statusCode: 200,
    body: undefined,
    headers,
    setHeader(name: string, value: string) {
      headers[name.toLowerCase()] = String(value);
      return res;
    },
    getHeader(name: string) {
      return headers[name.toLowerCase()];
    },
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    json(payload: unknown) {
      res.body = payload;
      return res;
    },
    send(payload: unknown) {
      res.body = payload;
      return res;
    },
    end(payload?: unknown) {
      if (payload !== undefined) res.body = payload;
      return res;
    },
  };
  return res;
}

function makeJsonResponse(data: unknown, opts: { status?: number; contentRange?: string } = {}) {
  const headers = new Headers({ "content-type": "application/json" });
  if (opts.contentRange) {
    headers.set("content-range", opts.contentRange);
  }
  return new Response(JSON.stringify(data), {
    status: opts.status ?? 200,
    headers,
  });
}

describe("Vercel Edge-Cached Curriculum Sync API (/api/curriculum-sync)", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("handles OPTIONS preflight for https://localhost with CORS headers including If-None-Match", async () => {
    const req: any = {
      method: "OPTIONS",
      headers: { origin: "https://localhost" },
      query: {},
    };
    const res = createMockRes();

    await handler(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.getHeader("access-control-allow-origin")).toBe("https://localhost");
    expect(res.getHeader("access-control-allow-methods")).toContain("GET");
    expect(res.getHeader("access-control-allow-methods")).toContain("OPTIONS");
    expect(res.getHeader("access-control-allow-headers")).toContain("If-None-Match");
    expect(res.getHeader("vary")).toBe("Origin");
  });

  it("allows *.vercel.app preview origins and blocks untrusted origins", async () => {
    const previewReq: any = {
      method: "OPTIONS",
      headers: { origin: "https://disha-preview-123.vercel.app" },
      query: {},
    };
    const previewRes = createMockRes();
    await handler(previewReq, previewRes);
    expect(previewRes.getHeader("access-control-allow-origin")).toBe(
      "https://disha-preview-123.vercel.app"
    );

    const evilReq: any = {
      method: "OPTIONS",
      headers: { origin: "https://evil-attacker.com" },
      query: {},
    };
    const evilRes = createMockRes();
    await handler(evilReq, evilRes);
    expect(evilRes.getHeader("access-control-allow-origin")).toBe("https://dishapyq.online");
  });

  it("returns 405 for POST requests", async () => {
    const req: any = {
      method: "POST",
      headers: { origin: "https://dishapyq.online" },
      query: { mode: "meta" },
    };
    const res = createMockRes();

    await handler(req, res);

    expect(res.statusCode).toBe(405);
  });

  it("returns 400 when mode is missing or invalid", async () => {
    const req: any = {
      method: "GET",
      headers: {},
      query: { mode: "unknown" },
    };
    const res = createMockRes();

    await handler(req, res);

    expect(res.statusCode).toBe(400);
  });

  it("mode=meta returns curriculum + stats, sets Cache-Control & ETag, and honors If-None-Match with 304", async () => {
    const subjects = [
      { id: "sub-1", name: "Rajasthan History", hindi_name: "राजस्थान इतिहास", order_index: 1, updated_at: "2026-12-01T10:00:00Z" },
    ];
    const chapters = [
      { id: "chap-1", subject_id: "sub-1", name: "Ancient", hindi_name: "प्राचीन", order_index: 1, updated_at: "2026-12-01T10:00:00Z" },
    ];
    const topics = [
      { id: "top-1", chapter_id: "chap-1", subject_id: "sub-1", name: "Kalibangan", hindi_name: "कालीबंगा", order_index: 1, updated_at: "2026-12-01T10:00:00Z" },
    ];
    let subtopics = [
      { id: "subtop-1", topic_id: "top-1", chapter_id: "chap-1", subject_id: "sub-1", name: "Kalibangan Pottery", hindi_name: "कालीबंगा मृदभांड", order_index: 1, is_premium: false, updated_at: "2026-12-01T10:00:00Z" },
    ];

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const headers = new Headers(init?.headers);
      expect(headers.get("apikey")).toBeTruthy();
      expect(headers.get("authorization")).toContain("Bearer ");

      if (url.includes("/rest/v1/subjects?")) {
        expect(url).toContain("order=order_index.asc");
        return makeJsonResponse(subjects);
      }
      if (url.includes("/rest/v1/chapters?")) {
        expect(url).toContain("order=order_index.asc");
        return makeJsonResponse(chapters);
      }
      if (url.includes("/rest/v1/topics?")) {
        expect(url).toContain("order=order_index.asc");
        return makeJsonResponse(topics);
      }
      if (url.includes("/rest/v1/subtopics?")) {
        expect(url).toContain("order=order_index.asc");
        return makeJsonResponse(subtopics);
      }
      if (url.includes("/rest/v1/questions?")) {
        expect(url).toContain("deleted_at=is.null");
        expect(url).toContain("or=(verified.is.null,verified.eq.true)");
        expect(url).toContain("limit=1");
        expect(headers.get("prefer")).toBe("count=exact");
        return makeJsonResponse(
          [{ updated_at: "2026-12-03T12:30:00.000Z", created_at: "2026-12-01T00:00:00.000Z" }],
          { contentRange: "0-0/5873" }
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const req1: any = {
      method: "GET",
      headers: { origin: "https://dishapyq.online" },
      query: { mode: "meta" },
    };
    const res1 = createMockRes();
    await handler(req1, res1);

    expect(res1.statusCode).toBe(200);
    expect(res1.getHeader("cache-control")).toBe(
      "public, s-maxage=900, stale-while-revalidate=86400"
    );
    expect(res1.getHeader("etag")).toBeTruthy();
    expect(res1.body).toMatchObject({
      subjects,
      chapters,
      topics,
      subtopics,
      totalQuestions: 5873,
      latestUpdatedAt: "2026-12-03T12:30:00.000Z",
    });
    expect(typeof res1.body.versionHash).toBe("string");
    expect(res1.body.versionHash.length).toBeGreaterThanOrEqual(8);

    const req304: any = {
      method: "GET",
      headers: {
        origin: "https://dishapyq.online",
        "if-none-match": res1.getHeader("etag"),
      },
      query: { mode: "meta" },
    };
    const res304 = createMockRes();
    await handler(req304, res304);

    expect(res304.statusCode).toBe(304);
    expect(res304.getHeader("etag")).toBe(res1.getHeader("etag"));
    expect(res304.getHeader("cache-control")).toBe(
      "public, s-maxage=900, stale-while-revalidate=86400"
    );

    // Verify subtopics changes alter versionHash and ETag
    subtopics = [
      ...subtopics,
      { id: "subtop-2", topic_id: "top-1", chapter_id: "chap-1", subject_id: "sub-1", name: "Kalibangan Seals", hindi_name: "कालीबंगा मुहरें", order_index: 2, is_premium: false, updated_at: "2026-12-03T12:00:00Z" },
    ];
    const res2 = createMockRes();
    await handler({ method: "GET", headers: { origin: "https://dishapyq.online" }, query: { mode: "meta" } } as any, res2);
    expect(res2.statusCode).toBe(200);
    expect(res2.body.subtopics).toEqual(subtopics);
    expect(res2.body.versionHash).not.toBe(res1.body.versionHash);
    expect(res2.getHeader("etag")).not.toBe(res1.getHeader("etag"));
  });

  it("mode=meta falls back to empty subtopics on 404 only and returns 502 on non-404 subtopics errors", async () => {
    const makeBaseMock = (subtopicsHandler: () => Promise<Response> | Response) =>
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/rest/v1/subjects?")) return makeJsonResponse([]);
        if (url.includes("/rest/v1/chapters?")) return makeJsonResponse([]);
        if (url.includes("/rest/v1/topics?")) return makeJsonResponse([]);
        if (url.includes("/rest/v1/subtopics?")) return subtopicsHandler();
        if (url.includes("/rest/v1/questions?")) {
          return makeJsonResponse([], { contentRange: "0-0/0" });
        }
        throw new Error(`Unexpected URL: ${url}`);
      });

    // 404 (pre-migration missing table) degrades gracefully to []
    globalThis.fetch = makeBaseMock(() => new Response("Not Found", { status: 404 })) as unknown as typeof fetch;
    const res404 = createMockRes();
    await handler({ method: "GET", headers: {}, query: { mode: "meta" } } as any, res404);
    expect(res404.statusCode).toBe(200);
    expect(res404.body.subtopics).toEqual([]);

    // 429 rate-limit must NOT be swallowed into [] and must return 502 no-store
    globalThis.fetch = makeBaseMock(() => new Response("Too Many Requests", { status: 429 })) as unknown as typeof fetch;
    const res429 = createMockRes();
    await handler({ method: "GET", headers: {}, query: { mode: "meta" } } as any, res429);
    expect(res429.statusCode).toBe(502);
    expect(res429.getHeader("cache-control")).toBe("no-store");

    // Transient network error must NOT be swallowed into [] and must return 502 no-store
    globalThis.fetch = makeBaseMock(() => Promise.reject(new TypeError("fetch failed"))) as unknown as typeof fetch;
    const resNet = createMockRes();
    await handler({ method: "GET", headers: {}, query: { mode: "meta" } } as any, resNet);
    expect(resNet.statusCode).toBe(502);
    expect(resNet.getHeader("cache-control")).toBe("no-store");
  });

  it("mode=delta rejects invalid since with 400", async () => {
    const reqMissing: any = {
      method: "GET",
      headers: {},
      query: { mode: "delta" },
    };
    const resMissing = createMockRes();
    await handler(reqMissing, resMissing);
    expect(resMissing.statusCode).toBe(400);

    const reqBad: any = {
      method: "GET",
      headers: {},
      query: { mode: "delta", since: "not-an-iso-date" },
    };
    const resBad = createMockRes();
    await handler(reqBad, resBad);
    expect(resBad.statusCode).toBe(400);
  });

  it("mode=delta queries deleted_at=is.null + updated_at=gt.<since> with limit=500 and sets hasMore=true when 500 rows returned", async () => {
    const since = "2026-12-02T00:00:00.000Z";
    const rows500 = Array.from({ length: 500 }, (_, i) => ({
      id: `q-${i}`,
      question: `Question ${i}`,
      options: ["A", "B", "C", "D"],
      correct_answer: 0,
      explanation: "Exp",
      subject_id: "sub-1",
      chapter_id: "chap-1",
      topic_id: "top-1",
      subtopic_id: i % 2 === 0 ? "subtop-1" : null,
      exam: "RAS",
      year: 2024,
      level: "medium",
      verified: true,
      created_at: "2026-12-01T00:00:00.000Z",
      updated_at: "2026-12-03T01:00:00.000Z",
    }));

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      expect(url).toContain("/rest/v1/questions?");
      expect(url).toContain("subtopic_id");
      expect(url).toContain("deleted_at=is.null");
      expect(url).toContain("or=(verified.is.null,verified.eq.true)");
      expect(url).toContain(`updated_at=gt.${encodeURIComponent(since)}`);
      expect(url).toContain("limit=500");
      expect(url).toContain("offset=500");
      return makeJsonResponse(rows500);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const req: any = {
      method: "GET",
      headers: {},
      query: { mode: "delta", since, page: "1" },
    };
    const res = createMockRes();
    await handler(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.getHeader("cache-control")).toBe(
      "public, s-maxage=300, stale-while-revalidate=3600"
    );
    expect(res.body.page).toBe(1);
    expect(res.body.pageSize).toBe(500);
    expect(res.body.hasMore).toBe(true);
    expect(res.body.questions).toHaveLength(500);
    expect(res.body.questions[0].correct_answer).toBe(0);
    expect(res.body.questions[0].subtopic_id).toBe("subtop-1");
    expect(typeof res.body.serverTime).toBe("string");
  });

  it("mode=page caps limit=800, filters deleted_at=is.null, and sets 1800s Cache-Control", async () => {
    const sampleQuestions = [
      {
        id: "q-1",
        question: "Capital of Rajasthan?",
        options: ["Jaipur", "Jodhpur", "Udaipur", "Kota"],
        correct_answer: 0,
        explanation: "Jaipur is the capital.",
        subject_id: "sub-1",
        chapter_id: "chap-1",
        topic_id: "top-1",
        subtopic_id: "subtop-1",
        exam: "CET",
        year: 2024,
        level: "easy",
        verified: true,
        created_at: "2026-12-01T00:00:00.000Z",
        updated_at: "2026-12-01T00:00:00.000Z",
      },
    ];

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const headers = new Headers(init?.headers);
      expect(url).toContain("/rest/v1/questions?");
      expect(url).toContain("subtopic_id");
      expect(url).toContain("deleted_at=is.null");
      expect(url).toContain("or=(verified.is.null,verified.eq.true)");
      expect(url).toContain("order=id.asc");
      expect(url).toContain("limit=800");
      expect(url).toContain("offset=1600");
      expect(headers.get("prefer")).toBe("count=exact");
      return makeJsonResponse(sampleQuestions, { contentRange: "1600-1600/1601" });
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const req: any = {
      method: "GET",
      headers: {},
      query: { mode: "page", page: "2", limit: "9999" },
    };
    const res = createMockRes();
    await handler(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.getHeader("cache-control")).toBe(
      "public, s-maxage=1800, stale-while-revalidate=86400"
    );
    expect(res.body).toEqual({
      questions: sampleQuestions,
      page: 2,
      pageSize: 800,
      hasMore: false,
      totalQuestions: 1601,
    });
  });

  it("returns 502 with Cache-Control: no-store when Supabase REST fails", async () => {
    globalThis.fetch = vi.fn(async () => new Response("Internal Error", { status: 500 })) as unknown as typeof fetch;

    const req: any = {
      method: "GET",
      headers: {},
      query: { mode: "meta" },
    };
    const res = createMockRes();
    await handler(req, res);

    expect(res.statusCode).toBe(502);
    expect(res.getHeader("cache-control")).toBe("no-store");
    expect(res.body).toHaveProperty("error");
  });
});
