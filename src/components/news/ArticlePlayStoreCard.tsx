import React from "react";
import { motion } from "motion/react";
import { WifiOff, CheckCircle2, BellRing, Sparkles, ArrowRight } from "lucide-react";
import { isNativePlatform } from "../../utils/mobileAuthService";
import { motionGate } from "../../lib/motion-tokens";
import { capturePostHogEvent } from "../../utils/posthogInit";

const PLAY_STORE_BASE_URL =
  "https://play.google.com/store/apps/details?id=com.rajexam.prep";

export function buildPlayStoreTrackingUrl(
  articleSlug?: string | null,
  placement: "mid" | "end" = "mid"
): string {
  const safeSlug = (articleSlug || "news")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "news";
  const referrer = `utm_source=dishapyq_article&utm_medium=${
    placement === "mid" ? "mid_ctr_card" : "end_ctr_card"
  }&utm_campaign=${safeSlug}`;
  return `${PLAY_STORE_BASE_URL}&referrer=${encodeURIComponent(referrer)}`;
}

/**
 * Splits article HTML cleanly at ~40–50% of top-level `<h2>` sections so the
 * Play Store CTR card sits naturally between sections (never inside a table,
 * callout, FAQ, or before the first heading). Returns null if the article is
 * too short to warrant a mid-article card.
 */
export function splitHtmlForMidCard(html: string): [string, string] | null {
  if (!html || html.length < 900) return null;
  const h2Matches = Array.from(html.matchAll(/<h2\b[^>]*>/gi));
  if (h2Matches.length < 3) return null;

  // Prefer inserting right before the ~45% h2 (at least before the 3rd h2, index 2).
  let targetIdx = Math.max(2, Math.floor(h2Matches.length * 0.45));
  if (targetIdx >= h2Matches.length) targetIdx = h2Matches.length - 1;

  // Avoid splitting right before an FAQ heading if an earlier safe heading exists.
  const isFaqHeading = (matchIndex: number) => {
    const snippet = html.slice(matchIndex, matchIndex + 160).toLowerCase();
    return /faq|अक्सर पूछे|सवाल-जवाब|प्रश्नोत्तर|प्रश्न-उत्तर/.test(snippet);
  };
  if (isFaqHeading(h2Matches[targetIdx].index ?? 0) && targetIdx > 1) {
    targetIdx -= 1;
  }

  const splitPos = h2Matches[targetIdx].index;
  if (splitPos === undefined || splitPos <= 200) return null;

  const before = html.slice(0, splitPos);
  const after = html.slice(splitPos);
  if (after.length < 250) return null;
  return [before, after];
}

interface ArticlePlayStoreCardProps {
  examShort?: string;
  examLabel?: string;
  practiceHref?: string;
  articleSlug?: string | null;
  placement?: "mid" | "end";
  onPracticeClick?: (href: string) => void;
}

const FEATURES = [
  { icon: Sparkles, label: "100% Free" },
  { icon: WifiOff, label: "Offline PYQs" },
  { icon: CheckCircle2, label: "5th Option (E) OMR" },
  { icon: BellRing, label: "Exam Alerts" },
] as const;

/**
 * Premium in-article Google Play Store CTR card (News Articles only).
 * Automatically hidden inside the native Android APK so existing app users
 * never see an unnecessary download prompt.
 */
