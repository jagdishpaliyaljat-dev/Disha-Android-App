import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import type { UserProfile } from "../src/types";
import {
  getSupabaseSessionIssuedAtMs,
  isAccountCurrentlyRestricted,
  isSessionRevoked,
  mergeRemoteEnforcementIntoProfile,
} from "../src/utils/accountEnforcement";

const baseStudent: UserProfile = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Test Student",
  displayName: "Test Student",
  email: "student@example.com",
  role: "student",
  status: "active",
  blocked: false,
  createdAt: "2026-12-01T00:00:00.000Z",
};

describe("Admin Panel User Action Enforcement E2E", () => {
  it("merges admin block/deactivate even when role and name are unchanged", () => {
    const remote: Partial<UserProfile> = {
      name: "Test Student",
      displayName: "Test Student",
      status: "blocked",
      blocked: true,
      restrictionReason: "Suspicious activity detected",
    };

    const { changed, next } = mergeRemoteEnforcementIntoProfile(baseStudent, remote, "student");
    expect(changed).toBe(true);
    expect(next.blocked).toBe(true);
    expect(next.status).toBe("blocked");
    expect(next.restrictionReason).toBe("Suspicious activity detected");
    expect(isAccountCurrentlyRestricted(next)).toBe(true);
  });

  it("reactivates a previously blocked or restricted user", () => {
    const blockedUser: UserProfile = {
      ...baseStudent,
      status: "blocked",
      blocked: true,
      accountRestrictedUntil: new Date(Date.now() + 3600_000).toISOString(),
      restrictionReason: "Manual review",
    };

    const { changed, next } = mergeRemoteEnforcementIntoProfile(
      blockedUser,
      {
        status: "active",
        blocked: false,
        accountRestrictedUntil: null,
        restrictionReason: null,
      },
      "student"
    );

    expect(changed).toBe(true);
    expect(next.blocked).toBe(false);
    expect(next.status).toBe("active");
    expect(next.accountRestrictedUntil).toBeNull();
    expect(isAccountCurrentlyRestricted(next)).toBe(false);
  });

  it("enforces temporary restriction until expiry and auto-lifts afterward", () => {
    const now = Date.now();
    const futureUntil = new Date(now + 60 * 60_000).toISOString();
    const pastUntil = new Date(now - 60 * 1000).toISOString();

    const { next: restricted } = mergeRemoteEnforcementIntoProfile(
      baseStudent,
      {
        status: "active",
        blocked: false,
        accountRestrictedUntil: futureUntil,
        restrictionReason: "24h cooldown",
      },
      "student"
    );
    expect(isAccountCurrentlyRestricted(restricted, now)).toBe(true);

    const expired: UserProfile = { ...restricted, accountRestrictedUntil: pastUntil };
    expect(isAccountCurrentlyRestricted(expired, now)).toBe(false);
  });

  it("enforces suspended status, staff suspension, and completed deletion", () => {
    expect(isAccountCurrentlyRestricted({ ...baseStudent, status: "suspended" })).toBe(true);
    expect(isAccountCurrentlyRestricted({ ...baseStudent, staffStatus: "suspended" })).toBe(true);
    expect(isAccountCurrentlyRestricted({ ...baseStudent, deletionStatus: "completed" })).toBe(true);
  });

  it("detects admin force-logout (session_revoked_at) against JWT iat and clears after fresh login", () => {
    const oldIatSec = Math.floor((Date.now() - 10 * 60_000) / 1000);
    const makeFakeJwt = (iatSec: number) => {
      const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
      const payload = Buffer.from(JSON.stringify({ sub: baseStudent.id, iat: iatSec })).toString("base64url");
      return `${header}.${payload}.sig`;
    };

    const oldSession = { access_token: makeFakeJwt(oldIatSec) };
    const oldIssuedMs = getSupabaseSessionIssuedAtMs(oldSession);
    expect(oldIssuedMs).toBe(oldIatSec * 1000);

    const revokedAt = new Date(oldIatSec * 1000 + 60_000).toISOString();
    expect(isSessionRevoked(revokedAt, oldIssuedMs)).toBe(true);

    const freshIatSec = Math.floor((Date.now() + 120_000) / 1000);
    const freshSession = { access_token: makeFakeJwt(freshIatSec) };
    const freshIssuedMs = getSupabaseSessionIssuedAtMs(freshSession);
    expect(isSessionRevoked(revokedAt, freshIssuedMs)).toBe(false);
  });

  it("verifies Supabase sync & App.tsx wiring for enforcement fields and modal closure", () => {
    const syncSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/utils/supabaseSync/studentSync.ts"),
      "utf8"
    );
    expect(syncSrc).toContain("account_restricted_until");
    expect(syncSrc).toContain("restriction_reason");
    expect(syncSrc).toContain("session_revoked_at");
    expect(syncSrc).toContain("recordUserLastActive");
    expect(syncSrc).not.toContain('status: profile.status || "active"');

    const appSrc = fs.readFileSync(path.resolve(process.cwd(), "src/hooks/app/useAuthAndRoleSync.ts"), "utf8");
    expect(appSrc).toContain("isAccountCurrentlyRestricted(userProfile)");
    expect(appSrc).toContain("isSessionRevoked(remote.sessionRevokedAt");
    expect(appSrc).toContain("mergeRemoteEnforcementIntoProfile");
    expect(appSrc).toContain("if (!isUserBlocked) return;");
  });
});
