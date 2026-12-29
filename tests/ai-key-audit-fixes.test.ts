import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "..");
const gatewaySrc = fs.readFileSync(path.join(ROOT, "supabase/functions/ai-gateway/index.ts"), "utf8");
const adminUiSrc = fs.readFileSync(path.join(ROOT, "src/components/admin/AIApiManagementSection.tsx"), "utf8");
const sqlSrc = fs.readFileSync(path.join(ROOT, "supabase/migrations/20261229_ai_key_request_count_atomic.sql"), "utf8");
const workflowSrc = fs.readFileSync(path.join(ROOT, ".github/workflows/supabase-sql-apply.yml"), "utf8");

describe("AI Chat API Key Audit Fixes", () => {
  it("excludes local-only cliproxy keys from action='chat' pool", () => {
    const chatPoolSection = gatewaySrc.slice(
      gatewaySrc.indexOf("const nonAuthFailedKeys ="),
      gatewaySrc.indexOf("const activePool =")
    );
    expect(chatPoolSection).toContain('k.provider !== "cliproxy"');
  });

  it("uses atomic service_role-only increment_ai_key_request_count RPC in both chat and video_notes", () => {
    expect(sqlSrc).toContain("CREATE OR REPLACE FUNCTION public.increment_ai_key_request_count(p_key_id TEXT)");
    expect(sqlSrc).toContain("SET search_path = public, pg_catalog");
    expect(sqlSrc).toContain("request_count = COALESCE(request_count, 0) + 1");
    expect(sqlSrc).toContain("REVOKE ALL ON FUNCTION public.increment_ai_key_request_count(TEXT) FROM PUBLIC, anon, authenticated;");
    expect(sqlSrc).toContain("GRANT EXECUTE ON FUNCTION public.increment_ai_key_request_count(TEXT) TO service_role;");
    expect(workflowSrc).toContain("supabase/migrations/20261229_ai_key_request_count_atomic.sql");

    const rpcCalls = gatewaySrc.match(/\.rpc\("increment_ai_key_request_count",\s*\{\s*p_key_id:\s*candidate\.id\s*\}\)/g) || [];
    expect(rpcCalls.length).toBe(2);
    expect(gatewaySrc).toContain("cachedCandidate.request_count = (Number(cachedCandidate.request_count) || 0) + 1;");
  });

  it("enforces distributed daily guest rate limit in ai-gateway chat", () => {
    expect(gatewaySrc).toContain("const GUEST_CHAT_DAILY_MAX_REQ = 20;");
    expect(gatewaySrc).toContain("fn:ai-gateway:guest-daily:${rateLimitKey}:");
    expect(gatewaySrc).toContain('code: "GUEST_DAILY_LIMIT_EXCEEDED"');
  });

  it("persists test_key failures to DB, invalidates cache, and refreshes Admin UI", () => {
    const testKeySection = gatewaySrc.slice(
      gatewaySrc.indexOf('if (action === "test_key")'),
      gatewaySrc.indexOf('if (action === "list_provider_models")')
    );
    expect(testKeySection).toContain("last_error: errorMsg");
    expect(testKeySection).toContain('isAuth ? "auth_failed" : isRate ? "rate_limited" : "temporarily_unavailable"');
    expect((testKeySection.match(/invalidateKeyPoolCache\(\);/g) || []).length).toBe(2);

    const failureBranch = adminUiSrc.slice(
      adminUiSrc.indexOf("id: config.id,\n          success: false,"),
      adminUiSrc.indexOf("} catch (err: any) {")
    );
    expect(failureBranch).toContain("fetchConfigs();");
  });

  describe("api/ai-proxy.js DISABLE_LEGACY_AI_PROXY kill-switch", () => {
    const origFlag = process.env.DISABLE_LEGACY_AI_PROXY;

    beforeEach(() => {
      delete process.env.DISABLE_LEGACY_AI_PROXY;
    });

    afterEach(() => {
      if (origFlag === undefined) {
        delete process.env.DISABLE_LEGACY_AI_PROXY;
      } else {
        process.env.DISABLE_LEGACY_AI_PROXY = origFlag;
      }
    });

    it("returns 410 Gone when DISABLE_LEGACY_AI_PROXY=true", async () => {
      process.env.DISABLE_LEGACY_AI_PROXY = "true";
      const { default: handler } = await import("../api/ai-proxy.js");
      let statusCode = 0;
      let jsonBody: any = null;
      const res: any = {
        setHeader: () => {},
        status(code: number) {
          statusCode = code;
          return this;
        },
        json(body: any) {
          jsonBody = body;
          return this;
        },
        send() {
          return this;
        },
      };
      await handler({ method: "POST", headers: { origin: "https://dishapyq.online" }, body: {} }, res);
      expect(statusCode).toBe(410);
      expect(jsonBody?.code).toBe("LEGACY_AI_PROXY_DISABLED");
    });
  });
});
