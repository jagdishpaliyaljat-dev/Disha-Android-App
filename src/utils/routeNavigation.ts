import { ActiveTab } from "../types";

export interface ParsedNavState {
  tab: ActiveTab;
  articleSlug: string | null;
  subjectId: string | null;
  chapterId: string | null;
  topicId: string | null;
  coachingId: string | null;
  examId: string | null;
  seriesId: string | null;
  searchQuery?: string | null;
  isNotFound?: boolean;
}

export const KNOWN_TABS: readonly ActiveTab[] = [
  "home",
  "topics",
  "pyq_vault",
  "live_tests",
  "test_series",
  "current_affairs",
  "wrong",
  "profile",
  "admin",
  "notifications",
  "analytics",
  "news",
  "admin_news",
  "analyzer",
  "pricing",
  "about",
  "privacy-policy",
  "terms-of-service",
  "contact",
  "disclaimer",
  "checkout",
  "payment_return",
  "ai_notes",
  "not_found",
] as const;

export function isKnownTab(tab: string): tab is ActiveTab {
  return (KNOWN_TABS as readonly string[]).includes(tab);
}

/**
 * Resolves any browser pathname and query parameters into a structured, validated navigation state.
 * Handles kebab-case URLs, aliases, nested parameters, and gracefully catches invalid paths (404).
 */
