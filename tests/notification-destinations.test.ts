// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import {
  ALL_NOTIFICATION_DESTINATION_KEYS,
  NOTIFICATION_DEEP_LINK_REGEX,
  NOTIFICATION_DESTINATIONS,
  buildNotificationDeepLink,
  getActionDataForTarget,
  getNotificationDestination,
  isValidNotificationModalTarget,
  notificationDestinationToWebPath,
  parseNotificationDeepLink,
  resolveNotificationActionKey,
} from "../src/utils/notificationDestinations";
import { KNOWN_TABS, resolvePathToNavigationState } from "../src/utils/routeNavigation";

describe("Notification Destinations Registry", () => {
  it("covers all 29 student-facing app pages and modal overlays with valid deep-link keys", () => {
    expect(ALL_NOTIFICATION_DESTINATION_KEYS.length).toBe(29);
    for (const key of ALL_NOTIFICATION_DESTINATION_KEYS) {
      const link = buildNotificationDeepLink(key);
      expect(link).toBe(`disha://tab/${key}`);
      expect(NOTIFICATION_DEEP_LINK_REGEX.test(link!)).toBe(true);
    }
  });

  it("ensures every tab destination exists in KNOWN_TABS and round-trips through routeNavigation", () => {
    for (const key of ALL_NOTIFICATION_DESTINATION_KEYS) {
      const spec = NOTIFICATION_DESTINATIONS[key];
      if (spec.kind === "tab") {
        expect(spec.tab).toBeTruthy();
        expect(KNOWN_TABS).toContain(spec.tab);
        const parsed = resolvePathToNavigationState(spec.webPath);
        expect(parsed.tab).toBe(spec.tab);
        expect(parsed.isNotFound).toBeFalsy();
      } else {
        expect(spec.modal).toBeTruthy();
        expect(isValidNotificationModalTarget(spec.key)).toBe(true);
        expect(spec.webPath.startsWith("/?open=")).toBe(true);
      }
    }
  });

  it("resolves legacy aliases for backwards compatibility", () => {
    expect(getNotificationDestination("revision")?.key).toBe("wrong");
    expect(getNotificationDestination("merit_rank")?.key).toBe("analytics");
    expect(getNotificationDestination("membership")?.key).toBe("pricing");
    expect(notificationDestinationToWebPath("revision")).toBe("/wrong");
    expect(notificationDestinationToWebPath("current_affairs")).toBe("/current-affairs");
  });

  it("parses hyphenated, modal, external, and invalid/XSS deep links safely", () => {
    const privacy = parseNotificationDeepLink("disha://tab/privacy-policy");
    expect(privacy.kind).toBe("destination");
    if (privacy.kind === "destination") {
      expect(privacy.key).toBe("privacy-policy");
      expect(privacy.spec.tab).toBe("privacy-policy");
    }

    const battle = parseNotificationDeepLink("disha://tab/live_battle");
    expect(battle.kind).toBe("destination");
    if (battle.kind === "destination") {
      expect(battle.key).toBe("live_battle");
      expect(battle.spec.kind).toBe("modal");
    }

    const external = parseNotificationDeepLink("https://rpsc.rajasthan.gov.in/news");
    expect(external).toEqual({
      kind: "external",
      url: "https://rpsc.rajasthan.gov.in/news",
    });

    expect(parseNotificationDeepLink("javascript:alert(1)")).toEqual({ kind: "none" });
    expect(parseNotificationDeepLink("data:text/html,<script>1</script>")).toEqual({ kind: "none" });
    expect(parseNotificationDeepLink("disha://tab/unknown_page")).toEqual({ kind: "none" });
    expect(parseNotificationDeepLink("")).toEqual({ kind: "none" });
  });

  it("builds compatible actionData and resolves both tab and modal targets", () => {
    expect(getActionDataForTarget("test_series")).toEqual({
      target: "test_series",
      tab: "test_series",
    });
    expect(getActionDataForTarget("live_battle")).toEqual({
      target: "live_battle",
      modal: "live_battle",
    });
    expect(resolveNotificationActionKey("open_tab", { modal: "full_exam" })).toBe("full_exam");
    expect(resolveNotificationActionKey("open_practice", undefined)).toBe("topics");
    expect(resolveNotificationActionKey("start_test", undefined)).toBe("live_tests");
  });

  it("normalizes bare Telegram domains and safe custom schemes in notification links", () => {
    expect(buildNotificationDeepLink("custom_url", "t.me/dishapyq20")).toBe(
      "https://t.me/dishapyq20"
    );
    expect(buildNotificationDeepLink("custom_url", "tg://resolve?domain=dishapyq20")).toBe(
      "tg://resolve?domain=dishapyq20"
    );
    expect(parseNotificationDeepLink("t.me/dishapyq20")).toEqual({
      kind: "external",
      url: "https://t.me/dishapyq20",
    });
    expect(parseNotificationDeepLink("tg://resolve?domain=dishapyq20")).toEqual({
      kind: "external",
      url: "tg://resolve?domain=dishapyq20",
    });
    expect(parseNotificationDeepLink("whatsapp://send?phone=919999999999")).toEqual({
      kind: "external",
      url: "whatsapp://send?phone=919999999999",
    });
  });
});
