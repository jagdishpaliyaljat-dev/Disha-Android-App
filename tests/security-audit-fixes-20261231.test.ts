import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { webcrypto } from "node:crypto";
import {
  getClientIp,
  checkInMemoryRateLimit,
  createIpRateLimiter,
  type RateLimitEntry,
} from "../supabase/functions/_shared/rateLimit.ts";
import {
  parseAdMobSsvUrl,
  verifyAdMobSsvSignature,
} from "../supabase/functions/_shared/admobSsv.ts";
import {
  encryptSecret,
  decryptSecret,
  isEncryptedSecret,
} from "../supabase/functions/_shared/secretCrypto.ts";

const ROOT = process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8");

function bytesToBase64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function p1363ToDer(sig: Uint8Array): Uint8Array {
  const half = sig.length / 2;
  const encodeInt = (part: Uint8Array): number[] => {
    let start = 0;
    while (start < part.length - 1 && part[start] === 0) start++;
    let slice = Array.from(part.slice(start));
    if (slice[0] & 0x80) slice = [0x00, ...slice];
    return [0x02, slice.length, ...slice];
  };
  const r = encodeInt(sig.slice(0, half));
  const s = encodeInt(sig.slice(half));
  const body = [...r, ...s];
  return new Uint8Array([0x30, body.length, ...body]);
}