export function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function resolvePathToNavigationState(
  pathname: string = "/",
  searchParams?: URLSearchParams
): ParsedNavState {
  const cleanPath = pathname.trim().replace(/\/+$/, "") || "/";
  const params = searchParams || new URLSearchParams(typeof window !== "undefined" ? window.location.search : "");

  let tab: ActiveTab = "home";
  let articleSlug: string | null = null;
  let coachingId: string | null = null;
  let examId: string | null = null;
  let seriesId: string | null = null;
  let isNotFound = false;

  // Segment-boundary prefix match (audit P2): "/pyqXYZ" or "/live-testing"
  // must 404, not silently resolve to a tab the way bare startsWith did.
  const isSubPathOf = (prefix: string) => cleanPath === prefix || cleanPath.startsWith(prefix + "/");

  // 1. Root & Home
  if (cleanPath === "/" || cleanPath === "/home") {
    tab = "home";
  }
  // 2. News & Article detail
  else if (cleanPath === "/news" || cleanPath.startsWith("/news/")) {
    tab = "news";
    const subParts = cleanPath.slice("/news".length).split("/").filter(Boolean);
    articleSlug = subParts[0] ? safeDecodeURIComponent(subParts[0]) : null;
  }
  // 3. Test Series (supports /test-series, /test_series, /series)
  //    Canonical: /test-series/exam/:l1/series/:l2/group/:l3
  //    Legacy:    /test-series/coaching/:l1/exam/:l2/series/:l3
  else if (
    isSubPathOf("/test-series") ||
    isSubPathOf("/test_series") ||
    isSubPathOf("/series")
  ) {
    tab = "test_series";
    const parts = cleanPath.split("/").filter(Boolean);
    const coachingIdx = parts.indexOf("coaching");
    if (coachingIdx !== -1) {
      // Legacy hierarchy URL format
      if (parts[coachingIdx + 1]) {
        coachingId = safeDecodeURIComponent(parts[coachingIdx + 1]);
      }
      const examIdx = parts.indexOf("exam");
      if (examIdx !== -1 && parts[examIdx + 1]) {
        examId = safeDecodeURIComponent(parts[examIdx + 1]);
      }
      const seriesIdx = parts.indexOf("series");
      if (seriesIdx !== -1 && parts[seriesIdx + 1] && seriesIdx !== 0) {
        seriesId = safeDecodeURIComponent(parts[seriesIdx + 1]);
      }
    } else {
      // New Premium Test Series URL format:
      // exam -> L1 (coachingId), series -> L2 (examId), group -> L3 (seriesId)
      const examIdx = parts.indexOf("exam");
      if (examIdx !== -1 && parts[examIdx + 1]) {
        coachingId = safeDecodeURIComponent(parts[examIdx + 1]);
      }
      const seriesIdx = parts.indexOf("series");
      if (seriesIdx !== -1 && parts[seriesIdx + 1] && seriesIdx !== 0) {
        examId = safeDecodeURIComponent(parts[seriesIdx + 1]);
      }
      const groupIdx = parts.indexOf("group");
      if (groupIdx !== -1 && parts[groupIdx + 1]) {
        seriesId = safeDecodeURIComponent(parts[groupIdx + 1]);
      }
    }
  }
  // 4. Topics / Curriculum / Subjects
  else if (
    cleanPath === "/topics" ||
    cleanPath === "/practice" ||
    cleanPath === "/question" ||
    cleanPath === "/subjects" ||
    cleanPath === "/chapters" ||
    cleanPath === "/study" ||
    cleanPath === "/curriculum" ||
    cleanPath.startsWith("/topics/")
  ) {
    tab = "topics";
  }
  // 5. PYQ Vault
  else if (
    cleanPath === "/pyq-vault" ||
    cleanPath === "/pyq_vault" ||
    cleanPath === "/exam" ||
    cleanPath === "/pyq" ||
    cleanPath === "/pyqs" ||
    isSubPathOf("/pyq-vault") ||
    isSubPathOf("/pyq_vault") ||
    isSubPathOf("/pyq")
  ) {
    tab = "pyq_vault";
  }
  // 5b. Exam Landing Pages (/exam/:examSlug)
  else if (cleanPath.startsWith("/exam/")) {
    tab = "pyq_vault";
    const subParts = cleanPath.slice("/exam".length).split("/").filter(Boolean);
    examId = subParts[0] ? safeDecodeURIComponent(subParts[0]) : null;
  }
  // 6. Live Tests & Mock Tests
  else if (
    cleanPath === "/live-tests" ||
    cleanPath === "/live_tests" ||
    cleanPath === "/tests" ||
    cleanPath === "/live" ||
    cleanPath === "/mock-tests" ||
    isSubPathOf("/live-tests") ||
    isSubPathOf("/live_tests") ||
    isSubPathOf("/live-test") ||
    isSubPathOf("/mock-tests")
  ) {
    tab = "live_tests";
  }
  // 6b. Current Affairs
  else if (
    isSubPathOf("/current-affairs") ||
    isSubPathOf("/current_affairs")
  ) {
    tab = "current_affairs";
  }
  // 7. Wrong Questions & Revision
  else if (
    cleanPath === "/wrong" ||
    cleanPath === "/revision" ||
    cleanPath === "/wrong-questions" ||
    cleanPath === "/wrong_questions" ||
    cleanPath === "/bookmarks"
  ) {
    tab = "wrong";
  }
  // 8. Profile & Account
  else if (cleanPath === "/profile" || cleanPath === "/account" || cleanPath === "/me") {
    tab = "profile";
  }
  // 9. Admin Panel & Sub-routes
  else if (cleanPath === "/admin" || cleanPath.startsWith("/admin/")) {
    tab = "admin";
  }
  // 10. Notifications
  else if (cleanPath === "/notifications" || cleanPath === "/alerts") {
    tab = "notifications";
  }
  // 11. Analytics & Performance
  else if (cleanPath === "/analytics" || cleanPath === "/performance" || cleanPath === "/stats") {
    tab = "analytics";
  }
  // 12. Exam Paper Analyzer
  else if (cleanPath === "/analyzer" || cleanPath === "/paper-scan" || cleanPath === "/scan") {
    tab = "analyzer";
  }
  // 13. Static / Information Pages
  else if (cleanPath === "/pricing") {
    tab = "pricing";
  } else if (cleanPath === "/about" || cleanPath === "/about-us") {
    tab = "about";
  } else if (cleanPath === "/privacy-policy" || cleanPath === "/privacy") {
    tab = "privacy-policy";
  } else if (cleanPath === "/terms-of-service" || cleanPath === "/terms") {
    tab = "terms-of-service";
  } else if (cleanPath === "/contact" || cleanPath === "/contact-us") {
    tab = "contact";
  } else if (cleanPath === "/disclaimer") {
    tab = "disclaimer";
  }
  // 13b. Individual Question SEO Deep-Link (/question/:id)
  else if (cleanPath.startsWith("/question/")) {
    tab = "topics";
  }
  // 14. Checkout & Payment return
  else if (cleanPath === "/checkout" || cleanPath === "/checkout.html") {
    tab = "checkout";
  } else if (
    cleanPath === "/payment-return" ||
    cleanPath === "/payment-return.html" ||
    cleanPath === "/payment-callback"
  ) {
    tab = "payment_return";
  }
  // 13c. AI Video Notes (private tool; YouTube link -> notes/MCQ/PDF)
  else if (
    cleanPath === "/ai-notes" ||
    cleanPath === "/ai_notes" ||
    cleanPath === "/video-notes" ||
    isSubPathOf("/ai-notes") ||
    isSubPathOf("/ai_notes") ||
    isSubPathOf("/video-notes")
  ) {
    tab = "ai_notes";
  }
  // 14. Unknown Path -> 404
  else {
    tab = "not_found";
    isNotFound = true;
  }

  return {
    tab,
    articleSlug,
    subjectId: params.get("subject") || null,
    chapterId: params.get("chapter") || null,
    topicId: params.get("topic") || null,
    coachingId,
    examId,
    seriesId,
    searchQuery: params.get("q") || params.get("search") || null,
    isNotFound,
  };
}

