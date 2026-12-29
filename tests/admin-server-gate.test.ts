// Regression (E2E audit P1-5): the Admin panel previously opened purely
// from the locally-stored profile (forgeable localStorage). It must now
// require a server-verified staff session: live Supabase user matching the
// profile id AND a server profile/metadata staff role.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const src = [
  readFileSync(join(process.cwd(), "src/hooks/app/useAuthAndRoleSync.ts"), "utf8"),
  readFileSync(join(process.cwd(), "src/components/app/AppTabContent.tsx"), "utf8"),
].join("\n");

describe("admin server-verification gate (P1-5 regression)", () => {
  it("tracks serverVerifiedAdmin state derived from a live session check", () => {
    expect(src).toContain("const [serverVerifiedAdmin, setServerVerifiedAdmin]");
    expect(src).toContain("supabase.auth.getUser()");
    expect(src).toContain("fetchUserProfileFromSupabase(user.id)");
    expect(src).toContain("user.id !== userProfile.id");
  });

  it("renders AdminTab only when server-verified (old bare local-only gate gone)", () => {
    expect(src).toContain("activeTab === 'admin' && isAdmin && serverVerifiedAdmin");
    expect(src).not.toContain("activeTab === 'admin' && isAdmin && (");
    // While verification is pending/false, an admin-claiming profile sees
    // the verifying placeholder instead of the panel.
    expect(src).toContain("activeTab === 'admin' && isAdmin && !serverVerifiedAdmin");
    expect(src).toContain("Verifying staff access");
  });
});