describe("Security & Reliability Audit Fixes (2026-12-31)", () => {
  describe("Trusted IP extraction & bounded rate limiting", () => {
    it("prefers cf-connecting-ip over spoofed x-forwarded-for", () => {
      const req = new Request("https://example.com", {
        headers: {
          "cf-connecting-ip": "203.0.113.10",
          "x-real-ip": "198.51.100.5",
          "x-forwarded-for": "1.2.3.4, 5.6.7.8",
        },
      });
      expect(getClientIp(req)).toBe("203.0.113.10");
    });

    it("falls back to x-real-ip, then last hop of x-forwarded-for", () => {
      const withReal = new Request("https://example.com", {
        headers: {
          "x-real-ip": "198.51.100.7",
          "x-forwarded-for": "1.2.3.4, 9.9.9.9",
        },
      });
      expect(getClientIp(withReal)).toBe("198.51.100.7");

      const withXffOnly = new Request("https://example.com", {
        headers: { "x-forwarded-for": "spoofed.ip, 198.51.100.99" },
      });
      expect(getClientIp(withXffOnly)).toBe("198.51.100.99");
    });

    it("bounds in-memory map size and sweeps expired entries", () => {
      const map = new Map<string, RateLimitEntry>();
      const t0 = 1_000_000;
      expect(checkInMemoryRateLimit(map, "ip1", 2, 1000, 2, t0)).toBe(true);
      expect(checkInMemoryRateLimit(map, "ip2", 2, 1000, 2, t0)).toBe(true);
      expect(checkInMemoryRateLimit(map, "ip3", 2, 1000, 2, t0 + 1500)).toBe(true);
      expect(map.size).toBe(1);

      const limiter = createIpRateLimiter(60_000, 10);
      const req = new Request("https://example.com", {
        headers: { "cf-connecting-ip": "203.0.113.55" },
      });
      expect(limiter(req, 2)).toBe(false);
      expect(limiter(req, 2)).toBe(false);
      expect(limiter(req, 2)).toBe(true);
    });
  });

  describe("Google AdMob SSV ECDSA-SHA256 verification", () => {
    it("verifies valid DER and rejects tampered SSV callbacks", async () => {
      const subtle = webcrypto.subtle;
      const keyPair = await subtle.generateKey(
        { name: "ECDSA", namedCurve: "P-256" },
        true,
        ["sign", "verify"]
      );
      const spki = new Uint8Array(await subtle.exportKey("spki", keyPair.publicKey));
      const spkiBase64 = Buffer.from(spki).toString("base64");

      const unsignedQuery =
        "ad_network=5450213213286189855&ad_unit=1234567890&custom_data=video_notes_coins&reward_amount=5&reward_item=coins&timestamp=" +
        Date.now() +
        "&transaction_id=tx_abc_123&user_id=0d533b6f-afcb-4dbc-81c7-533956337e04";
      const rawSig = new Uint8Array(
        await subtle.sign(
          { name: "ECDSA", hash: "SHA-256" },
          keyPair.privateKey,
          new TextEncoder().encode(unsignedQuery)
        )
      );
      const derSig = p1363ToDer(rawSig);
      const fullUrl = `https://example.supabase.co/functions/v1/claim-rewarded-ad?${unsignedQuery}&signature=${bytesToBase64Url(derSig)}&key_id=3335741209`;

      const parsed = parseAdMobSsvUrl(fullUrl);
      expect(parsed).not.toBeNull();
      expect(parsed?.signedMessage).toBe(unsignedQuery);

      const ok = await verifyAdMobSsvSignature(parsed!, async (id) =>
        id === "3335741209" ? spkiBase64 : null
      );
      expect(ok.valid).toBe(true);

      const tampered = parseAdMobSsvUrl(fullUrl.replace("reward_amount=5", "reward_amount=500"));
      const bad = await verifyAdMobSsvSignature(tampered!, async (id) =>
        id === "3335741209" ? spkiBase64 : null
      );
      expect(bad.valid).toBe(false);

      // Trailing bytes in DER signature must be rejected
      const derWithTrailing = new Uint8Array([...derSig, 0x00]);
      const trailingUrl = `https://example.supabase.co/functions/v1/claim-rewarded-ad?${unsignedQuery}&signature=${bytesToBase64Url(derWithTrailing)}&key_id=3335741209`;
      const trailingParsed = parseAdMobSsvUrl(trailingUrl);
      const trailingRes = await verifyAdMobSsvSignature(trailingParsed!, async (id) =>
        id === "3335741209" ? spkiBase64 : null
      );
      expect(trailingRes.valid).toBe(false);

      // Raw query with encoded chars & trailing #fragment uses lastIndexOf("&signature=")
      const withFragment = `${fullUrl}#ignored`;
      const fragParsed = parseAdMobSsvUrl(withFragment);
      expect(fragParsed?.signedMessage).toBe(unsignedQuery);
      expect(fragParsed?.keyId).toBe("3335741209");
    });
  });

  describe("AES-256-GCM secret encryption at rest", () => {
    it("round-trips secrets and stays backward compatible with legacy plaintext", async () => {
      const secret = "test-master-key-for-aes-gcm-2026";
      const plain = "AIzaSyExampleKey1234567890";
      const encrypted = await encryptSecret(plain, secret);
      expect(isEncryptedSecret(encrypted)).toBe(true);
      expect(encrypted).not.toContain(plain);

      const decrypted = await decryptSecret(encrypted, secret);
      expect(decrypted).toBe(plain);

      // Legacy plaintext rows read transparently
      expect(await decryptSecret("legacy_plain_key", secret)).toBe("legacy_plain_key");
    });
  });

  describe("Contract invariants for hardened files", () => {
    it("revokes direct client EXECUTE on record_admob_reward_claim, authorizes service_role, and hardens SSV flow", () => {
      const sql = read("supabase/migrations/20261237_rewarded_ads_ssv_and_security_hardening.sql");
      expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.rewarded_ad_ssv_events");
      expect(sql).toContain("request.jwt.claim.role");
      expect(sql).toContain("v_is_service");
      expect(sql).not.toContain("IF auth.uid() IS NULL THEN");
      expect(sql).toContain("REVOKE ALL ON FUNCTION public.record_admob_reward_claim(UUID, TEXT, INTEGER, TEXT, TEXT) FROM PUBLIC, anon, authenticated;");

      const claimFn = read("supabase/functions/claim-rewarded-ad/index.ts");
      expect(claimFn).toContain("cfg.rewardedConfig?.rewards?.ai_doubts?.amount");
      expect(claimFn).toContain("existingEvent?.consumed_at");
      expect(claimFn).toContain("alreadyCreditedViaSsv");
      expect(claimFn).toContain("24 * 60 * 60 * 1000");

      const admob = read("src/utils/admobService.ts");
      expect(admob).not.toContain("supabase.rpc('record_admob_reward_claim'");
      expect(admob).toContain("action: 'log_reward'");
      expect(admob).toContain("ssv:");
    });

    it("moves Gemini API keys out of query strings in aiProviderService.ts", () => {
      const src = read("src/utils/aiProviderService.ts");
      expect(src).not.toContain("?key=${apiKey}");
      expect(src).not.toContain("?key=${cleanKey}");
      expect(src).toContain('"x-goog-api-key": apiKey');
      expect(src).toContain('"x-goog-api-key": cleanKey');
      expect(src).toContain("encodeURIComponent(modelName)");
    });

    it("removes account enumeration in phone-email-login/LoginPage and enforces fail-closed cancel in delete-account", () => {
      const loginFn = read("supabase/functions/phone-email-login/index.ts");
      expect(loginFn).not.toContain('"ACCOUNT_NOT_FOUND"');
      expect(loginFn).not.toContain('"INVALID_PASSWORD"');
      expect(loginFn).toContain("getClientIp(req)");

      const loginPage = read("src/components/LoginPage.tsx");
      expect(loginPage).not.toContain('checkPayload?.code === "ACCOUNT_NOT_FOUND"');

      const delFn = read("supabase/functions/delete-account/index.ts");
      expect(delFn).toContain("AUTOPAY_CANCEL_FAILED");
      expect(delFn).toContain("AUTOPAY_LOOKUP_FAILED");
      expect(delFn).toContain("terminalStatuses");
      expect(delFn).toContain("if (!cfRes.ok)");
    });

    it("checks both bullet and asterisk masks and reports decrypt failures cleanly in ai-gateway", () => {
      const gw = read("supabase/functions/ai-gateway/index.ts");
      expect(gw).toContain("Stored API key could not be decrypted");
      const maskChecks = gw.match(/!body\.apiKey\.includes\("\*\*\*\*"\)/g) || [];
      expect(maskChecks.length).toBeGreaterThanOrEqual(2);
    });

    it("handles Headers instances and Request objects in offlineSupabase.ts", () => {
      const setupSrc = read("tests/setup/offlineSupabase.ts");
      expect(setupSrc).toContain("new Headers(");
      expect(setupSrc).toContain("input instanceof Request ? input.headers");
    });

    it("captures Activity once in DishaPdfPlugin.java and SystemBarsPlugin.java", () => {
      const pdf = read("android/app/src/main/java/com/rajexam/prep/DishaPdfPlugin.java");
      expect(pdf).toContain("final android.app.Activity activity = getActivity();");
      expect(pdf).not.toContain("rawBase64.trim()");
      expect(pdf).not.toContain("getActivity().startActivity");

      const bars = read("android/app/src/main/java/com/rajexam/prep/SystemBarsPlugin.java");
      expect(bars).toContain("final android.app.Activity activity = getActivity();");
      expect(bars).toContain("rawColorHex == null");
    });

    it("ensures Edge Functions no longer read x-forwarded-for before cf-connecting-ip in rate limiters", () => {
      const fns = [
        "create-cashfree-order",
        "verify-cashfree-order",
        "cashfree-activate-premium",
        "cashfree-subscription",
        "delete-account",
        "send-fcm-push",
        "admin-manage-orders",
        "entitlement-guard",
        "admob-reporting-sync",
        "smart-notification-dispatcher",
        "phone-email-login",
      ];
      for (const fn of fns) {
        const src = read(`supabase/functions/${fn}/index.ts`);
        expect(src, `${fn} should not check x-forwarded-for`).not.toContain('get("x-forwarded-for")');
      }
    });
  });
});
