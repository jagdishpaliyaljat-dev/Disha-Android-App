import { describe, it, expect, afterEach } from "vitest";
import { getPublicShareOrigin, sanitizePublicShareUrl, SITE_CONFIG } from "../src/config/siteConfig";

const originalWindow = globalThis.window;

function mockLocation(url: string) {
  const parsed = new URL(url);
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      location: {
        origin: parsed.origin,
        hostname: parsed.hostname,
        protocol: parsed.protocol,
        href: parsed.href,
      },
    },
  });
}

afterEach(() => {
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: originalWindow,
  });
});

describe("public share & invite URL resolution", () => {
  it("never returns https://localhost from Android Capacitor WebView", () => {
    mockLocation("https://localhost/profile");
    expect(getPublicShareOrigin()).toBe(SITE_CONFIG.domain);
    expect(sanitizePublicShareUrl("https://localhost")).toBe("https://dishapyq.online");
    expect(sanitizePublicShareUrl("https://localhost/?battle=849201")).toBe("https://dishapyq.online/?battle=849201");
    expect(sanitizePublicShareUrl("https://localhost/news/ras-2026#top")).toBe("https://dishapyq.online/news/ras-2026#top");
  });

  it("never returns 127.0.0.1 or capacitor:// origins", () => {
    mockLocation("http://127.0.0.1:5173/");
    expect(getPublicShareOrigin()).toBe("https://dishapyq.online");
    expect(sanitizePublicShareUrl("capacitor://localhost/share/pyq/abc")).toBe("https://dishapyq.online/share/pyq/abc");
  });

  it("preserves valid public production origins", () => {
    mockLocation("https://dishapyq.online/profile");
    expect(getPublicShareOrigin()).toBe("https://dishapyq.online");
    expect(sanitizePublicShareUrl("https://dishapyq.online/share/topic/123")).toBe("https://dishapyq.online/share/topic/123");
  });
});
