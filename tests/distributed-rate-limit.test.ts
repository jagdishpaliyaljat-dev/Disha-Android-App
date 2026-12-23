import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, vi } from "vitest";
import {
  checkDistributedRateLimit,
  checkInMemoryRateLimit,
  type RateLimitEntry,
} from "../supabase/functions/_shared/rateLimit";

const ROOT = path.resolve(__dirname, "..");

describe("Distributed rate limiting (RPC + fail-safe fallback)", () => {
  it("defines strict RLS and service_role-only grants in SQL migration", () => {
    const sql = fs.readFileSync(
      path.join(ROOT, "supabase/migrations/20261223_distributed_rate_limits.sql"),
      "utf8"
    );
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.api_rate_limits");
    expect(sql).toContain("ENABLE ROW LEVEL SECURITY");
    expect(sql).toContain("REVOKE ALL ON TABLE public.api_rate_limits FROM PUBLIC, anon, authenticated");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.check_rate_limit");
    expect(sql).toContain("SET search_path = public, pg_temp");
    expect(sql).toContain("REVOKE ALL ON FUNCTION public.check_rate_limit");
    expect(sql).toContain("TO service_role");
  });

  it("uses distributed RPC result when Supabase RPC succeeds", async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: { allowed: false, count: 11, limit: 10 },
      error: null,
    });
    const fallbackMap = new Map<string, RateLimitEntry>();
    const res = await checkDistributedRateLimit(
      { rpc },
      { key: "fn:test:ip:1.2.3.4", limit: 10, windowMs: 60_000, fallbackMap }
    );

    expect(rpc).toHaveBeenCalledWith("check_rate_limit", {
      p_bucket_key: "fn:test:ip:1.2.3.4",
      p_max_hits: 10,
      p_window_seconds: 60,
    });
    expect(res).toEqual({ allowed: false, count: 11, source: "distributed" });
    expect(fallbackMap.size).toBe(0);
  });

  it("falls back safely to in-memory map on RPC failure", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const rpc = vi.fn().mockResolvedValue({ data: null, error: new Error("DB down") });
      const fallbackMap = new Map<string, RateLimitEntry>();

      const r1 = await checkDistributedRateLimit(
        { rpc },
        { key: "fn:test:ip:5.6.7.8", limit: 2, windowMs: 60_000, fallbackMap }
      );
      const r2 = await checkDistributedRateLimit(
        { rpc },
        { key: "fn:test:ip:5.6.7.8", limit: 2, windowMs: 60_000, fallbackMap }
      );
      const r3 = await checkDistributedRateLimit(
        { rpc },
        { key: "fn:test:ip:5.6.7.8", limit: 2, windowMs: 60_000, fallbackMap }
      );

      expect(r1).toEqual({ allowed: true, count: 1, source: "memory_fallback" });
      expect(r2).toEqual({ allowed: true, count: 2, source: "memory_fallback" });
      expect(r3).toEqual({ allowed: false, count: 3, source: "memory_fallback" });
    } finally {
      warnSpy.mockRestore();
    }
  });

  it("resets fixed-window counters after windowMs expires", () => {
    const map = new Map<string, RateLimitEntry>();
    expect(checkInMemoryRateLimit(map, "k", 1, 1000, 100, 10_000)).toBe(true);
    expect(checkInMemoryRateLimit(map, "k", 1, 1000, 100, 10_500)).toBe(false);
    expect(checkInMemoryRateLimit(map, "k", 1, 1000, 100, 11_001)).toBe(true);
  });

  it("wires checkDistributedRateLimit into all 6 target Edge Functions", () => {
    for (const fn of [
      "phone-email-login",
      "ai-gateway",
      "admin-manage-orders",
      "entitlement-guard",
      "admob-reporting-sync",
      "send-fcm-push",
    ]) {
      const code = fs.readFileSync(
        path.join(ROOT, "supabase/functions", fn, "index.ts"),
        "utf8"
      );
      expect(code, fn).toContain("checkDistributedRateLimit");
      expect(code, fn).toContain("../_shared/rateLimit.ts");
    }
  });
});
