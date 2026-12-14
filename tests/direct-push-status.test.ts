// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { pushStatusMeta } from "../src/components/admin/DirectPushStatusChip";

const ROOT = path.resolve(import.meta.dirname, "..");
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

describe("Direct push delivery status chip", () => {
  it("maps every push_status to its admin label", () => {
    expect(pushStatusMeta("sent").label).toContain("✓");
    expect(pushStatusMeta("failed").label).toContain("✗");
    expect(pushStatusMeta("not_configured").label).toContain("configured नहीं");
    expect(pushStatusMeta("no_token").label).toContain("token नहीं");
    expect(pushStatusMeta("not_attempted").label).toBe("Push —");
    expect(pushStatusMeta(null).label).toBe("Push —");
    expect(pushStatusMeta(undefined).label).toBe("Push —");
    expect(pushStatusMeta("bogus").label).toBe("Push —");
  });

  it("native app creates the disha_default_channel with private lockscreen visibility", () => {
    const src = read("src/utils/nativePushService.ts");
    expect(src).toContain("createChannel");
    expect(src).toContain('"disha_default_channel"');
    expect(src).toContain("importance: 4");
    expect(src).toContain("visibility: 0");
  });

  it("send-fcm-push posts to the channel and records push_status on the direct row", () => {
    const src = read("supabase/functions/send-fcm-push/index.ts");
    expect(src).toContain('channel_id: "disha_default_channel"');
    expect(src).toContain('recordPushStatus("not_configured")');
    expect(src).toContain("push_status: status");
    expect(src).toContain('"no_token"');
    expect(src).toContain('"failed"');
  });

  it("both admin surfaces fetch push_status and render the chip", () => {
    const drawer = read("src/components/admin/AdminUserDetailDrawer.tsx");
    expect(drawer).toContain("push_status, push_attempted_at");
    expect(drawer).toContain("DirectPushStatusChip");

    const crm360 = read("src/components/admin/crm/StudentProfile360View.tsx");
    expect(crm360).toContain("DirectPushStatusChip");

    const service = read("src/services/admin/studentCrmService.ts");
    expect(service).toContain("push_status,push_attempted_at");
  });

  it("migrations add push columns and expose them via the CRM 360 RPC", () => {
    const cols = read("supabase/migrations/20261214_direct_push_delivery_status.sql");
    expect(cols).toContain("push_status");
    expect(cols).toContain("push_attempted_at");

    const rpc = read("supabase/migrations/20261214_direct_push_status_crm360_rpc.sql");
    expect(rpc).toContain("push_status, push_attempted_at");
    expect(rpc).toContain("crm_get_student_360");
  });
});
