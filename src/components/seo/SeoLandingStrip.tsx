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
      className={`relative bg-white dark:bg-ink-800 rounded-[20px] border border-disha-purple/25 dark:border-disha-purple-light/25 shadow-xs px-4 py-3.5 sm:px-5 sm:py-4 space-y-2 select-text overflow-hidden ${className}`}
    >
      <div className="absolute inset-0 bg-gradient-to-r from-disha-purple/[0.07] via-transparent to-amber-500/[0.06] dark:from-disha-purple/20 dark:via-transparent dark:to-amber-500/10 pointer-events-none" />
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss introduction"
        className="absolute top-2 right-2 w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-ink-700 active:scale-95 transition-[background-color,color,transform] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
      >
        <X size={14} />
      </button>

      <div className="relative space-y-1.5 pr-6">
        <nav aria-label="Breadcrumb" className="flex items-center flex-wrap gap-1 text-[11px] font-bold text-slate-500 dark:text-slate-400">
          <a
            href="/"
            onClick={(e) => navigateInApp("/", e)}
            className="hover:text-disha-purple dark:hover:text-disha-purple-light transition-colors"
          >
            Home
          </a>
          <ChevronRight size={12} className="shrink-0" aria-hidden="true" />
          <a
            href={meta.parentHref}
            onClick={(e) => navigateInApp(meta.parentHref, e)}
            className="hover:text-disha-purple dark:hover:text-disha-purple-light transition-colors"
          >
            {meta.parentLabel}
          </a>
          <ChevronRight size={12} className="shrink-0" aria-hidden="true" />
          <span aria-current="page" className="text-disha-purple dark:text-disha-purple-light truncate max-w-[45vw]">
            {isExam ? meta.heading.replace(/ PYQ Papers & Mock Tests$/, "") : meta.heading.replace(/ PYQs & MCQs Practice$/, "")}
          </span>
        </nav>

        <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-slate-50 leading-snug">
          {meta.heading}
        </h2>
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          {meta.description}
        </p>

        <div className="pt-1">
          <a
            href={meta.ctaHref}
            onClick={(e) => navigateInApp(meta.ctaHref, e)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-disha-purple to-disha-purple-deep text-white text-xs font-bold active:scale-95 transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
          >
            <span>{meta.ctaLabel}</span>
            <ArrowRight size={14} />
          </a>
        </div>
      </div>
    </section>
  );
};
