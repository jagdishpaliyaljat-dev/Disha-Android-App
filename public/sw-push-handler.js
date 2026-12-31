const DISHA_DEEP_LINK_ROUTES = {
  home: "/",
  topics: "/topics",
  practice: "/topics",
  pyq_vault: "/pyq-vault",
  "pyq-vault": "/pyq-vault",
  wrong: "/wrong",
  revision: "/wrong",
  bookmarks: "/wrong",
  ai_notes: "/ai-notes",
  "ai-notes": "/ai-notes",
  "video-notes": "/ai-notes",
  live_tests: "/live-tests",
  "live-tests": "/live-tests",
  test_series: "/test-series",
  "test-series": "/test-series",
  full_exam: "/?open=full_exam",
  "full-exam": "/?open=full_exam",
  custom_test: "/?open=custom_test",
  "custom-test": "/?open=custom_test",
  live_battle: "/?open=live_battle",
  "live-battle": "/?open=live_battle",
  leaderboard: "/?open=leaderboard",
  news: "/news",
  current_affairs: "/current-affairs",
  "current-affairs": "/current-affairs",
  analyzer: "/analyzer",
  scan: "/analyzer",
  "paper-scan": "/analyzer",
  ai_tutor: "/?open=ai_tutor",
  "ai-tutor": "/?open=ai_tutor",
  search: "/?open=search",
  pdf_export: "/?open=pdf_export",
  "pdf-export": "/?open=pdf_export",
  analytics: "/analytics",
  merit_rank: "/analytics",
  stats: "/analytics",
  performance: "/analytics",
  notifications: "/notifications",
  alerts: "/notifications",
  profile: "/profile",
  account: "/profile",
  settings: "/?open=settings",
  pricing: "/pricing",
  membership: "/pricing",
  checkout: "/checkout",
  premium_modal: "/?open=premium_modal",
  "premium-modal": "/?open=premium_modal",
  about: "/about",
  "about-us": "/about",
  contact: "/contact",
  "contact-us": "/contact",
  "privacy-policy": "/privacy-policy",
  privacy: "/privacy-policy",
  "terms-of-service": "/terms-of-service",
  terms: "/terms-of-service",
  disclaimer: "/disclaimer",
};

function resolveSwNotificationTarget(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return { external: false, url: "/" };
  const trimmed = rawUrl.trim();
  const deepLinkMatch = trimmed.match(/^disha:\/\/tab\/([a-z0-9_-]+)$/i);
  if (deepLinkMatch) {
    const key = deepLinkMatch[1].toLowerCase();
    return { external: false, url: DISHA_DEEP_LINK_ROUTES[key] || "/" };
  }
  try {
    const parsed = new URL(trimmed, self.location.origin);
    if (parsed.origin === self.location.origin) {
      return { external: false, url: parsed.pathname + parsed.search + parsed.hash };
    }
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return { external: true, url: parsed.href };
    }
  } catch {
    // Ignore malformed URLs and fall back to root
  }
  return { external: false, url: "/" };
}

self.addEventListener("push", function (event) {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload = {
        title: "DishaPYQ — अभ्यास अलर्ट",
        body: event.data.text() || "नया अध्ययन अपडेट उपलब्ध है।",
      };
    }
  } else {
    payload = {
      title: "DishaPYQ",
      body: "आज का दैनिक अभ्यास और आरपीएससी मॉक टेस्ट उपलब्ध है।",
    };
  }

  const title = payload.title || "DishaPYQ";
  const options = {
    body: payload.body || "नया परीक्षा अपडेट या अध्ययन सामग्री तैयार है।",
    icon: payload.icon || "/pwa-192x192.png",
    badge: payload.badge || "/pwa-192x192.png",
    vibrate: [100, 50, 150],
    tag: payload.tag || "disha-broadcast",
    renotify: payload.renotify === true,
    data: {
      url: payload.url || "/",
      timestamp: Date.now(),
      category: payload.category || "exam",
    },
    actions: payload.actions || [
      { action: "open_app", title: "🚀 अभ्यास शुरू करें" },
      { action: "dismiss", title: "बाद में" },
    ],
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  if (event.action === "dismiss") return;

  const rawUrl = (event.notification.data && event.notification.data.url) || "/";
  const target = resolveSwNotificationTarget(rawUrl);

  if (target.external) {
    event.waitUntil(
      self.clients.openWindow ? self.clients.openWindow(target.url) : Promise.resolve(undefined)
    );
    return;
  }

  const targetPath = target.url;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (clientList) {
      for (let i = 0; i < clientList.length; i++) {
        const client = clientList[i];
        if (client.url && "focus" in client) {
          if ("navigate" in client && targetPath !== "/") {
            return client
              .navigate(targetPath)
              .then(function () {
                return client.focus();
              })
              .catch(function () {
                return client.focus();
              });
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetPath);
      }
      return undefined;
    })
  );
});