/**
 * Builds the canonical, SEO-friendly browser URL for the given navigation state.
 * Preserves Admin subpaths/queries and produces clean kebab-case URLs.
 */
export function buildCanonicalPath(
  tab: ActiveTab,
  slug: string | null,
  subjectId: string | null,
  chapterId: string | null,
  topicId: string | null,
  coachingId: string | null,
  examId: string | null,
  seriesId: string | null,
  hasSession: boolean
): string {
  // 1. Home
  if (tab === "home") return "/";

  // 2. 404
  if (tab === "not_found") {
    return typeof window !== "undefined" ? window.location.pathname : "/404";
  }

  // 3. Admin subpaths and queries preservation
  if (tab === "admin") {
    if (typeof window !== "undefined" && window.location.pathname.startsWith("/admin")) {
      return window.location.pathname + window.location.search;
    }
    return "/admin";
  }

  // 4. News with optional article slug
  if (tab === "news") {
    return slug ? `/news/${encodeURIComponent(slug)}` : "/news";
  }

  // 5. Premium Test Series nested hierarchy
  if (tab === "test_series") {
    let pathStr = "/test-series";
    if (coachingId) {
      pathStr += `/exam/${encodeURIComponent(coachingId)}`;
      if (examId) {
        pathStr += `/series/${encodeURIComponent(examId)}`;
        if (seriesId) {
          pathStr += `/group/${encodeURIComponent(seriesId)}`;
        }
      }
    }
    if (hasSession) {
      pathStr += "?session=1";
    }
    return pathStr;
  }

  // 6. Topics with query parameters
  if (tab === "topics") {
    const params = new URLSearchParams();
    if (subjectId) params.set("subject", subjectId);
    if (chapterId) params.set("chapter", chapterId);
    if (topicId) params.set("topic", topicId);
    if (hasSession) params.set("session", "1");
    const qs = params.toString();
    return `/${tab}${qs ? `?${qs}` : ""}`;
  }

  // 7. Other standard tabs (convert underscore to clean kebab-case for canonical URLs)
  if (tab === "pyq_vault" && examId && typeof window !== "undefined" && window.location.pathname.startsWith("/exam/")) {
    // Preserve level subpaths (/exam/reet/level-1, /exam/cet/graduate, ...)
    // when the current URL already targets this exam, instead of
    // rewriting the canonical URL back to the parent exam page.
    const pathExamSlug = window.location.pathname.split("/")[2];
    if (pathExamSlug === examId) return window.location.pathname;
    return `/exam/${encodeURIComponent(examId)}`;
  }
  const TAB_TO_CLEAN_SLUG: Partial<Record<ActiveTab, string>> = {
    pyq_vault: "pyq-vault",
    live_tests: "live-tests",
    test_series: "test-series",
    current_affairs: "current-affairs",
    payment_return: "payment-return",
    admin_news: "admin/news",
    ai_notes: "ai-notes",
  };
  const canonicalName = TAB_TO_CLEAN_SLUG[tab] || tab;
  const params = new URLSearchParams();
  if (tab === "wrong" && chapterId) {
    params.set("chapter", chapterId);
  }
  if (hasSession) {
    params.set("session", "1");
  }
  const qs = params.toString();
  return `/${canonicalName}${qs ? `?${qs}` : ""}`;
}

/**
 * Intercepts internal <a href="/..."> clicks for instant SPA navigation via popstate
 * while keeping real href attributes intact for Googlebot and keyboard/new-tab users.
 */
export function navigateInApp(
  path: string,
  event?: { preventDefault?: () => void; metaKey?: boolean; ctrlKey?: boolean; shiftKey?: boolean; altKey?: boolean }
): boolean {
  if (
    event &&
    (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
  ) {
    return false;
  }
  event?.preventDefault?.();
  if (typeof window === "undefined") return false;
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  if (window.location.pathname + window.location.search !== cleanPath) {
    window.history.pushState({}, "", cleanPath);
  }
  window.dispatchEvent(new PopStateEvent("popstate"));
  if (typeof window.scrollTo === "function") {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  return true;
}