export const ArticlePlayStoreCard: React.FC<ArticlePlayStoreCardProps> = ({
  examShort = "Exam",
  examLabel = "PYQs & Mock Tests",
  practiceHref = "/pyq-vault",
  articleSlug,
  placement = "mid",
  onPracticeClick,
}) => {
  // Never prompt app users to download the app they are already using.
  if (isNativePlatform()) return null;

  const rich = motionGate.shouldAnimateRich();
  const playUrl = buildPlayStoreTrackingUrl(articleSlug, placement);
  const ctaTag =
    placement === "mid" ? "article-mid-playstore" : "article-end-playstore";

  const handlePlayClick = () => {
    try {
      capturePostHogEvent("article_playstore_click", {
        placement,
        article_slug: articleSlug || "unknown",
        exam: examShort,
      });
    } catch {}
    try {
      if (typeof window !== "undefined" && typeof window.gtag === "function") {
        window.gtag("event", "playstore_ctr_click", {
          event_category: "article_ctr",
          event_label: articleSlug || examShort,
          placement,
        });
      }
    } catch {}
  };

  return (
    <motion.aside
      aria-label="Download DishaPYQ Android App"
      initial={{ opacity: 0, y: rich ? 12 : 0 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className="my-7 sm:my-8 rounded-[20px] border border-disha-purple/25 dark:border-disha-purple-light/25 bg-[#f4f2fa] dark:bg-[#191233] p-4 sm:p-5 overflow-hidden relative"
    >
      {/* Subtle top institutional accent bar (flat, no neon glow) */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-disha-purple-deep via-disha-purple to-indigo-500"
      />

      <div className="flex flex-col sm:flex-row sm:items-center gap-4 pt-1">
        {/* DishaPYQ Brand Icon */}
        <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
          <img
            src="/brand-logo.webp"
            alt="DishaPYQ App"
            width={52}
            height={52}
            loading="lazy"
            decoding="async"
            className="w-[52px] h-[52px] rounded-2xl object-cover shrink-0 border border-slate-200/80 dark:border-ink-600 bg-white"
          />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-disha-purple-deep text-white text-[12px] font-semibold leading-tight">
                Android App
              </span>
              <span className="text-[12px] font-semibold text-emerald-700 dark:text-emerald-300">
                Google Play Verified
              </span>
            </div>
            <h3 className="text-[15px] sm:text-base font-bold text-slate-900 dark:text-slate-50 leading-snug font-hindi">
              {examLabel} अब Offline हल करें — DishaPYQ App पर
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-hindi">
              बिना नेटवर्क तेज़ क्विज़, असली 5th-Option (E) OMR टाइमर और लेटेस्ट एग्जाम अलर्ट सीधे फ़ोन में।
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-col sm:items-end gap-2 shrink-0 w-full sm:w-auto">
          <a
            href={playUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-cta={ctaTag}
            onClick={handlePlayClick}
            className="min-h-[48px] w-full sm:w-auto px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 flex items-center justify-center gap-2.5 transition-ui active:scale-95 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
          >
            {/* Official Play Store triangle mark */}
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="w-5 h-5 shrink-0"
              fill="none"
            >
              <path d="M3.6 2.4c-.3.3-.5.8-.5 1.4v16.4c0 .6.2 1.1.5 1.4l.1.1 9.2-9.2v-.2L3.7 2.3l-.1.1z" fill="#32BBFF" />
              <path d="M16 15.5l-3.1-3.1v-.2L16 9.1l.1.1 3.7 2.1c1 .6 1 1.6 0 2.2l-3.7 2.1-.1-.1z" fill="#FFCE00" />
              <path d="M16.1 15.4L12.9 12 3.6 21.3c.3.4.9.4 1.6 0l10.9-5.9z" fill="#F44336" />
              <path d="M16.1 9.2L5.2 3.3c-.7-.4-1.3-.3-1.6.1L12.9 12l3.2-2.8z" fill="#4CAF50" />
            </svg>
            <span className="flex flex-col items-start leading-none">
              <span className="text-[12px] font-normal opacity-80">GET IT ON</span>
              <span className="text-sm font-semibold tracking-tight">Google Play</span>
            </span>
          </a>

          <a
            href={practiceHref}
            data-cta="article-mid-web-practice"
            onClick={(e) => {
              if (!onPracticeClick) return;
              e.preventDefault();
              onPracticeClick(practiceHref);
            }}
            className="min-h-[44px] w-full sm:w-auto px-3.5 py-2 rounded-xl text-xs font-semibold text-disha-purple-deep dark:text-disha-purple-light hover:bg-disha-purple/10 transition-ui inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
          >
            <span>Web पर {examShort} Practice</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Compact tonal feature strip (borderless inset per DESIGN.md) */}
      <div className="mt-4 pt-3 border-t border-slate-200/80 dark:border-ink-600/80 flex flex-wrap items-center gap-x-4 gap-y-2">
        {FEATURES.map(({ icon: Icon, label }) => (
          <span
            key={label}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            <Icon className="w-3.5 h-3.5 text-disha-purple dark:text-disha-purple-light shrink-0" />
            <span>{label}</span>
          </span>
        ))}
      </div>
    </motion.aside>
  );
};
