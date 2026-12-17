import * as React from "react";
import { Capacitor } from "@capacitor/core";
import { ChevronRight, X, ArrowRight } from "lucide-react";
import { getExamLandingMeta, getTopicLandingMeta, SeoLandingMeta } from "../../utils/routeSeoConfig";
import { navigateInApp, safeDecodeURIComponent } from "../../utils/routeNavigation";

interface LandingInfo {
  slug: string;
  meta: SeoLandingMeta;
}

function resolveLandingFromUrl(): LandingInfo | null {
  if (typeof window === "undefined") return null;
  const cleanPath = window.location.pathname.replace(/\/+$/, "");
  const examMatch = cleanPath.match(/^\/exam\/(.+)$/i);
  if (examMatch) {
    const slug = safeDecodeURIComponent(examMatch[1]);
    const meta = getExamLandingMeta(slug);
    return meta ? { slug, meta } : null;
  }
  const topicMatch = cleanPath.match(/^\/topics\/([^/]+)$/i);
  if (topicMatch) {
    const slug = safeDecodeURIComponent(topicMatch[1]);
    const meta = getTopicLandingMeta(slug);
    return meta ? { slug, meta } : null;
  }
  return null;
}

/**
 * Web-only intro strip for SEO landing routes (/exam/:slug, /topics/:slug).
 * Renders nothing on native, on plain tab routes, or after the user dismisses
 * it this session. Copy comes from routeSeoConfig so it matches the <head>
 * title/meta and BreadcrumbList schema for the same URL.
 */
export const SeoLandingStrip: React.FC<{ className?: string }> = ({ className = "" }) => {
  const [dismissed, setDismissed] = React.useState(false);
  const landing = React.useMemo(resolveLandingFromUrl, []);

  if (dismissed || !landing || Capacitor.isNativePlatform()) return null;

  const { meta } = landing;
  const isExam = typeof window !== "undefined" && window.location.pathname.replace(/\/+$/, "").startsWith("/exam/");

  return (
    <section
      aria-label={meta.heading}
      className={`relative bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 shadow-xs px-4 py-4 sm:px-5 sm:py-4.5 space-y-2.5 select-text ${className}`}
    >
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss introduction"
        className="absolute top-1.5 right-1.5 w-11 h-11 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-ink-700 active:scale-95 transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
      >
        <X size={16} />
      </button>

      <div className="relative space-y-2 pr-10">
        <nav aria-label="Breadcrumb" className="flex items-center flex-wrap gap-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
          <a
            href="/"
            onClick={(e) => navigateInApp("/", e)}
            className="hover:text-disha-purple dark:hover:text-disha-purple-light transition-ui"
          >
            Home
          </a>
          <ChevronRight size={13} className="shrink-0" aria-hidden="true" />
          <a
            href={meta.parentHref}
            onClick={(e) => navigateInApp(meta.parentHref, e)}
            className="hover:text-disha-purple dark:hover:text-disha-purple-light transition-ui"
          >
            {meta.parentLabel}
          </a>
          <ChevronRight size={13} className="shrink-0" aria-hidden="true" />
          <span aria-current="page" className="text-disha-purple dark:text-disha-purple-light truncate max-w-[45vw]">
            {isExam ? meta.heading.replace(/ PYQ Papers & Mock Tests$/, "") : meta.heading.replace(/ PYQs & MCQs Practice$/, "")}
          </span>
        </nav>

        <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-50 leading-snug">
          {meta.heading}
        </h2>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {meta.description}
        </p>

        <div className="pt-1">
          <a
            href={meta.ctaHref}
            onClick={(e) => navigateInApp(meta.ctaHref, e)}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-disha-purple hover:bg-disha-purple-deep text-white text-xs font-semibold shadow-xs active:scale-95 transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
          >
            <span>{meta.ctaLabel}</span>
            <ArrowRight size={14} />
          </a>
        </div>
      </div>
    </section>
  );
};
