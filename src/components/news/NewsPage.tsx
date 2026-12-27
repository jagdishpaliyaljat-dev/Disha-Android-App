import React, { useState, useEffect, useMemo, useRef } from "react";
import { motion, AnimatePresence, useScroll, useSpring } from "motion/react";
import { staggerContainer, staggerItem, staggerItemCapped, popIn } from "../../utils/motionPresets";
import { springs, motionGate } from "../../lib/motion-tokens";
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Clock,
  Share2,
  BookOpen,
  Sparkles,
  Tag,
  CheckCircle2,
  ExternalLink,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Bookmark,
  LogIn,
  Lightbulb,
  AlertTriangle,
  Info,
  CheckSquare,
  HelpCircle,
  Quote,
  Table as TableIcon,
  PlayCircle,
  Award,
  List,
  Sun,
  Moon,
  Send,
  X,
  Maximize2,
  ArrowUpRight,
  Zap,
  TrendingUp,
  Flame,
  Eye,
  Rss,
  Newspaper,
  ShieldCheck,
  Check,
  AlertCircle,
  FileDown,
  Download,
  GraduationCap,
  ShoppingBag,
} from "lucide-react";
import { NewsArticle, ArticleBlock } from "../../types";
import {
  fetchPublishedArticles,
  fetchArticleBySlug,
  fetchArticleCategories,
  injectInternalLinks,
  incrementArticleViews,
} from "../../utils/articleStorage";
import { trackArticleView } from "../../utils/analytics";
import { isUserAdmin, loadUserProfile } from "../../utils/userProfileStorage";
import ShareModal, { ShareData } from "../ShareModal";
import { updateSEOHead, getCanonicalOrigin } from "../../utils/seoHelper";
import { SITE_CONFIG, getPublicShareOrigin } from "../../config/siteConfig";
import { parseSmartText } from "../../utils/smartArticleImporter";
import { resolvePathToNavigationState, safeDecodeURIComponent } from "../../utils/routeNavigation";

import {
  ArticleCalloutBox,
  AutoIdentifiedCallout,
  identifyCalloutFromContent,
} from "./ArticleCallouts";
import {
  ArticleTable,
  renderParagraphOrTable,
  hasMarkdownTable,
  GfmMarkdown,
} from "./ArticleTable";
import { RawHtmlArticleViewer } from "./RawHtmlArticleViewer";
import { ArticlePlayStoreCard } from "./ArticlePlayStoreCard";
import { ArticleQuickFacts, extractQuickFacts } from "./ArticleQuickFacts";
import { ArticleSectionBar } from "./ArticleSectionBar";
import { ExamGuideDirectory } from "./ExamGuideDirectory";
import { useBackHandler } from "../../hooks/useBackHandler";

// Grapheme-safe title truncation so Devanagari matras are never split mid-character.
function truncateTitleGraphemeSafe(raw: string, maxGraphemes = 47): string {
  const clean = raw.trim();
  const SegmenterCtor = (Intl as unknown as { Segmenter?: new (locale: string, opts: { granularity: string }) => { segment: (s: string) => Iterable<{ segment: string }> } }).Segmenter;
  const units = SegmenterCtor
    ? Array.from(new SegmenterCtor("hi", { granularity: "grapheme" }).segment(clean), (s) => s.segment)
    : Array.from(clean);
  if (units.length <= maxGraphemes) return clean;
  const sliced = units.slice(0, maxGraphemes - 1).join("");
  const lastSpace = sliced.lastIndexOf(" ");
  const safe = lastSpace > sliced.length * 0.6 ? sliced.slice(0, lastSpace) : sliced;
  return `${safe.trim()}…`;
}

// Editorial display stack for article headings only (Latin serif + Devanagari serif).
// Loaded route-scoped when an article opens — app pages never pay for these fonts.
const ARTICLE_DISPLAY_FONT = "'Fraunces','Noto Serif Devanagari',Georgia,serif";

interface NewsPageProps {
  initialSlug?: string | null;
  isAuthenticated: boolean;
  onOpenLogin: () => void;
  onNavigateHome: () => void;
  onBack?: () => void;
  onSelectArticleSlug?: (slug: string | null) => void;
  onNavigateAdminNews?: () => void;
  onNavigateTab?: (tab: any) => void;
  isAdmin?: boolean;
}

export const NewsPage: React.FC<NewsPageProps> = ({
  initialSlug,
  isAuthenticated,
  onOpenLogin,
  onNavigateHome,
  onBack,
  onSelectArticleSlug,
  onNavigateAdminNews,
  onNavigateTab,
  isAdmin = false,
}) => {
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [dynamicCategories, setDynamicCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(initialSlug || null);
  const [activeArticle, setActiveArticle] = useState<NewsArticle | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [shareData, setShareData] = useState<ShareData | null>(null);
  const [pastProgress, setPastProgress] = useState<boolean>(false);
  const [fontMenuOpen, setFontMenuOpen] = useState<boolean>(false);
  const [tocOpen, setTocOpen] = useState(() => {
    if (typeof window !== "undefined") {
      return window.innerWidth >= 1024;
    }
    return false;
  });
  const [activeSectionId, setActiveSectionId] = useState<string>("");
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      return document.documentElement.classList.contains("dark");
    }
    return false;
  });
  const [singleLoading, setSingleLoading] = useState<boolean>(false);
  const [zoomedImage, setZoomedImage] = useState<{ url: string; alt: string } | null>(null);
  const [fontScale, setFontScale] = useState<"sm" | "md" | "lg">("md");
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [stickyBarDismissed, setStickyBarDismissed] = useState<boolean>(false);
  const [endCtaVisible, setEndCtaVisible] = useState<boolean>(false);

  useBackHandler(Boolean(zoomedImage), () => setZoomedImage(null));
  useBackHandler(Boolean(shareData), () => setShareData(null));

  // Reading progress as a GPU transform (scaleX) — no per-frame re-renders on scroll.
  const { scrollYProgress } = useScroll();
  const progressSpring = useSpring(scrollYProgress, { stiffness: 120, damping: 30, restDelta: 0.001 });

  // Load editorial display fonts only on the article-open route (display=swap, async).
  useEffect(() => {
    if (!selectedSlug || typeof document === "undefined") return;
    if (document.getElementById("article-display-fonts")) return;
    const link = document.createElement("link");
    link.id = "article-display-fonts";
    link.rel = "stylesheet";
    link.href =
      "https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600;9..144,700&family=Noto+Serif+Devanagari:wght@600;700&display=swap";
    document.head.appendChild(link);
  }, [selectedSlug]);

  // Reset per-article reader chrome whenever the open article changes (direct URL nav included).
  const endCtaLatchedRef = useRef<boolean>(false);
  useEffect(() => {
    setStickyBarDismissed(false);
    setEndCtaVisible(false);
    setFontMenuOpen(false);
    endCtaLatchedRef.current = false;
  }, [selectedSlug]);

  const handleCopyArticleLink = (art: NewsArticle) => {
    try {
      const url = `https://dishapyq.online/news/${art.slug}`;
      if (navigator.clipboard) {
        navigator.clipboard.writeText(url);
      }
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  // Sync dark mode state with document
  const toggleDarkMode = () => {
    const nextMode = !isDarkMode;
    setIsDarkMode(nextMode);
    if (nextMode) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  };

  // Graceful fallback for article titles preventing "Untitled Article" displays
  const getDisplayArticleTitle = (art?: NewsArticle | null): string => {
    if (!art) return "";
    const raw = art.title?.trim();
    if (raw && raw !== "Untitled Article" && raw !== "Untitled") {
      return raw;
    }
    if (art.seoTitle?.trim() && art.seoTitle !== "Untitled Article") {
      return art.seoTitle.trim();
    }
    if (art.category) {
      return `${art.category} — High-Yield Exam Guide & PYQ Analysis`;
    }
    return "Competitive Examination: Comprehensive Guide & PYQ Notes";
  };

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const [list, catList] = await Promise.all([
          fetchPublishedArticles(),
          fetchArticleCategories(),
          import("../../utils/articleStorage").then(m => m.fetchAndCacheLinkRules())
        ]);
        setArticles(list);
        setDynamicCategories(catList);
      } catch (err) {
        console.warn("Failed to load articles/categories/rules:", err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  useEffect(() => {
    if (initialSlug !== undefined) {
      setSelectedSlug(initialSlug);
    }
  }, [initialSlug]);

  // Scroll: progress bar is transform-driven (useScroll above); this listener only
  // flips the sticky-bar threshold boolean and tracks the active ToC heading.
  useEffect(() => {
    let lastPastTop = false;
    const handleScroll = () => {
      const totalHeight = document.documentElement.scrollHeight - window.innerHeight;
      const pct =
        totalHeight > 0 ? Math.min(100, Math.max(0, (window.scrollY / totalHeight) * 100)) : 0;
      const past = pct >= 7;
      if (past !== lastPastTop) {
        lastPastTop = past;
        setPastProgress(past);
      }

      // Latch fallback: a fast fling/jump can skip the observer threshold entirely,
      // so also latch from the scroll position once the final CTA enters the viewport.
      if (!endCtaLatchedRef.current) {
        const endEl = document.getElementById("article-end-cta");
        if (endEl && endEl.getBoundingClientRect().top < window.innerHeight * 0.9) {
          endCtaLatchedRef.current = true;
          setEndCtaVisible(true);
        }
      }

      // Check active heading section
      if (activeArticle) {
        const headings = document.querySelectorAll("article h2[id], article h3[id]");
        let currentActive = "";
        headings.forEach((h) => {
          const rect = h.getBoundingClientRect();
          if (rect.top <= 140) {
            currentActive = h.id;
          }
        });
        if (currentActive) {
          setActiveSectionId((prev) => (prev === currentActive ? prev : currentActive));
        }
      }
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [activeArticle]);

  // Hide the mobile sticky practice bar once the final CTA is reached — latched:
  // scrolling past it must not bring the bar back over related/author content.
  useEffect(() => {
    if (!selectedSlug || !activeArticle) return;
    const el = document.getElementById("article-end-cta");
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting || entry.boundingClientRect.top < 0) {
          endCtaLatchedRef.current = true;
          setEndCtaVisible(true);
        }
      },
      { threshold: 0 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [selectedSlug, activeArticle]);

  useEffect(() => {
    if (!selectedSlug) {
      setActiveArticle(null);
      const origin = getCanonicalOrigin();
      updateSEOHead({
        title: "Exam Alerts, Rajasthan GK & Current Affairs | DishaPYQ",
        description:
          "Read daily RPSC & RSSB exam notifications, Economic Survey highlights, syllabus guides & Rajasthan Current Affairs updates on DishaPYQ News.",
        canonicalUrl: `${origin}/news`,
        ogType: "website",
        jsonLdSchemas: [
          {
            "@context": "https://schema.org",
            "@type": "CollectionPage",
            name: "Exam Alerts, Rajasthan GK & Current Affairs | DishaPYQ",
            description:
              "Read daily RPSC & RSSB exam notifications, Economic Survey highlights, syllabus guides & Rajasthan Current Affairs updates on DishaPYQ News.",
            url: `${origin}/news`,
            inLanguage: "hi-IN",
            publisher: { "@type": "EducationalOrganization", name: "DishaPYQ", url: origin },
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: `${origin}/` },
              { "@type": "ListItem", position: 2, name: "Exam News & Guides", item: `${origin}/news` },
            ],
          },
        ],
      });
      return;
    }
    async function loadSingle() {
      setSingleLoading(true);
      try {
        const art = await fetchArticleBySlug(selectedSlug!);
        setActiveArticle(art);
        const origin = getCanonicalOrigin();

        if (art) {
          const isLiveArticle =
            art.status === "published" ||
            (art.status === "scheduled" && !!art.scheduledFor && new Date(art.scheduledFor).getTime() <= Date.now());
          if (isLiveArticle && art.slug) {
            incrementArticleViews(art.slug).catch(() => {});
            try {
              trackArticleView(art.slug, art.language || "en", isUserAdmin(loadUserProfile()));
            } catch {}
          }
          const fullUrl = `${origin}/news/${art.slug}`;
          const jsonLdSchemas: object[] = [
            {
              "@context": "https://schema.org",
              "@type": "NewsArticle",
              headline: art.title,
              description: art.excerpt,
              image: [art.coverImageUrl || `${origin}/og-preview.jpg`],
              datePublished: art.publishedAt || art.createdAt,
              dateModified: art.updatedAt || art.publishedAt || art.createdAt,
              inLanguage: "hi-IN",
              author: [{ "@type": "Person", name: art.authorName || "DishaPYQ Editorial Team" }],
              publisher: {
                "@type": "Organization",
                name: "DishaPYQ",
                url: origin,
                logo: { "@type": "ImageObject", url: `${origin}/pwa-512x512.png`, width: 512, height: 512 },
              },
              mainEntityOfPage: { "@type": "WebPage", "@id": fullUrl },
            },
            {
              "@context": "https://schema.org",
              "@type": "BreadcrumbList",
              itemListElement: [
                { "@type": "ListItem", position: 1, name: "Home", item: `${origin}/` },
                { "@type": "ListItem", position: 2, name: "Exam News & Guides", item: `${origin}/news` },
                { "@type": "ListItem", position: 3, name: art.title, item: fullUrl },
              ],
            },
          ];

          let effectiveFaqs = art.faqs && art.faqs.length > 0 ? art.faqs : [];
          if (effectiveFaqs.length === 0 && art.content && typeof window !== "undefined") {
            try {
              const doc = new DOMParser().parseFromString(art.content, "text/html");
              const cards = doc.querySelectorAll(".card, dt, .rx-faq-accordion");
              const parsed: { question: string; answer: string }[] = [];
              cards.forEach((card) => {
                const strong = card.querySelector("strong, b, .rx-faq-q-text");
                if (strong && strong.textContent) {
                  const q = strong.textContent.trim().replace(/^[प्रQ]\.\s*|^\d+[\.\)]\s*/i, "");
                  const clone = card.cloneNode(true) as HTMLElement;
                  const s = clone.querySelector("strong, b, .rx-faq-q-text, .rx-faq-header, .rx-faq-badge, svg");
                  if (s) s.remove();
                  const a = clone.textContent?.trim().replace(/^[उA]\.\s*/i, "") || "";
                  if (q && a) parsed.push({ question: q, answer: a });
                }
              });
              if (parsed.length > 0) effectiveFaqs = parsed;
            } catch {}
          }

          if (effectiveFaqs.length > 0) {
            // Mirror the prerendered schema: GSC's Q&A report expects
            // author/datePublished/upvoteCount on Question/Answer entities.
            const faqAuthor = { "@type": "Person", name: art.authorName || "DishaPYQ Editorial Team" };
            const faqDate = art.publishedAt || art.createdAt || null;
            jsonLdSchemas.push({
              "@context": "https://schema.org",
              "@type": "FAQPage",
              mainEntity: effectiveFaqs.map((f) => ({
                "@type": "Question",
                name: f.question,
                ...(faqDate ? { datePublished: faqDate } : {}),
                author: faqAuthor,
                acceptedAnswer: {
                  "@type": "Answer",
                  text: f.answer,
                  author: faqAuthor,
                  ...(faqDate ? { datePublished: faqDate } : {}),
                  upvoteCount: 0,
                },
              })),
            });
          }

          const rawArticleTitle = (art.seoTitle || art.title || "Exam Guide").trim();
          const trimmedHeadline = truncateTitleGraphemeSafe(rawArticleTitle, 47);

          updateSEOHead({
            title: `${trimmedHeadline} | DishaPYQ`,
            description: art.seoDescription || art.excerpt || art.title,
            canonicalUrl: fullUrl,
            ogType: "article",
            ogImage: art.coverImageUrl,
            publishedAt: art.publishedAt || art.createdAt,
            modifiedAt: art.updatedAt || art.publishedAt || art.createdAt,
            authorName: art.authorName || "Disha PYQ Editorial Team",
            category: art.category,
            jsonLdSchemas,
          });
        } else {
          updateSEOHead({
            title: "Article Not Found | Disha PYQ",
            description: "The requested article could not be found or may have been unlisted.",
            canonicalUrl: `${origin}/news`,
            ogType: "website",
            noindex: true,
          });
        }
      } catch (err) {
        console.warn("loadSingle article error:", err);
      } finally {
        setSingleLoading(false);
      }
    }
    loadSingle();
  }, [selectedSlug]);

  const handleSelectArticle = (slug: string) => {
    setStickyBarDismissed(false);
    setEndCtaVisible(false);
    setSelectedSlug(slug);
    onSelectArticleSlug?.(slug);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleBackToList = () => {
    setSelectedSlug(null);
    setActiveArticle(null);
    onSelectArticleSlug?.(null);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "auto" });
    }
  };

  useBackHandler(Boolean(selectedSlug), handleBackToList);

  const handleOpenShare = (art?: NewsArticle | null) => {
    const targetArt = art || activeArticle;
    if (!targetArt) return;

    const origin = getPublicShareOrigin();
    const fullUrl = `${origin}/news/${targetArt.slug}`;
    setShareData({
      title: targetArt.title,
      text: targetArt.excerpt || "Read the complete update and preparation guide on Disha PYQ.",
      url: fullUrl,
      category: targetArt.category || "Disha PYQ Exam Guide",
    });
  };

  const handleNativeOrModalShare = async (art?: NewsArticle | null) => {
    const targetArt = art || activeArticle;
    if (!targetArt) return;

    const origin = getPublicShareOrigin();
    const fullUrl = `${origin}/news/${targetArt.slug}`;

    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: targetArt.title,
          text: targetArt.excerpt || "Read this complete update and preparation guide on Disha PYQ.",
          url: fullUrl,
        });
        return;
      } catch (err: any) {
        if (err && err.name === "AbortError") return;
      }
    }
    handleOpenShare(targetArt);
  };

  const handleShareWhatsApp = (art?: NewsArticle | null) => {
    const targetArt = art || activeArticle;
    if (!targetArt) return;
    const origin = getPublicShareOrigin();
    const fullUrl = `${origin}/news/${targetArt.slug}`;
    const title = getDisplayArticleTitle(targetArt);
    const excerpt = targetArt.excerpt || "High-yield study notes and past year questions guide for competitive exams.";
    const text = ` *${title}*\n\n${excerpt}\n\n *Read full article here:* ${fullUrl}\n\n_Disha PYQ · Precision Learning_`;
    const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
    if (typeof window !== "undefined") {
      window.open(waUrl, "_blank", "noopener,noreferrer");
    }
  };

  const categories = [
    "All",
    ...(dynamicCategories.length > 0
      ? dynamicCategories
      : [
          "Economics & Survey",
          "Exam Notification",
          "Study Strategy",
          "Current Affairs",
          "General",
        ]),
  ];

  const availableArticleSlugs = useMemo(
    () => new Set(articles.map((a) => a.slug).filter(Boolean)),
    [articles]
  );

  const filteredArticles = useMemo(() => {
    return articles.filter((a) => {
      return selectedCategory === "All" || a.category === selectedCategory;
    });
  }, [articles, selectedCategory]);

  // Featured Hero Article (First published article marked featured or latest)
  const heroArticle = useMemo(() => {
    if (filteredArticles.length === 0) return null;
    return filteredArticles.find((a) => a.isFeatured) || filteredArticles[0];
  }, [filteredArticles]);

  // Remaining articles excluding hero article when on 'All' category
  const gridArticles = useMemo(() => {
    if (!heroArticle || selectedCategory !== "All") {
      return filteredArticles;
    }
    return filteredArticles.filter((a) => a.id !== heroArticle.id);
  }, [filteredArticles, heroArticle, selectedCategory]);

  // Smart recommendation engine for Related Articles
  const relatedArticles = useMemo(() => {
    if (!activeArticle || !articles || articles.length === 0) return [];

    const otherArticles = articles.filter(
      (a) => a.id !== activeArticle.id && a.slug !== activeArticle.slug
    );

    if (otherArticles.length === 0) return [];

    const currentCategory = activeArticle.category;
    const currentKeyword = activeArticle.focusKeyword ? activeArticle.focusKeyword.toLowerCase() : "";
    const currentTags = (activeArticle.tags || []).map((t: string) => t.toLowerCase());

    const scored = otherArticles.map((art) => {
      let score = 0;
      if (art.category === currentCategory) score += 10;

      if (currentKeyword && art.focusKeyword && art.focusKeyword.toLowerCase().includes(currentKeyword)) {
        score += 5;
      }

      const artTags = (art.tags || []).map((t: string) => t.toLowerCase());
      artTags.forEach((t: string) => {
        if (currentTags.includes(t)) score += 3;
      });

      return { article: art, score };
    });

    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const dateA = new Date(a.article.publishedAt || a.article.createdAt).getTime();
      const dateB = new Date(b.article.publishedAt || b.article.createdAt).getTime();
      return dateB - dateA;
    });

    return scored.slice(0, 4).map((s) => s.article);
  }, [activeArticle, articles]);

  const getReadingTime = (text?: string) => {
    const words = text ? text.split(/\s+/).filter(Boolean).length : 250;
    const minutes = Math.max(1, Math.ceil(words / 180));
    return `${minutes} min read`;
  };

  // 1. Unified Blocks: Use stored blocks or dynamically parse Markdown / Text
  const effectiveBlocks = useMemo<ArticleBlock[]>(() => {
    if (!activeArticle) return [];
    if (activeArticle.blocks && activeArticle.blocks.length > 0) {
      return activeArticle.blocks;
    }
    if (activeArticle.content && activeArticle.content.trim()) {
      const parsed = parseSmartText(activeArticle.content);
      return parsed.article.blocks || [];
    }
    return [];
  }, [activeArticle]);

  // 2. Generate Table of Contents with Hierarchical Numbering (1. for H2, 1.1 for H3)
  const tableOfContents = useMemo(() => {
    const items: {
      id: string;
      numbering: string;
      text: string;
      level: 2 | 3;
    }[] = [];

    // Parse from raw HTML if present
    const isHtml = !!(activeArticle?.content && activeArticle.content.trim() && /<[a-z][\s\S]*>/i.test(activeArticle.content));
    if (isHtml && activeArticle?.content) {
      if (typeof window !== "undefined") {
        try {
          const parser = new DOMParser();
          const doc = parser.parseFromString(activeArticle.content, "text/html");
          const headings = doc.querySelectorAll("h2, h3");
          let h2Counter = 0;
          let h3Counter = 0;

          headings.forEach((h, idx) => {
            const cleanText = h.textContent?.trim() || "";
            if (!cleanText) return;
            const lower = cleanText.toLowerCase();
            if (
              lower.startsWith("faq") ||
              lower.startsWith("frequently asked") ||
              lower.includes("अक्सर पूछे") ||
              lower.includes("सवाल और जवाब") ||
              lower.startsWith("cta") ||
              lower.includes("call to action") ||
              lower.includes("practice free mcqs")
            ) {
              return;
            }

            const isH2 = h.tagName.toLowerCase() === "h2";
            const headingId = h.id || `heading-anchor-${idx}`;

            if (isH2) {
              h2Counter++;
              h3Counter = 0;
              items.push({
                id: headingId,
                numbering: `${h2Counter}.`,
                text: cleanText,
                level: 2,
              });
            } else {
              h3Counter++;
              const num = h2Counter > 0 ? `${h2Counter}.${h3Counter}` : `${h3Counter}.`;
              items.push({
                id: headingId,
                numbering: num,
                text: cleanText,
                level: 3,
              });
            }
          });

          if (items.length > 0) return items;
        } catch (e) {
          console.error("Error parsing TOC from HTML:", e);
        }
      }
    }

    // Fallback for legacy block-based articles
    if (!effectiveBlocks || effectiveBlocks.length === 0) return [];
    let h2Counter = 0;
    let h3Counter = 0;

    effectiveBlocks.forEach((b, idx) => {
      if (b.type !== "heading" || !b.text) return;
      const cleanText = b.text.trim();
      const lower = cleanText.toLowerCase();

      // Exclude FAQ, CTA, and metadata labels from TOC
      if (
        lower.startsWith("faq") ||
        lower.startsWith("frequently asked") ||
        lower.includes("अक्सर पूछे") ||
        lower.includes("सवाल और जवाब") ||
        lower.startsWith("cta") ||
        lower.includes("call to action") ||
        lower.includes("practice free mcqs")
      ) {
        return;
      }

      const level = b.level === 3 ? 3 : (b.level === 2 ? 2 : (b.level === 1 || b.level === 4 ? null : 2));
      if (!level) return;

      if (level === 2) {
        h2Counter++;
        h3Counter = 0;
        items.push({
          id: `heading-anchor-${idx}`,
          numbering: `${h2Counter}.`,
          text: cleanText,
          level: 2,
        });
      } else if (level === 3) {
        h3Counter++;
        const num = h2Counter > 0 ? `${h2Counter}.${h3Counter}` : `${h3Counter}.`;
        items.push({
          id: `heading-anchor-${idx}`,
          numbering: num,
          text: cleanText,
          level: 3,
        });
      }
    });

    return items;
  }, [activeArticle?.content, effectiveBlocks]);

  const handleInternalLinkClick = (url: string) => {
    if (!url) return;

    let normalizedPath = url.trim();
    if (/^https?:\/\/(www\.)?dishapyq\.online/i.test(normalizedPath)) {
      try {
        const parsed = new URL(normalizedPath);
        normalizedPath = `${parsed.pathname}${parsed.search}`;
      } catch {
        // Keep raw URL on parse failure
      }
    }

    const [pathOnly, queryPart] = normalizedPath.split("?")[0].split("#")[0] ? [normalizedPath.split("#")[0].split("?")[0], normalizedPath.split("#")[0].split("?")[1] || ""] : [normalizedPath, ""];
    const cleanPath = pathOnly.length > 1 ? pathOnly.replace(/\/+$/, "") : pathOnly;

    // Check if it's an article link
    if (cleanPath.startsWith("/news/")) {
      const slug = cleanPath.slice("/news/".length).split("/")[0];
      if (slug) {
        handleSelectArticle(safeDecodeURIComponent(slug));
        return;
      }
    }

    // Preserve standalone static HTML routes (/compare, /question/:id)
    if ((cleanPath === "/compare" || cleanPath.startsWith("/compare/") || cleanPath.startsWith("/question/")) && typeof window !== "undefined") {
      window.location.assign(normalizedPath);
      return;
    }

    // Resolve all canonical paths and legacy aliases cleanly via routeNavigation
    if (cleanPath.startsWith("/")) {
      const resolved = resolvePathToNavigationState(cleanPath, new URLSearchParams(queryPart));
      if (resolved.tab === "news" && !resolved.articleSlug) {
        handleBackToList();
        return;
      }
      if (resolved.tab === "news" && resolved.articleSlug) {
        handleSelectArticle(resolved.articleSlug);
        return;
      }
      if (!resolved.isNotFound && onNavigateTab) {
        onNavigateTab(resolved.tab);
        return;
      }
      onNavigateHome();
    }
  };

  const renderFormattedTextWithLinks = (text?: string) => {
    if (!text) return null;
    const trimmed = text.trim();
    if (trimmed === "---" || trimmed === "___" || trimmed === "***") {
      return (
        <div className="my-8 flex items-center justify-center gap-3">
          <span className="h-px flex-1" />
          <span className="w-1.5 h-1.5 rotate-45 bg-disha-purple-light" />
          <span className="h-px flex-1" />
        </div>
      );
    }

    const parts: React.ReactNode[] = [];
    const regex = /(\*\*\*.*?\*\*\*|\*\*.*?\*\*|\*[^*]+?\*|`.*?`|\[.*?\]\(.*?\))/g;
    const tokens = text.split(regex);

    tokens.forEach((token, idx) => {
      if (!token) return;
      if (token.startsWith("***") && token.endsWith("***") && token.length >= 6) {
        parts.push(
          <strong key={idx} className="font-semibold italic text-slate-900 dark:text-slate-50">
            {token.slice(3, -3)}
          </strong>
        );
      } else if (token.startsWith("**") && token.endsWith("**") && token.length >= 4) {
        parts.push(
          <strong key={idx} className="font-semibold text-slate-900 dark:text-slate-50">
            {token.slice(2, -2)}
          </strong>
        );
      } else if (token.startsWith("*") && token.endsWith("*") && token.length >= 2) {
        parts.push(
          <em key={idx} className="italic text-slate-900 dark:text-slate-50/90">
            {token.slice(1, -1)}
          </em>
        );
      } else if (token.startsWith("`") && token.endsWith("`") && token.length >= 2) {
        parts.push(
          <code key={idx} className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-ink-700 text-xs tabular-nums font-bold text-disha-purple dark:text-disha-purple-light border border-slate-200 dark:border-ink-600">
            {token.slice(1, -1)}
          </code>
        );
      } else if (token.startsWith("[") && token.includes("](")) {
        const match = token.match(/\[(.*?)\]\((.*?)\)/);
        if (match) {
          const label = match[1];
          const url = match[2];
          const isInternal = url.includes("/news/") || url.startsWith("/");
          
          const handleClick = (e: React.MouseEvent) => {
            if (isInternal) {
              e.preventDefault();
              handleInternalLinkClick(url);
            }
          };

          parts.push(
            <a
              key={idx}
              href={url}
              onClick={handleClick}
              target={isInternal ? "_self" : "_blank"}
              rel={!isInternal ? "noopener noreferrer" : undefined}
              className="text-disha-purple dark:text-disha-purple-light font-semibold underline underline-offset-4 hover:text-disha-purple-deep dark:hover:text-disha-purple-deep transition-colors cursor-pointer"
            >
              {label}
            </a>
          );
        } else {
          parts.push(token.replace(/\*{2,3}/g, ""));
        }
      } else {
        parts.push(token.replace(/\*{2,3}/g, ""));
      }
    });

    return parts;
  };

  // ─────────────────────────────────────────────────────────────
  // RENDERER FOR INDIVIDUAL RICH ARTICLE BLOCKS
  // ─────────────────────────────────────────────────────────────
  const renderBlock = (blk: ArticleBlock, idx: number) => {
    const anchorId = `heading-anchor-${idx}`;

    switch (blk.type) {
      case "heading": {
        if (blk.level === 1) {
          return (
            <h1
              key={blk.id || idx}
              id={anchorId}
              className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-50 mt-10 mb-4 scroll-mt-24 font-hindi tracking-tight leading-snug break-words"
            >
              {blk.text}
            </h1>
          );
        }
        if (blk.level === 3) {
          return (
            <h3
              key={blk.id || idx}
              id={anchorId}
              className="text-lg sm:text-xl font-bold text-disha-purple dark:text-disha-purple-light mt-7 mb-3 scroll-mt-24 font-hindi tracking-tight leading-snug break-words"
            >
              {blk.text}
            </h3>
          );
        }
        if (blk.level === 4) {
          return (
            <h4
              key={blk.id || idx}
              id={anchorId}
              className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-50 mt-5 mb-2 scroll-mt-24 font-hindi tracking-tight leading-snug break-words"
            >
              {blk.text}
            </h4>
          );
        }
        return (
          <h2
            key={blk.id || idx}
            id={anchorId}
            style={{ fontFamily: ARTICLE_DISPLAY_FONT }}
            className="text-[22px] sm:text-2xl font-semibold text-slate-900 dark:text-slate-50 mt-10 mb-4 pt-5 border-t border-slate-200 dark:border-ink-600 scroll-mt-24 tracking-[-0.01em] leading-[1.35] break-words [overflow-wrap:anywhere]"
          >
            {blk.text}
          </h2>
        );
      }

      case "intro":
        return (
          <div
            key={blk.id || idx}
            className="my-6 p-5 sm:p-6 rounded-2xl bg-slate-100/70 dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs space-y-2.5"
          >
            <div className="flex items-center gap-2 text-xs font-bold text-disha-purple dark:text-disha-purple-light">
              <BookOpen className="w-4 h-4 shrink-0" />
              <span>Article overview &amp; intro</span>
            </div>
            <p className="text-[17px] sm:text-[18.5px] leading-[1.8] font-medium text-slate-900 dark:text-slate-50 break-words">
              {renderFormattedTextWithLinks(injectInternalLinks(blk.text))}
            </p>
          </div>
        );

      case "conclusion":
        return (
          <div
            key={blk.id || idx}
            className="my-8 p-5 sm:p-6 rounded-2xl bg-disha-purple/[0.04] dark:bg-ink-800 dark:from-ink-800 dark:via-ink-700/70 dark:to-ink-800 border border-disha-purple-light/40 dark:border-disha-purple-light/30 shadow-xs space-y-3"
          >
            <div className="flex items-center gap-2 text-xs font-bold text-disha-purple dark:text-disha-purple-light">
              <CheckCircle2 className="w-4 h-4 text-disha-purple dark:text-disha-purple-light" />
              <span>Conclusion &amp; Final Takeaways</span>
            </div>
            <p className="text-[17px] sm:text-[18.5px] leading-[1.8] font-normal text-slate-900 dark:text-slate-50/90 break-words">
              {renderFormattedTextWithLinks(injectInternalLinks(blk.text))}
            </p>
          </div>
        );

      case "paragraph": {
        const pText = blk.text || "";
        const detected = identifyCalloutFromContent(pText);
        if (detected.matchedPattern) {
          return (
            <ArticleCalloutBox
              key={blk.id || idx}
              variant={detected.variant}
              text={detected.cleanText}
              renderFormattedText={renderFormattedTextWithLinks}
            />
          );
        }
        if (hasMarkdownTable(pText)) {
          return (
            <div key={blk.id || idx} className="my-5 overflow-x-auto rounded-2xl border border-slate-200 dark:border-ink-600 shadow-xs">
              <GfmMarkdown content={injectInternalLinks(pText)} onLinkClick={handleInternalLinkClick} />
            </div>
          );
        }
        return (
          <p
            key={blk.id || idx}
            className="text-[15.5px] sm:text-[18px] leading-[1.78] sm:leading-[1.85] font-normal text-slate-900 dark:text-slate-50/90 my-4 sm:my-5 max-w-[720px] break-words [overflow-wrap:anywhere] tracking-normal"
          >
            {renderFormattedTextWithLinks(injectInternalLinks(blk.text))}
          </p>
        );
      }

      case "key_points":
        if (!blk.listItems || blk.listItems.length === 0) return null;
        return (
          <div
            key={blk.id || idx}
            className="my-7 p-5 sm:p-6 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/50 space-y-3.5 shadow-xs"
          >
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-800 dark:text-emerald-300">
              <CheckSquare className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <span>KEY TAKEAWAYS &amp; SUMMARY POINTS</span>
            </div>
            <ul className="space-y-3 pl-1">
              {blk.listItems.map((item, i) => (
                <li
                  key={i}
                  className="flex items-start gap-3 text-sm sm:text-base font-semibold text-emerald-950 dark:text-emerald-100 leading-relaxed break-words"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-1" />
                  <span>{renderFormattedTextWithLinks(item)}</span>
                </li>
              ))}
            </ul>
          </div>
        );

      case "callout":
        return (
          <AutoIdentifiedCallout
            key={blk.id || idx}
            rawText={blk.text || ""}
            explicitVariant={blk.calloutType}
            renderFormattedText={renderFormattedTextWithLinks}
          />
        );

      case "list":
        return (
          <div key={blk.id || idx} className="my-4 sm:my-5 max-w-[720px]">
            {blk.listType === "numbered" ? (
              <ol className="space-y-2.5 pl-5 sm:pl-6 list-decimal text-[15.5px] sm:text-[18px] text-slate-900 dark:text-slate-50/90 font-hindi leading-[1.75] break-words [overflow-wrap:anywhere]">
                {(blk.listItems || []).map((item, i) => (
                  <li key={i} className="pl-1 font-normal">
                    {renderFormattedTextWithLinks(injectInternalLinks(item))}
                  </li>
                ))}
              </ol>
            ) : (
              <ul className="space-y-2.5 pl-5 sm:pl-6 list-disc text-[15.5px] sm:text-[18px] text-slate-900 dark:text-slate-50/90 font-hindi leading-[1.75] break-words [overflow-wrap:anywhere]">
                {(blk.listItems || []).map((item, i) => (
                  <li key={i} className="pl-1 font-normal">
                    {renderFormattedTextWithLinks(injectInternalLinks(item))}
                  </li>
                ))}
              </ul>
            )}
          </div>
        );

      case "quote":
        return (
          <blockquote
            key={blk.id || idx}
            className="my-7 p-6 bg-slate-100/80 dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl text-base sm:text-lg font-bold italic text-slate-900 dark:text-slate-50 font-hindi space-y-2 shadow-xs"
          >
            <Quote className="w-6 h-6 text-disha-purple/40 dark:text-disha-purple-light/40 rotate-180" />
            <p className="leading-relaxed">"{blk.text}"</p>
          </blockquote>
        );

      case "image":
        return (
          <figure key={blk.id || idx} className="my-7 space-y-2">
            <div className="relative group overflow-hidden rounded-2xl border border-slate-200 dark:border-ink-600 bg-slate-100 dark:bg-ink-800 aspect-[16/9] max-h-96 shadow-sm">
                <img
                  src={blk.imageUrl}
                  alt={blk.imageAlt || activeArticle?.title || "DishaPYQ Article Image"}
                  width={1200}
                height={675}
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover group-hover:scale-102 transition-transform duration-300 cursor-zoom-in"
                onClick={() =>
                  setZoomedImage({
                    url: blk.imageUrl || "",
                    alt: blk.imageAlt || "Article Image",
                  })
                }
                loading="lazy"
              />
              <button
                onClick={() =>
                  setZoomedImage({
                    url: blk.imageUrl || "",
                    alt: blk.imageAlt || "Article Image",
                  })
                }
                className="absolute top-3 right-3 p-2 bg-black/60 hover:bg-black/80 text-white rounded-xl opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                title="Expand image"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            </div>
            {blk.imageAlt && (
              <figcaption className="text-center text-xs text-slate-600 dark:text-slate-300 italic">
                {blk.imageAlt}
              </figcaption>
            )}
          </figure>
        );

      case "table":
        return (
          <ArticleTable
            key={blk.id || idx}
            headers={blk.tableHeaders}
            rows={blk.tableRows || []}
            alignments={blk.tableAlignments}
            caption={blk.tableCaption}
            renderCell={(cell) => renderFormattedTextWithLinks(injectInternalLinks(cell))}
          />
        );

      case "related_quiz":
        return (
          <div
            key={blk.id || idx}
            className="my-8 p-5 sm:p-6 rounded-2xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-xs"
          >
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-disha-purple text-white flex items-center justify-center font-bold shrink-0 shadow-sm">
                <BookOpen className="w-6 h-6" />
              </div>
              <div>
                <span className="text-[12px] font-bold text-disha-purple dark:text-disha-purple-light">
                  Disha PYQ · Related Quiz Topic
                </span>
                <h4 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-50 mt-0.5">
                  {blk.relatedQuizTopicTitle || "Practice Related Questions"}
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  Practice free MCQs with detailed explanations &amp; timer on Disha PYQ
                </p>
              </div>
            </div>
            <button
              type="button"
              data-cta="article-related-quiz-practice"
              onClick={() => handleInternalLinkClick(getExamPracticeTarget(activeArticle).href)}
              className="w-full sm:w-auto min-h-[48px] px-5 py-2.5 bg-disha-purple hover:bg-disha-purple-deep text-white rounded-xl text-xs font-bold transition-ui active:scale-95 cursor-pointer shrink-0 text-center whitespace-nowrap flex items-center justify-center gap-1.5 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              <span>Practice Free MCQs</span>
              <span className="group-hover:translate-x-0.5 transition-transform">→</span>
            </button>
          </div>
        );

      case "cta": {
        const rawCta = (blk.ctaText || "").trim();
        const shortCta = rawCta.length > 78 ? `${rawCta.slice(0, 75).trim()}…` : rawCta;
        return renderCtaCard(blk.id || idx, shortCta || undefined);
      }

      case "diagram":
        return (
          <div
            key={blk.id || idx}
            className="my-10 p-1 bg-slate-100 dark:bg-ink-700 dark:from-ink-700 dark:to-ink-800 rounded-2xl border border-slate-200 dark:border-ink-600 shadow-xs"
          >
            <div className="bg-white dark:bg-ink-900 rounded-[22px] p-6 sm:p-8">
              {blk.diagramType === "active_recall" && (
                <div className="flex flex-col items-center space-y-8 py-4">
                  <div className="flex flex-wrap justify-center gap-4 sm:gap-12 relative">
                    <div className="flex flex-col items-center gap-3 group">
                      <div className="w-20 h-20 rounded-2xl bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light flex items-center justify-center group-hover:scale-105 transition-transform">
                        <HelpCircle className="w-10 h-10" />
                      </div>
                      <span className="text-sm font-bold text-slate-900 dark:text-slate-50">
                        Question
                      </span>
                    </div>
                    <div className="flex flex-col items-center gap-3 group">
                      <div className="w-20 h-20 rounded-2xl bg-disha-purple/15 text-disha-purple flex items-center justify-center group-hover:scale-105 transition-transform">
                        <Sparkles className="w-10 h-10" />
                      </div>
                      <span className="text-sm font-bold text-slate-900 dark:text-slate-50">
                        Retrieve
                      </span>
                    </div>
                    <div className="flex flex-col items-center gap-3 group">
                      <div className="w-20 h-20 rounded-2xl bg-emerald-600/10 text-emerald-700 flex items-center justify-center group-hover:scale-105 transition-transform">
                        <CheckCircle2 className="w-10 h-10" />
                      </div>
                      <span className="text-sm font-bold text-slate-900 dark:text-slate-50">
                        Correct
                      </span>
                    </div>
                  </div>
                  <div className="max-w-md text-center space-y-2">
                    <h4 className="text-lg font-bold text-slate-900 dark:text-slate-50">
                      Active Recall Cycle
                    </h4>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Try to recall before checking answers (Retrieval Practice) to reinforce neural connections.
                    </p>
                  </div>
                </div>
              )}

              {blk.diagramType === "spaced_repetition" && (
                <div className="space-y-6 py-4">
                  <div className="h-48 w-full relative flex items-end justify-between border-b-2 border-l-2 border-slate-200 dark:border-ink-600 pb-2 pl-2">
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-10">
                      <TrendingUp className="w-32 h-32 text-disha-purple rotate-180" />
                    </div>

                    {[
                      { label: "Day 0", h: "h-full", color: "bg-disha-purple" },
                      { label: "Day 1", h: "h-[85%]", color: "bg-[#9E1B32]" },
                      { label: "Day 3", h: "h-[90%]", color: "bg-disha-purple-light" },
                      { label: "Day 7", h: "h-[95%]", color: "bg-disha-purple" },
                      { label: "Day 14", h: "h-full", color: "bg-emerald-600" },
                    ].map((bar, i) => (
                      <div key={i} className="flex flex-col items-center gap-2 flex-1 group">
                        <div
                          className={`w-4 sm:w-8 ${bar.h} ${bar.color} rounded-t-lg transition-ui group-hover:brightness-110`}
                        />
                        <span className="text-[12px] font-bold text-slate-600 dark:text-slate-300 tabular-nums">{bar.label}</span>
                      </div>
                    ))}
                  </div>
                  <div className="text-center space-y-2">
                    <h4 className="text-lg font-bold text-slate-900 dark:text-slate-50">
                      Spaced Repetition Curve
                    </h4>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Systematic revision intervals preserve long-term memory retention near 100%.
                    </p>
                  </div>
                </div>
              )}

              {blk.diagramType === "pomodoro" && (
                <div className="flex flex-col items-center gap-6 py-4">
                  <div className="w-32 h-32 rounded-full border-8 border-disha-purple/15 dark:border-disha-purple-light/20 flex items-center justify-center relative">
                    <div className="w-24 h-24 rounded-full border-8 border-disha-purple dark:border-disha-purple-light border-t-transparent flex items-center justify-center">
                      <Clock className="w-10 h-10 text-disha-purple dark:text-disha-purple-light" />
                    </div>
                    <div className="absolute -top-4 bg-disha-purple text-white text-[12px] font-bold px-2 py-1 rounded-lg tabular-nums">
                      25 MIN
                    </div>
                    <div className="absolute -bottom-4 bg-emerald-600 text-white text-[12px] font-bold px-2 py-1 rounded-lg tabular-nums">
                      5 MIN BREAK
                    </div>
                  </div>
                  <div className="text-center space-y-2">
                    <h4 className="text-lg font-bold text-slate-900 dark:text-slate-50">
                      Pomodoro Focus Timer
                    </h4>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      25 minutes of deep focus followed by a 5-minute break prevents mental fatigue.
                    </p>
                  </div>
                </div>
              )}
            </div>
            {blk.text && (
              <div className="px-6 py-3 text-center text-xs font-bold text-slate-600 dark:text-slate-300 border-t border-slate-200 dark:border-ink-600">
                {blk.text}
              </div>
            )}
          </div>
        );

      case "faq":
        return (
          <div
            key={blk.id || idx}
            className="my-8 p-6 sm:p-7 rounded-2xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs space-y-4"
          >
            <div className="flex items-center gap-2.5 text-xs font-bold text-disha-purple dark:text-disha-purple-light">
              <div className="w-7 h-7 rounded-lg bg-disha-purple/10 dark:bg-disha-purple/15 text-disha-purple dark:text-disha-purple-light flex items-center justify-center font-bold">
                ?
              </div>
              <span>Frequently Asked Questions (FAQ)</span>
            </div>
            <div className="space-y-3 pt-1">
              {(blk.faqs || []).map((faq, fIdx) => (
                <details
                  key={fIdx}
                  className="group bg-[#F8FAFC] dark:bg-ink-900 rounded-[20px] border border-slate-200 dark:border-ink-600 p-4 transition-[border-color,background-color,box-shadow]"
                >
                  <summary className="flex items-center justify-between font-semibold text-sm sm:text-base text-slate-900 dark:text-slate-50 cursor-pointer select-none font-hindi list-none gap-3">
                    <span className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-disha-purple/10 dark:bg-disha-purple/15 text-disha-purple dark:text-disha-purple-light text-xs flex items-center justify-center font-bold shrink-0">
                        Q
                      </span>
                      {faq.question}
                    </span>
                    <ChevronDown className="w-4 h-4 text-slate-600 group-open:rotate-180 transition-transform shrink-0" />
                  </summary>
                  <div className="mt-3 pt-3 border-t border-slate-200 dark:border-ink-600 text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-hindi leading-relaxed pl-7">
                    {faq.answer}
                  </div>
                </details>
              ))}
            </div>
          </div>
        );

      case "pdf_download": {
        const title = blk.pdfTitle || blk.text || "Download Official PDF Document";
        const url = blk.pdfUrl || "#";
        const badge = blk.pdfBadge || "Official PDF";
        const sizeInfo = blk.pdfFileSize || "PDF Document";
        const desc = blk.pdfDescription || "Click below to view or download the full document.";
        const btnText = blk.pdfButtonText || "Download PDF Now";

        return (
          <div
            key={blk.id || idx}
            className="my-8 p-5 sm:p-6 rounded-2xl bg-white dark:bg-ink-800 dark:from-ink-800 dark:via-ink-700/70 dark:to-ink-900 border border-slate-200 dark:border-ink-600 shadow-sm transition-ui hover:shadow-md"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-2xl bg-disha-purple/10 dark:bg-disha-purple/15 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0 border border-disha-purple/20 dark:border-disha-purple-light/25">
                  <FileDown className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap text-[12px] font-bold">
                    <span className="text-disha-purple dark:text-disha-purple-light font-bold">
                      {badge}
                    </span>
                    <span className="text-slate-200 dark:text-ink-600">·</span>
                    <span className=" text-slate-600 dark:text-slate-300 tabular-nums">
                      {sizeInfo}
                    </span>
                  </div>
                  <h4 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-50 font-hindi leading-snug">
                    {title}
                  </h4>
                  {desc && (
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-hindi leading-relaxed max-w-xl">
                      {desc}
                    </p>
                  )}
                </div>
              </div>
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                download={url.startsWith("data:") ? `${title.replace(/[^a-z0-9]/gi, "_")}.pdf` : undefined}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-disha-purple hover:bg-disha-purple-deep dark:bg-disha-purple dark:hover:bg-disha-purple-deep text-white font-semibold text-xs sm:text-sm border border-disha-purple-light/40 transition-ui duration-180 shadow-sm flex items-center justify-center gap-2 shrink-0 cursor-pointer text-center whitespace-nowrap active:scale-95 group"
              >
                <Download className="w-4 h-4 text-amber-700" />
                <span>{btnText}</span>
              </a>
            </div>
          </div>
        );
      }

      case "book_course": {
        const itemType = blk.itemType || "book";
        const title = blk.itemTitle || blk.text || "Recommended Book / Course";
        const subtitle = blk.itemSubtitle || blk.itemAuthor;
        const url = blk.itemUrl || "#";
        const price = blk.itemPrice;
        const originalPrice = blk.itemOriginalPrice;
        const badge = blk.itemBadge || (itemType === "book" ? "Recommended Book" : itemType === "course" ? "Featured Course" : "Study Material");
        const features = blk.itemFeatures || [];
        const btnText = blk.itemButtonText || (itemType === "book" ? "Buy Book / Order Now" : itemType === "course" ? "Enroll in Course" : "Explore Details");
        const imageUrl = blk.itemImageUrl;

        return (
          <div
            key={blk.id || idx}
            className="my-8 rounded-2xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-md overflow-hidden"
          >
            <div className="flex flex-col md:flex-row">
              {/* Product / Book Cover Thumbnail */}
              <div className="md:w-56 bg-slate-100 dark:bg-ink-700 shrink-0 relative overflow-hidden flex items-center justify-center p-4 border-b md:border-b-0 md:border-r border-slate-200 dark:border-ink-600">
                {imageUrl ? (
                  <img
                    src={imageUrl}
                    alt={title}
                    width={224}
                    height={240}
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="max-h-48 md:max-h-60 w-auto object-contain rounded-xl shadow-md transition-transform hover:scale-105 duration-300"
                    loading="lazy"
                  />
                ) : (
                  <div className="w-36 h-48 rounded-xl border border-disha-purple-light/40 text-white p-4 flex flex-col justify-between shadow-md bg-disha-purple">
                    <span className="text-[12px] font-bold text-amber-700">Disha PYQ</span>
                    <BookOpen className="w-8 h-8 text-disha-purple mx-auto" />
                    <span className="text-xs font-bold leading-snug line-clamp-2 text-center">{title}</span>
                  </div>
                )}
                <span className="absolute top-3 left-3 px-2 py-0.5 rounded-md text-[12px] font-bold bg-disha-purple text-white shadow-xs">
                  {badge}
                </span>
              </div>

              {/* Details & Features */}
              <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 text-[12px] font-bold text-disha-purple dark:text-disha-purple-light">
                      <GraduationCap className="w-3.5 h-3.5" />
                      {itemType === "book" ? "Book" : itemType === "course" ? "Online Course" : "Exam Prep Resource"}
                    </span>
                    {price && (
                      <div className="flex items-center gap-2 tabular-nums">
                        <span className="text-base sm:text-lg font-bold text-emerald-700 dark:text-emerald-400">
                          {price}
                        </span>
                        {originalPrice && (
                          <span className="text-xs line-through text-slate-600 dark:text-slate-300 font-medium">
                            {originalPrice}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50 leading-snug">
                    {title}
                  </h3>
                  {subtitle && (
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                      {subtitle}
                    </p>
                  )}

                  {features.length > 0 && (
                    <ul className="pt-2 space-y-1.5">
                      {features.map((feat, fIdx) => (
                        <li key={fIdx} className="flex items-center gap-2 text-xs sm:text-sm text-slate-900 dark:text-slate-50/90">
                          <CheckCircle2 className="w-3.5 h-3.5 text-disha-purple dark:text-disha-purple-light shrink-0" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="pt-2 flex items-center justify-between gap-3 flex-wrap">
                  <div className="text-[12px] text-slate-600 dark:text-slate-300 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Verified Recommendation by Disha PYQ Editorial</span>
                  </div>
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-disha-purple hover:bg-disha-purple-deep dark:bg-disha-purple dark:hover:bg-disha-purple-deep text-white font-semibold text-xs sm:text-sm border border-disha-purple-light/40 transition-ui duration-180 shadow-sm flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap active:scale-95 group"
                  >
                    <ShoppingBag className="w-4 h-4 text-amber-700" />
                    <span>{btnText}</span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-amber-700 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        );
      }

      case "divider":
        return <hr key={blk.id || idx} className="my-8 border-slate-200 dark:border-ink-600" />;

      default:
        return null;
    }
  };

  // Exam-specific practice destination so every CTA matches the article's exam intent.
  // Slug tokens win first (generic "Best App for RPSC RSSB" must not land on RAS);
  // title/category words are only a fallback for articles without an exam slug.
  const getExamPracticeTarget = (art: NewsArticle | null | undefined) => {
    const slug = (art?.slug || "").toLowerCase();
    const hay = `${art?.category || ""} ${art?.title || ""} ${art?.focusKeyword || ""} ${(art?.tags || []).join(" ")}`.toLowerCase();
    const slugHas = (w: string) => new RegExp(`(^|-)${w}(-|$)`).test(slug);
    if (slugHas("ras")) return { href: "/exam/ras", short: "RAS", practiceLabel: "RAS PYQs" };
    if (slugHas("reet") && (slug.includes("level-1") || slug.includes("l1"))) return { href: "/exam/reet/level-1", short: "REET L1", practiceLabel: "REET Level 1 PYQs" };
    if (slugHas("reet") && (slug.includes("level-2") || slug.includes("l2"))) return { href: "/exam/reet/level-2", short: "REET L2", practiceLabel: "REET Level 2 PYQs" };
    if (slugHas("reet")) return { href: "/exam/reet", short: "REET", practiceLabel: "REET PYQs" };
    if (slugHas("cet") && slug.includes("12th")) return { href: "/exam/cet/12th", short: "CET 12th", practiceLabel: "CET 12th Level PYQs" };
    if (slugHas("cet") && slug.includes("graduate")) return { href: "/exam/cet/graduate", short: "CET Grad", practiceLabel: "CET Graduate PYQs" };
    if (slugHas("cet")) return { href: "/exam/cet", short: "CET", practiceLabel: "CET PYQs" };
    if (slugHas("patwar") || slugHas("patwari")) return { href: "/exam/patwar", short: "Patwar", practiceLabel: "Patwar PYQs" };
    if (slugHas("vdo")) return { href: "/exam/vdo", short: "VDO", practiceLabel: "RSSB VDO PYQs" };
    if (slug.includes("1st-grade")) return { href: "/exam/1st-grade-teacher", short: "1st Grade", practiceLabel: "1st Grade Teacher PYQs" };
    if (slug.includes("2nd-grade")) return { href: "/exam/2nd-grade-teacher", short: "2nd Grade", practiceLabel: "2nd Grade Teacher PYQs" };
    if (slugHas("ldc") || slug.includes("high-court")) return { href: "/exam/high-court-ldc", short: "LDC", practiceLabel: "High Court & RSSB LDC PYQs" };
    if (slugHas("police") && slugHas("si")) return { href: "/exam/rajasthan-police", short: "Police SI", practiceLabel: "Rajasthan Police SI PYQs" };
    if (slugHas("police") || slugHas("constable")) return { href: "/exam/rajasthan-police", short: "Police", practiceLabel: "Police PYQs" };
    if (slugHas("ssc")) return { href: "/exam/ssc", short: "SSC", practiceLabel: "SSC CGL/CHSL/GD PYQs" };
    if (slugHas("upsc")) return { href: "/exam/upsc", short: "UPSC", practiceLabel: "UPSC Prelims GS PYQs" };
    if (slugHas("computer") || slugHas("rscit")) return { href: "/topics", short: "Computer", practiceLabel: "Computer MCQs" };
    if (/\bssc\b/.test(hay)) return { href: "/exam/ssc", short: "SSC", practiceLabel: "SSC PYQs" };
    if (/\bupsc\b/.test(hay)) return { href: "/exam/upsc", short: "UPSC", practiceLabel: "UPSC Prelims GS PYQs" };
    if (/\bras\b/.test(hay)) return { href: "/exam/ras", short: "RAS", practiceLabel: "RAS PYQs" };
    if (/\breet\b/.test(hay)) return { href: "/exam/reet", short: "REET", practiceLabel: "REET PYQs" };
    if (/\bcet\b/.test(hay)) return { href: "/exam/cet", short: "CET", practiceLabel: "CET PYQs" };
    return { href: "/pyq-vault", short: "Exam", practiceLabel: "PYQ Practice" };
  };

  // One-time scroll reveal for decorative article sections (never for body text/SEO content).
  // Reduced-motion / low-end devices degrade to opacity-only via motionGate + MotionConfig.
  const Reveal: React.FC<{ children: React.ReactNode; className?: string; delay?: number }> = ({ children, className, delay = 0 }) => {
    const rich = motionGate.shouldAnimateRich();
    return (
      <motion.div
        className={className}
        initial={{ opacity: 0, y: rich ? 12 : 0 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-40px" }}
        transition={{ duration: 0.3, delay, ease: [0.22, 1, 0.36, 1] }}
      >
        {children}
      </motion.div>
    );
  };

  const renderCtaCard = (key: string | number, customTitle?: string, placement: "inline" | "end" = "inline") => {
    const target = getExamPracticeTarget(activeArticle);
    const isEnd = placement === "end";
    return (
      <div
        key={key}
        className="my-6 sm:my-8 p-5 sm:p-6 rounded-2xl bg-disha-purple text-white border border-disha-purple-deep/40 shadow-sm"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-6">
          <div className="space-y-2.5 text-left min-w-0">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 text-[12px] font-semibold text-white">
              <span>Free Practice · Disha PYQ</span>
            </div>
            <h3 className="text-base sm:text-xl font-bold text-white tracking-tight leading-snug">
              {customTitle || `${target.practiceLabel} aur Live Mock Tests`}
            </h3>
            <p className="text-xs sm:text-sm text-white/85 max-w-xl leading-relaxed">
              Topic-wise previous year questions, official 5th-option OMR timer, negative marking &amp; instant Hindi/English explanations.
            </p>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] font-bold text-white/90">
              <span className="inline-flex items-center gap-1"><Check className="w-3.5 h-3.5" /> Bina login shuru karein</span>
              <span className="inline-flex items-center gap-1"><Check className="w-3.5 h-3.5" /> Hindi + English explanations</span>
              <span className="inline-flex items-center gap-1"><Check className="w-3.5 h-3.5" /> 5th-Option OMR timer</span>
            </div>
            {isEnd && !isAuthenticated && (
              <p className="text-xs text-white/80">
                Progress save karke rank track karne ke liye{" "}
                <button type="button" onClick={onOpenLogin} className="font-semibold underline underline-offset-2 cursor-pointer">
                  login karein
                </button>
              </p>
            )}
          </div>
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 shrink-0 w-full lg:w-auto">
            <a
              href={target.href}
              data-cta={isEnd ? "article-end-practice" : "article-inline-practice"}
              onClick={(e) => {
                e.preventDefault();
                handleInternalLinkClick(target.href);
              }}
              className="min-h-[48px] px-4 sm:px-5 py-2.5 bg-white hover:bg-slate-50 text-slate-900 font-semibold rounded-xl text-xs sm:text-sm transition-ui active:scale-95 cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <span>Practice {target.short} PYQs</span>
              <span className="text-disha-purple group-hover:translate-x-0.5 transition-transform">→</span>
            </a>
            <a
              href="/live-tests"
              data-cta={isEnd ? "article-end-live-test" : "article-inline-live-test"}
              onClick={(e) => {
                e.preventDefault();
                handleInternalLinkClick("/live-tests");
              }}
              className="min-h-[48px] px-4 sm:px-5 py-2.5 bg-white/10 hover:bg-white/20 text-white font-bold rounded-xl text-xs sm:text-sm transition-ui border border-white/30 active:scale-95 cursor-pointer flex items-center justify-center whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              Live Tests
            </a>
          </div>
        </div>
      </div>
    );
  };

  function ArrowRightIcon({ className }: { className?: string }) {
    return (
      <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M14 5l7 7m0 0l-7 7m7-7H3" />
      </svg>
    );
  }

  // ─────────────────────────────────────────────────────────────
  // 1. PUBLIC ARTICLE DETAIL VIEW (/news/:slug)
  // ─────────────────────────────────────────────────────────────
  if (selectedSlug) {
    if (singleLoading) {
      return (
        <div className="min-h-full bg-slate-50 dark:bg-ink-900" aria-busy="true" aria-label="Loading article">
          <div className="h-[52px] border-b border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-900" />
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-6 sm:py-8">
            <div className="max-w-[720px]">
              <div className="h-3 w-44 rounded-full bg-slate-200 dark:bg-ink-700 animate-pulse" />
              <div className="mt-5 space-y-3">
                <div className="h-8 w-11/12 rounded-lg bg-slate-200 dark:bg-ink-700 animate-pulse" />
                <div className="h-8 w-3/4 rounded-lg bg-slate-200 dark:bg-ink-700 animate-pulse" />
                <div className="h-8 w-2/3 rounded-lg bg-slate-200 dark:bg-ink-700 animate-pulse" />
              </div>
              <div className="mt-4 h-4 w-2/3 rounded-full bg-slate-200 dark:bg-ink-700 animate-pulse" />
              <div className="mt-6 flex items-center gap-3">
                <div className="h-10 w-10 shrink-0 rounded-full bg-slate-200 dark:bg-ink-700 animate-pulse" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-40 rounded-full bg-slate-200 dark:bg-ink-700 animate-pulse" />
                  <div className="h-3 w-56 rounded-full bg-slate-200 dark:bg-ink-700 animate-pulse" />
                </div>
              </div>
            </div>
            <div className="mt-8 aspect-[16/9] w-full max-w-[720px] rounded-2xl bg-slate-200 dark:bg-ink-700 animate-pulse" />
            <div className="mt-8 max-w-[720px] space-y-3">
              {[100, 92, 96, 84, 95, 60].map((w, i) => (
                <div
                  key={i}
                  className="h-4 rounded-full bg-slate-200 dark:bg-ink-700 animate-pulse"
                  style={{ width: `${w}%` }}
                />
              ))}
            </div>
          </div>
        </div>
      );
    }

    if (!activeArticle) {
      return (
        <div className="min-h-screen bg-[#F8FAFC] dark:bg-ink-900 flex flex-col items-center justify-center p-6 text-center">
          <div className="max-w-md w-full bg-white dark:bg-ink-800 rounded-3xl p-8 border border-slate-200 dark:border-ink-600 shadow-xl space-y-4">
            <div className="w-16 h-16 bg-red-100 dark:bg-red-950/50 text-red-600 rounded-2xl flex items-center justify-center mx-auto">
              <AlertCircle className="w-8 h-8" />
            </div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50">Article Not Found</h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              This article is unavailable or has been removed. Please browse the main news archive.
            </p>
            <div className="pt-2">
              <button
                onClick={handleBackToList}
                className="w-full py-3.5 bg-disha-purple hover:bg-disha-purple-deep dark:bg-disha-purple dark:hover:bg-disha-purple-deep text-white font-bold rounded-2xl text-sm transition-[background-color,transform,box-shadow] shadow-md active:scale-95 cursor-pointer"
              >
                Back to Exam News &amp; Guides
              </button>
            </div>
          </div>
        </div>
      );
    }

    const publishedFormatted = new Date(
      activeArticle.publishedAt || activeArticle.createdAt
    ).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
    const updatedFormatted = activeArticle.updatedAt
      ? new Date(activeArticle.updatedAt).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        })
      : null;
    const examTarget = getExamPracticeTarget(activeArticle);

    return (
      <article className="min-h-full bg-slate-50 dark:bg-ink-900 text-slate-900 dark:text-slate-50 selection:bg-disha-purple selection:text-white overflow-x-hidden">
        {/* Institutional Sticky Top Bar + Reading Progress */}
        <header className="sticky top-0 md:top-14 z-40 bg-white/95 dark:bg-ink-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-ink-600">
          <div className="h-[3px] bg-slate-100 dark:bg-ink-700 w-full overflow-hidden">
            <motion.div
              className="h-full w-full origin-left bg-disha-purple dark:bg-disha-purple-light"
              style={{ scaleX: progressSpring }}
            />
          </div>

          <div className="px-3 sm:px-4 h-[52px] max-w-6xl mx-auto flex items-center justify-between gap-2 sm:gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <button
                onClick={handleBackToList}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100/80 dark:bg-ink-700 hover:bg-slate-200/70 dark:hover:bg-ink-600 transition-ui cursor-pointer group shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-disha-purple dark:text-disha-purple-light group-hover:-translate-x-0.5 transition-transform" />
                <span>Exam News</span>
              </button>
              <nav aria-label="Article category" className="hidden md:flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 min-w-0">
                <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                <span className="font-semibold text-disha-purple dark:text-disha-purple-light truncate">{activeArticle.category}</span>
              </nav>
            </div>

            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              {/* Reader font-size Aa popover (keeps the 52px header slim on mobile) */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setFontMenuOpen((v) => !v)}
                  aria-haspopup="menu"
                  aria-expanded={fontMenuOpen}
                  aria-label="Text size options"
                  title="Text size"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-ink-700 text-slate-700 dark:text-slate-200 transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                >
                  <span
                    className="text-[15px] font-semibold leading-none"
                    style={{ fontFamily: ARTICLE_DISPLAY_FONT }}
                  >
                    Aa
                  </span>
                </button>
                <AnimatePresence>
                  {fontMenuOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-10 cursor-default"
                        onClick={() => setFontMenuOpen(false)}
                        aria-hidden="true"
                      />
                      <motion.div
                        role="menu"
                        aria-label="Reader options"
                        variants={popIn}
                        initial="hidden"
                        animate="show"
                        exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.12 } }}
                        className="absolute right-0 top-[calc(100%+8px)] z-20 w-60 rounded-2xl border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 p-3 shadow-pop origin-top-right"
                      >
                        <p className="px-1 text-[12px] font-bold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">
                          Text size
                        </p>
                        <div className="mt-2 flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-ink-700 p-0.5 border border-slate-200/70 dark:border-ink-600">
                          {(["sm", "md", "lg"] as const).map((sz, i) => (
                            <button
                              key={sz}
                              type="button"
                              role="menuitemradio"
                              aria-checked={fontScale === sz}
                              onClick={() => {
                                setFontScale(sz);
                                setFontMenuOpen(false);
                              }}
                              className={`min-h-[44px] flex-1 px-2 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
 fontScale === sz
 ? "bg-white dark:bg-disha-purple text-disha-purple dark:text-white shadow-xs"
 : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
 }`}
                              title={`Text size: ${sz.toUpperCase()}`}
                              aria-label={`Text size ${sz.toUpperCase()}`}
                            >
                              {i === 0 ? "A-" : i === 1 ? "A" : "A+"}
                            </button>
                          ))}
                        </div>
                        <div className="mt-2 border-t border-slate-200 dark:border-ink-600 pt-2">
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              handleCopyArticleLink(activeArticle);
                              setFontMenuOpen(false);
                            }}
                            className="flex min-h-[44px] w-full items-center gap-2 rounded-xl px-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-ink-700 transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                          >
                            {copiedLink ? <Check className="w-4 h-4 text-emerald-700" /> : <Tag className="w-4 h-4 text-slate-500 dark:text-slate-400" />}
                            <span>{copiedLink ? "Link copied" : "Copy article link"}</span>
                          </button>
                        </div>
                      </motion.div>
                    </>
                  )}
                </AnimatePresence>
              </div>

              {isAdmin && onNavigateAdminNews && (
                <button
                  onClick={onNavigateAdminNews}
                  className="min-h-[44px] px-3 py-2 bg-disha-purple/10 hover:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light rounded-xl text-xs font-bold transition-ui flex items-center gap-1.5 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                  title="Edit article in Admin panel"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Edit</span>
                </button>
              )}

              <button
                onClick={toggleDarkMode}
                className="w-11 h-11 rounded-xl hover:bg-slate-100 dark:hover:bg-ink-700 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer flex items-center justify-center shrink-0"
                title="Toggle Theme"
                aria-label="Toggle Theme"
              >
                {isDarkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
              </button>

              <button
                onClick={() => handleNativeOrModalShare(activeArticle)}
                className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] px-3 py-2 rounded-xl bg-slate-100 dark:bg-ink-700 hover:bg-slate-200/80 dark:hover:bg-ink-600 text-slate-700 dark:text-slate-200 transition-ui cursor-pointer text-xs gap-1.5 font-bold whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                title="Share article"
                aria-label="Share article"
              >
                <Share2 className="w-3.5 h-3.5 text-disha-purple dark:text-disha-purple-light" />
                <span className="hidden sm:inline">Share</span>
              </button>

              {!isAuthenticated && (
                <button
                  onClick={onOpenLogin}
                  className="hidden sm:flex min-h-[44px] px-3.5 py-2 bg-disha-purple hover:bg-disha-purple-deep text-white rounded-xl text-xs font-bold transition-ui items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Login</span>
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Mobile Sticky Section-Jump Pill Bar */}
        <ArticleSectionBar
          items={tableOfContents}
          activeId={activeSectionId}
          onSelect={(id) => {
            const el = document.getElementById(id);
            if (el) {
              el.scrollIntoView({ behavior: "smooth", block: "start" });
              setActiveSectionId(id);
            }
          }}
        />

        {/* Institutional Editorial Masthead Banner */}
        <section className="bg-white dark:bg-ink-900 border-b border-slate-200/80 dark:border-ink-600">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 py-5 sm:py-8">
          <motion.div variants={staggerContainer} initial="hidden" animate="show" className="max-w-[720px]">
            <motion.nav variants={staggerItem} aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 min-w-0">
              <button type="button" onClick={onNavigateHome} className="font-semibold hover:text-disha-purple dark:hover:text-disha-purple-light transition-colors cursor-pointer shrink-0">
                Home
              </button>
              <ChevronRight className="w-3.5 h-3.5 shrink-0" />
              <button type="button" onClick={handleBackToList} className="font-semibold hover:text-disha-purple dark:hover:text-disha-purple-light transition-colors cursor-pointer shrink-0">
                Exam News
              </button>
              <ChevronRight className="w-3.5 h-3.5 shrink-0" />
              <span className="font-bold text-disha-purple dark:text-disha-purple-light truncate">{activeArticle.category}</span>
            </motion.nav>

            <motion.div variants={staggerItem} className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400 font-semibold">
              <span className="inline-flex items-center gap-1 whitespace-nowrap text-emerald-700 dark:text-emerald-300 font-bold">
                <ShieldCheck className="w-3.5 h-3.5" />
                Verified Research
              </span>
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                <Clock className="w-3.5 h-3.5" />
                {getReadingTime(activeArticle.content)}
              </span>
              <span className="whitespace-nowrap tabular-nums">· {publishedFormatted}</span>
            </motion.div>

            <motion.h1
              variants={staggerItem}
              style={{ fontFamily: ARTICLE_DISPLAY_FONT }}
              className="mt-4 text-[clamp(1.65rem,5.2vw,2.375rem)] font-semibold text-slate-900 dark:text-slate-50 leading-[1.3] tracking-[-0.015em] break-words [overflow-wrap:anywhere] [text-wrap:balance]"
            >
              {getDisplayArticleTitle(activeArticle)}
            </motion.h1>

            {activeArticle.excerpt && (
              <motion.p variants={staggerItem} className="mt-3 text-[15px] sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-prose font-hindi break-words [overflow-wrap:anywhere]">
                {activeArticle.excerpt}
              </motion.p>
            )}

            {/* Author Row */}
            <motion.div variants={staggerItem} className="mt-5 flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200 dark:border-ink-600">
              <div className="flex items-center gap-3 min-w-0">
                {activeArticle.authorPhotoUrl ? (
                  <img
                    src={activeArticle.authorPhotoUrl}
                    alt={activeArticle.authorName || "DishaPYQ Author"}
                    width={40}
                    height={40}
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-full object-cover shrink-0 ring-2 ring-disha-purple/20"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full text-white flex items-center justify-center font-bold text-sm shrink-0 shadow-xs bg-disha-purple">
                    {activeArticle.authorName ? activeArticle.authorName[0] : "D"}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="font-bold text-slate-900 dark:text-slate-100 text-xs sm:text-sm truncate">
                    {activeArticle.authorName || "DishaPYQ Academic Research"}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {updatedFormatted && updatedFormatted !== publishedFormatted
                      ? `Updated ${updatedFormatted}`
                      : "RPSC & RSSB Exam Research Desk"}
                  </p>
                </div>
              </div>

              <span className="hidden md:inline text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                {updatedFormatted && updatedFormatted !== publishedFormatted ? `Updated ${updatedFormatted}` : publishedFormatted}
              </span>
            </motion.div>
          </motion.div>
          </div>
        </section>

        {/* Main Content Area */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          className="max-w-6xl mx-auto px-3 sm:px-6 pt-5 sm:pt-8 space-y-5 sm:space-y-6"
        >
          {/* Featured Cover Image */}
          {activeArticle.coverImageUrl &&
            !activeArticle.coverImageUrl.includes("unsplash.com/photo-1599839575945") && (
              <motion.figure
                initial={{ opacity: 0, scale: 0.985 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                className="mx-auto w-full max-w-[720px] lg:mx-0"
              >
                <div className="w-full aspect-[16/9] rounded-2xl overflow-hidden bg-slate-100 dark:bg-ink-800 border border-slate-200/80 dark:border-ink-600 shadow-xs">
                  <img
                    src={activeArticle.coverImageUrl}
                    alt={activeArticle.title}
                    width={1200}
                    height={675}
                    loading="eager"
                    fetchPriority="high"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover cursor-zoom-in"
                    onClick={() =>
                      setZoomedImage({
                        url: activeArticle.coverImageUrl || "",
                        alt: activeArticle.title,
                      })
                    }
                  />
                </div>
              </motion.figure>
            )}

          {/* Immediate practice strip — exam-specific conversion right after the cover */}
          <Reveal className="mx-auto w-full max-w-[720px] lg:mx-0">
          <section aria-label="Start practice" className="rounded-[20px] border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 p-4 sm:p-5 shadow-xs">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-semibold uppercase tracking-wider text-disha-purple-deep dark:text-disha-purple-light">Free Practice · Hindi + English</p>
                <h3 className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-50 leading-snug">{examTarget.practiceLabel} abhi practice karein</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  Topic-wise previous year questions, instant explanations aur 5th-Option OMR timer — bina login shuru karein.
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <a
                  href={examTarget.href}
                  data-cta="article-top-practice"
                  onClick={(e) => {
                    e.preventDefault();
                    handleInternalLinkClick(examTarget.href);
                  }}
                  className="inline-flex min-h-[48px] flex-1 sm:flex-none items-center justify-center gap-1.5 rounded-xl bg-disha-purple px-5 py-2.5 text-sm font-semibold text-white hover:bg-disha-purple-deep transition-ui active:scale-95 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                >
                  Practice {examTarget.short} PYQs
                  <ArrowRight className="w-4 h-4" />
                </a>
                <a
                  href="/live-tests"
                  data-cta="article-top-live-test"
                  onClick={(e) => {
                    e.preventDefault();
                    handleInternalLinkClick("/live-tests");
                  }}
                  className="hidden sm:inline-flex min-h-[48px] items-center justify-center rounded-xl border border-slate-300 dark:border-ink-600 bg-white dark:bg-ink-800 px-4 py-2.5 text-sm font-bold text-disha-purple-deep dark:text-disha-purple-light hover:border-disha-purple transition-ui active:scale-95 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                >
                  Live Tests
                </a>
              </div>
            </div>
          </section>
          </Reveal>

          {/* Exam Quick Facts Snapshot (auto-derived from overview table, zero schema change) */}
          <ArticleQuickFacts
            facts={extractQuickFacts(activeArticle.content, effectiveBlocks)}
            examShort={examTarget.short !== "Exam" ? examTarget.short : undefined}
          />

          {/* Mobile Quick-Jump ToC (above article body on mobile) */}
          {tableOfContents.length > 0 && (
            <div className="lg:hidden px-4 py-2 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600">
              <button
                onClick={() => setTocOpen(!tocOpen)}
                className="w-full min-h-[44px] flex items-center justify-between text-xs font-bold text-slate-900 dark:text-slate-50 cursor-pointer select-none"
              >
                <span className="flex items-center gap-2">
                  <List className="w-4 h-4 text-disha-purple dark:text-disha-purple-light" />
                  <span>In This Study Guide ({tableOfContents.length})</span>
                </span>
                {tocOpen ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
              </button>
              {tocOpen && (
                <nav className="mt-2 pt-2 pb-2 border-t border-slate-200 dark:border-ink-600 space-y-1 max-h-60 overflow-y-auto">
                  {tableOfContents.map((item) => (
                    <a
                      key={item.id}
                      href={`#${item.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        const el = document.getElementById(item.id);
                        if (el) {
                          el.scrollIntoView({ behavior: "smooth", block: "start" });
                          setActiveSectionId(item.id);
                        }
                      }}
                      className={`min-h-[44px] flex items-center gap-2 text-xs rounded-xl px-2.5 py-2 leading-snug ${
 item.level === 3 ? "pl-5" : "font-bold"
 } text-slate-700 dark:text-slate-200 hover:bg-disha-purple/10`}
                    >
                      <span className="tabular-nums font-bold shrink-0 text-disha-purple dark:text-disha-purple-light">{item.numbering}</span>
                      <span className="truncate">{item.text}</span>
                    </a>
                  ))}
                </nav>
              )}
            </div>
          )}

          {/* 12-Column Academic Layout: Article Body + Sticky Sidebar */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
            {/* Article Body Content */}
            <div
              className={`${
 tableOfContents.length > 0 ? "lg:col-span-8" : "lg:col-span-12 max-w-[720px] mx-auto"
 } w-full min-w-0 space-y-6`}
            >
              <div
                className={`bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 p-4 sm:p-6 lg:p-8 shadow-xs ${
 fontScale === "sm"
 ? "[&_p]:text-[14.5px] sm:[&_p]:text-[15px] [&_li]:text-[14.5px] sm:[&_li]:text-[15px]"
 : fontScale === "lg"
 ? "[&_p]:text-[17.5px] sm:[&_p]:text-[18.5px] [&_li]:text-[17px] sm:[&_li]:text-[18px]"
 : ""
 }`}
              >
                {activeArticle.content && activeArticle.content.trim() && /<[a-z][\s\S]*>/i.test(activeArticle.content) ? (
                  <RawHtmlArticleViewer
                    htmlContent={activeArticle.content}
                    fontScale={fontScale}
                    onPracticeClick={handleInternalLinkClick}
                    midArticleSlot={
                      <ArticlePlayStoreCard
                        examShort={examTarget.short}
                        examLabel={examTarget.practiceLabel}
                        practiceHref={examTarget.href}
                        articleSlug={activeArticle.slug}
                        placement="mid"
                        onPracticeClick={handleInternalLinkClick}
                      />
                    }
                  />
                ) : effectiveBlocks && effectiveBlocks.length > 0 ? (
                  <div className="space-y-4">
                    {(() => {
                      const midIdx = effectiveBlocks.length >= 4
                        ? Math.floor(effectiveBlocks.length * 0.45)
                        : -1;
                      return effectiveBlocks.map((blk, idx) => {
                        if (idx === 0 && blk.type === "heading" && blk.level === 1) return null;
                        return (
                          <React.Fragment key={blk.id || idx}>
                            {renderBlock(blk, idx)}
                            {idx === midIdx && (
                              <ArticlePlayStoreCard
                                examShort={examTarget.short}
                                examLabel={examTarget.practiceLabel}
                                practiceHref={examTarget.href}
                                articleSlug={activeArticle.slug}
                                placement="mid"
                                onPracticeClick={handleInternalLinkClick}
                              />
                            )}
                          </React.Fragment>
                        );
                      });
                    })()}
                  </div>
                ) : (
                  <div className="space-y-4 break-words">
                    <GfmMarkdown
                      content={injectInternalLinks(
                        (activeArticle.content || "").replace(/^\s*#\s+[^\n]+\n+/, "")
                      )}
                      onLinkClick={handleInternalLinkClick}
                    />
                    <ArticlePlayStoreCard
                      examShort={examTarget.short}
                      examLabel={examTarget.practiceLabel}
                      practiceHref={examTarget.href}
                      articleSlug={activeArticle.slug}
                      placement="mid"
                      onPracticeClick={handleInternalLinkClick}
                    />
                  </div>
                )}
              </div>

              {/* Frequently Asked Questions (FAQ) Accordion (if not already included as a block or in raw HTML) */}
              {(() => {
                const hasFaqBlock = effectiveBlocks.some((b) => b.type === "faq");
                const hasHtmlFaq = !!(activeArticle.content && /faq|अक्सर पूछे|सवाल-जवाब|प्रश्न-उत्तर|प्रश्नोत्तर/i.test(activeArticle.content));
                const faqsToRender = !hasFaqBlock && !hasHtmlFaq && activeArticle.faqs && activeArticle.faqs.length > 0 ? activeArticle.faqs : [];
                if (faqsToRender.length === 0) return null;

                return (
                  <section className="mt-10 pt-8 border-t border-slate-200 dark:border-ink-600 space-y-4">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/15 text-disha-purple dark:text-disha-purple-light flex items-center justify-center font-semibold text-base shrink-0">
                        ?
                      </div>
                      <div>
                        <h3 className="text-lg font-bold text-slate-900 dark:text-slate-50">
                          Frequently Asked Questions (FAQ)
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-300 font-bold">
                          Expert answers to common queries
                        </p>
                      </div>
                    </div>

                    <div className="space-y-3 pt-2">
                      {faqsToRender.map((faq, idx) => (
                        <details
                          key={idx}
                          className="group bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 p-4 transition-[border-color,background-color,box-shadow]"
                        >
                          <summary className="min-h-[44px] flex items-center justify-between font-semibold text-sm sm:text-base text-slate-900 dark:text-slate-50 cursor-pointer select-none list-none gap-3">
                            <span className="flex items-center gap-2.5">
                              <span className="w-6 h-6 rounded-full bg-disha-purple/10 dark:bg-disha-purple/15 text-disha-purple dark:text-disha-purple-light text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                                {idx + 1}
                              </span>
                              <span>{faq.question}</span>
                            </span>
                            <ChevronDown className="w-4 h-4 text-slate-600 group-open:rotate-180 transition-transform duration-200 shrink-0 ml-2" />
                          </summary>
                          <div className="mt-3 pt-3 border-t border-slate-200 dark:border-ink-600 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed pl-7 break-words">
                            {renderFormattedTextWithLinks(faq.answer)}
                          </div>
                        </details>
                      ))}
                    </div>
                  </section>
                );
              })()}

              {/* Quiet share strip */}
              <section
                aria-label="Share this article"
                className="mt-8 flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 px-4 py-3"
              >
                <p className="mr-auto text-xs font-bold text-slate-900 dark:text-slate-50">
                  Ye guide kaam ki lagi?{" "}
                  <span className="font-semibold text-slate-500 dark:text-slate-400">Doston ke saath share karein</span>
                </p>
                <button
                  type="button"
                  data-cta="article-share-whatsapp"
                  onClick={() => handleShareWhatsApp(activeArticle)}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl border border-emerald-600 text-emerald-700 dark:text-emerald-300 text-xs font-bold transition-ui hover:bg-emerald-600 hover:text-white active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                >
                  <Send className="w-4 h-4" />
                  <span>WhatsApp</span>
                </button>
                <button
                  type="button"
                  data-cta="article-share-copy"
                  onClick={() => handleCopyArticleLink(activeArticle)}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-ink-600 text-slate-700 dark:text-slate-200 text-xs font-bold transition-ui hover:border-disha-purple hover:text-disha-purple-deep dark:hover:text-disha-purple-light active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                >
                  {copiedLink ? <Check className="w-4 h-4 text-emerald-600" /> : <Tag className="w-4 h-4" />}
                  <span>{copiedLink ? "Copied" : "Copy link"}</span>
                </button>
                <button
                  type="button"
                  data-cta="article-share-native"
                  onClick={() => handleNativeOrModalShare(activeArticle)}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl bg-disha-purple/10 dark:bg-disha-purple-light/15 text-disha-purple-deep dark:text-disha-purple-light text-xs font-bold transition-ui hover:bg-disha-purple/20 active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Share</span>
                </button>
              </section>

              {/* Final conversion card */}
              <Reveal>
              <div id="article-end-cta">
                {renderCtaCard("end-cta", undefined, "end")}
              </div>
              </Reveal>

              {/* Practice hubs — three flat cards, exam links as a quiet text row */}
              <Reveal className="mt-8">
              <section aria-label="Related Exam Practice Links" className="space-y-3">
                <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50">
                  Practice Hubs
                </h3>
                <div className="grid sm:grid-cols-3 gap-3">
                  {[
                    { href: examTarget.href, title: examTarget.practiceLabel, desc: "Previous year papers with answers", Icon: BookOpen, cta: "article-hub-pyq" },
                    { href: "/live-tests", title: "Live OMR Tests", desc: "Timed tests · 5th-Option (E) pattern", Icon: Clock, cta: "article-hub-live-test" },
                    { href: "/test-series", title: "Exam Test Series", desc: "Full syllabus mock test series", Icon: Award, cta: "article-hub-test-series" },
                  ].map((item) => (
                    <a
                      key={item.href + item.title}
                      href={item.href}
                      data-cta={item.cta}
                      onClick={(e) => {
                        e.preventDefault();
                        handleInternalLinkClick(item.href);
                      }}
                      className="group flex items-start gap-3 rounded-2xl border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 p-4 transition-ui hover:border-disha-purple/60 dark:hover:border-disha-purple-light/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-disha-purple/10 dark:bg-disha-purple-light/15 text-disha-purple dark:text-disha-purple-light">
                        <item.Icon className="w-5 h-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-slate-900 dark:text-slate-50 group-hover:text-disha-purple-deep dark:group-hover:text-disha-purple-light transition-colors">{item.title}</span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-slate-500 dark:text-slate-400">{item.desc}</span>
                      </span>
                      <ArrowRight className="mt-1 w-4 h-4 shrink-0 text-slate-400 group-hover:text-disha-purple group-hover:translate-x-0.5 transition-transform" />
                    </a>
                  ))}
                </div>
                <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-semibold">More exams:</span>
                  {[
                    { href: "/exam/ras", label: "RPSC RAS" },
                    { href: "/exam/reet", label: "REET 1 & 2" },
                    { href: "/exam/cet", label: "Rajasthan CET" },
                    { href: "/exam/patwar", label: "Patwar" },
                    { href: "/topics", label: "Topic-wise MCQs" },
                  ].map((item, idx, arr) => (
                    <span key={item.href} className="inline-flex items-center gap-1.5">
                      <a
                        href={item.href}
                        onClick={(e) => {
                          e.preventDefault();
                          handleInternalLinkClick(item.href);
                        }}
                        className="font-bold text-disha-purple-deep dark:text-disha-purple-light underline underline-offset-2 hover:text-disha-purple transition-colors"
                      >
                        {item.label}
                      </a>
                      {idx < arr.length - 1 && <span aria-hidden="true">·</span>}
                    </span>
                  ))}
                </p>
              </section>
              </Reveal>

              {/* Related Articles / Related Section */}
              {relatedArticles.length > 0 && (
                <Reveal className="mt-10">
                <section className="pt-8 border-t border-slate-200 dark:border-ink-600 space-y-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/15 text-disha-purple dark:text-disha-purple-light flex items-center justify-center font-semibold shrink-0">
                        <BookOpen className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="text-lg font-bold text-slate-900 dark:text-slate-50 leading-tight">
                          Related Articles &amp; Guides
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          Recommended articles and strategy guides for exam preparation
                        </p>
                      </div>
                    </div>
                    <span className="hidden sm:inline-block text-xs font-bold text-disha-purple dark:text-disha-purple-light">
                      Disha PYQ · Editor's Pick
                    </span>
                  </div>

                  <motion.div variants={staggerContainer} initial="hidden" whileInView="show" viewport={{ once: true, margin: "-40px" }} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {relatedArticles.map((relArt, relIdx) => (
                      <motion.a
                        variants={staggerItemCapped}
                        custom={relIdx}
                        key={relArt.id}
                        href={`/news/${encodeURIComponent(relArt.slug)}`}
                        onClick={(e) => {
                          e.preventDefault();
                          handleSelectArticle(relArt.slug);
                        }}
                        className="p-4 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 hover:border-disha-purple/50 dark:hover:border-disha-purple-light/50 hover:shadow-card transition-ui cursor-pointer flex flex-col justify-between space-y-3 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                      >
                        <div className="space-y-2">
                          {relArt.coverImageUrl ? (
                            <div className="w-full aspect-[16/9] rounded-xl overflow-hidden bg-slate-100 dark:bg-ink-700">
                              <img
                                src={relArt.coverImageUrl}
                                alt={relArt.title}
                                width={640}
                                height={360}
                                decoding="async"
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-300"
                                loading="lazy"
                              />
                            </div>
                          ) : null}

                          <div className="flex items-center gap-2 text-xs font-bold text-disha-purple dark:text-disha-purple-light tabular-nums">
                            <span>{relArt.category}</span>
                            <span className="text-slate-300 dark:text-ink-600">·</span>
                            <span className="text-slate-600 dark:text-slate-300">{getReadingTime(relArt.content)}</span>
                          </div>

                          <h4 className="text-sm font-bold text-slate-900 dark:text-slate-50 line-clamp-2 leading-snug group-hover:text-disha-purple dark:group-hover:text-disha-purple-light transition-colors">
                            {relArt.title}
                          </h4>

                          <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                            {relArt.excerpt}
                          </p>
                        </div>

                        <div className="flex items-center justify-between pt-2 border-t border-slate-200/60 dark:border-ink-600 text-xs tabular-nums">
                          <span className="text-slate-600 dark:text-slate-300 font-bold">
                            {new Date(relArt.publishedAt || relArt.createdAt).toLocaleDateString("en-US", {
                              month: "short",
                              day: "numeric",
                            })}
                          </span>
                          <span className="font-semibold text-disha-purple dark:text-disha-purple-light flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                            <span className="sr-only">Read article: </span>
                            <ArrowRight className="w-4 h-4" aria-hidden="true" />
                          </span>
                        </div>
                      </motion.a>
                    ))}
                  </motion.div>
                </section>
                </Reveal>
              )}

              {/* Author Info Box Card */}
              <Reveal>
              <div className="mt-8 p-4 rounded-2xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 flex items-center gap-4 shadow-xs">
                {activeArticle.authorPhotoUrl ? (
                  <img
                    src={activeArticle.authorPhotoUrl}
                    alt={activeArticle.authorName || "DishaPYQ Author"}
                    width={48}
                    height={48}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-full object-cover shrink-0 ring-2 ring-disha-purple/20 dark:ring-disha-purple-light/25"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-disha-purple text-white flex items-center justify-center font-semibold text-base shrink-0 ring-2 ring-disha-purple-light/30">
                    {activeArticle.authorName ? activeArticle.authorName[0] : "D"}
                  </div>
                )}
                <div className="space-y-1 text-xs">
                  <span className="text-[12px] font-bold text-disha-purple dark:text-disha-purple-light">
                    Written by · Disha PYQ
                  </span>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-slate-50">
                    {activeArticle.authorName || "Disha PYQ Editorial Team"}
                  </h4>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                    {activeArticle.authorBio ||
                      "Senior Exam Research Analyst & Competitive Exam Content Specialist at Disha PYQ."}
                  </p>
                </div>
              </div>
              </Reveal>

              {/* Telegram — one quiet row, retention ke liye */}
              {SITE_CONFIG.telegramChannelUrl && (
                <Reveal>
                <a
                  href={SITE_CONFIG.telegramChannelUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-cta="article-telegram-join"
                  className="group mt-6 flex min-h-[44px] items-center gap-3 rounded-2xl border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 px-4 py-3 transition-ui hover:border-[#0088cc]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0088cc]"
                >
                  <Send className="w-4 h-4 text-[#0088cc] shrink-0" />
                  <span className="flex-1 min-w-0 text-xs text-slate-600 dark:text-slate-300">
                    <strong className="font-bold text-slate-900 dark:text-slate-50">Daily exam updates</strong>
                    {" "}— Telegram par PDFs aur notifications
                  </span>
                  <span className="shrink-0 text-xs font-bold text-[#0088cc] group-hover:translate-x-0.5 transition-transform">Join karein →</span>
                </a>
                </Reveal>
              )}
            </div>

            {/* Desktop Sticky Sidebar: Table of Contents + Practice Quick Card */}
            {tableOfContents.length > 0 && (
              <aside className="hidden lg:block lg:col-span-4 space-y-5 lg:sticky lg:top-32">
                <div className="p-5 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-600 shadow-xs">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-900 dark:text-slate-50 pb-3 border-b border-slate-100 dark:border-ink-600">
                    <span className="flex items-center gap-2">
                      <List className="w-4 h-4 text-disha-purple dark:text-disha-purple-light" />
                      <span>Table of Contents</span>
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light text-xs font-bold">
                      {tableOfContents.length}
                    </span>
                  </div>

                  <nav className="mt-3 space-y-1 max-h-[52vh] overflow-y-auto pr-1">
                    {tableOfContents.map((item) => (
                      <a
                        key={item.id}
                        href={`#${item.id}`}
                        onClick={(e) => {
                          e.preventDefault();
                          const el = document.getElementById(item.id);
                          if (el) {
                            el.scrollIntoView({ behavior: "smooth", block: "start" });
                            setActiveSectionId(item.id);
                          }
                        }}
                        className={`relative flex items-start gap-2 text-xs transition-colors rounded-xl px-2.5 py-2 leading-snug cursor-pointer ${
 activeSectionId === item.id
 ? "text-disha-purple dark:text-disha-purple-light font-semibold"
 : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-ink-700"
 } ${item.level === 3 ? "pl-5" : "font-bold"}`}
                      >
                        {activeSectionId === item.id && (
                          <motion.span
                            layoutId="article-toc-active"
                            transition={springs.snappy}
                            className="absolute inset-0 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20"
                            aria-hidden="true"
                          />
                        )}
                        <span className="relative  font-bold shrink-0 opacity-80 tabular-nums">{item.numbering}</span>
                        <span className="relative line-clamp-2">{item.text}</span>
                      </a>
                    ))}
                  </nav>
                </div>

                {/* Institutional Practice Quick-Action Card */}
                <div className="p-5 rounded-[20px] text-white shadow-sm space-y-3 bg-disha-purple border border-disha-purple-deep/40">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 text-xs font-bold">
                    <Award className="w-3.5 h-3.5" />
                    <span>DishaPYQ Practice</span>
                  </div>
                  <h4 className="text-base font-bold leading-snug">
                    Practice {examTarget.practiceLabel} &amp; 5th-Option OMR Tests
                  </h4>
                  <p className="text-xs text-white/85 leading-relaxed">
                    {examTarget.short} previous year papers with instant Hindi/English explanations, official 5th-Option OMR timer and state merit rank.
                  </p>
                  <a
                    href={examTarget.href}
                    data-cta="article-sidebar-practice"
                    onClick={(e) => {
                      e.preventDefault();
                      handleInternalLinkClick(examTarget.href);
                    }}
                    className="w-full min-h-[48px] py-2.5 px-4 rounded-xl bg-white text-disha-purple-deep hover:bg-slate-50 text-xs font-semibold transition-ui active:scale-95 cursor-pointer flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    <span>Start Free Practice</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </a>
                  <a
                    href="/live-tests"
                    data-cta="article-sidebar-live-test"
                    onClick={(e) => {
                      e.preventDefault();
                      handleInternalLinkClick("/live-tests");
                    }}
                    className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-white/10 border border-white/30 text-white text-xs font-bold transition-ui hover:bg-white/20 active:scale-95 cursor-pointer flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    <span>Live Tests</span>
                  </a>
                  {!isAuthenticated && (
                    <p className="text-xs leading-relaxed text-white/75">
                      Bina login shuru karein · login se progress save hoga
                    </p>
                  )}
                </div>
              </aside>
            )}
          </div>
        </motion.div>

        {/* Mobile sticky practice bar — appears after the cover, hides at the final CTA */}
        <AnimatePresence>
        {!stickyBarDismissed && pastProgress && !endCtaVisible && (
          <motion.div
            key="article-sticky-bar"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={springs.snappy}
            className="fixed inset-x-0 z-40 md:hidden"
            style={{ bottom: "calc(70px + env(safe-area-inset-bottom, 0px))" }}
          >
            <div className="mx-3 flex items-center gap-2 rounded-2xl border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 px-3 py-2.5 shadow-lg">
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-50">Free {examTarget.practiceLabel} Practice</p>
                <p className="truncate text-[12px] text-slate-500 dark:text-slate-400">Bina login shuru karein · Hindi + English</p>
              </div>
              <a
                href={examTarget.href}
                data-cta="article-sticky-practice"
                onClick={(e) => {
                  e.preventDefault();
                  handleInternalLinkClick(examTarget.href);
                }}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl bg-disha-purple px-4 py-2 text-xs font-semibold text-white hover:bg-disha-purple-deep transition-ui active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              >
                Practice
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                aria-label="Dismiss practice bar"
                onClick={() => setStickyBarDismissed(true)}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-ink-700 transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
        </AnimatePresence>

        {/* Fullscreen Image Lightbox */}
        <AnimatePresence>
        {zoomedImage && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
            onClick={() => setZoomedImage(null)}
          >
            <motion.div
              variants={popIn}
              initial="hidden"
              animate="show"
              className="relative max-w-4xl max-h-[90vh]"
            >
              <img
                src={zoomedImage.url}
                alt={zoomedImage.alt}
                width={1200}
                height={675}
                decoding="async"
                referrerPolicy="no-referrer"
                className="max-w-full max-h-[85vh] object-contain rounded-[20px]"
              />
              <button
                onClick={() => setZoomedImage(null)}
                className="absolute -top-10 right-0 p-2 text-white hover:text-slate-300 cursor-pointer"
                aria-label="Close image"
              >
                <X className="w-6 h-6" />
              </button>
            </motion.div>
          </motion.div>
        )}
        </AnimatePresence>

        {shareData && (
          <ShareModal
            isOpen={!!shareData}
            onClose={() => setShareData(null)}
            data={shareData}
          />
        )}
      </article>
    );
  }

  // ─────────────────────────────────────────────────────────────
  // 2. NEWS & GUIDES DIRECTORY LISTING VIEW (/news)
  // ─────────────────────────────────────────────────────────────
  return (
    <div className="min-h-full bg-[#F8FAFC] dark:bg-ink-900 text-slate-900 dark:text-slate-50 overflow-x-hidden">
      {/* Institutional Sticky Top Navigation */}
      <header className="sticky top-0 z-40 bg-white dark:bg-ink-900 border-b border-slate-200/80 dark:border-ink-600 px-3 sm:px-4 py-3">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBack || onNavigateHome}
              className="w-11 h-11 flex items-center justify-center rounded-xl bg-slate-100/80 dark:bg-ink-700 hover:bg-slate-200/70 dark:hover:bg-ink-600 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              aria-label="Back"
            >
              <ArrowLeft className="w-4 h-4 text-disha-purple dark:text-disha-purple-light" />
            </button>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-50 leading-tight truncate">
                DishaPYQ Knowledge Center
              </h1>
              <p className="text-[12px] text-slate-500 dark:text-slate-400 truncate hidden sm:block">
                Verified Exam Guides, Book Reviews, PYQ Analysis &amp; Strategy
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={toggleDarkMode}
              className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-ink-700 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
              title="Toggle Dark Mode"
              aria-label="Toggle Dark Mode"
            >
              {isDarkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
            </button>

            {isAdmin && onNavigateAdminNews && (
              <button
                onClick={onNavigateAdminNews}
                className="inline-flex items-center min-h-[44px] px-3 py-2 bg-disha-purple/10 hover:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light rounded-xl text-xs font-bold transition-ui cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              >
                CMS
              </button>
            )}

            {!isAuthenticated ? (
              <button
                onClick={onOpenLogin}
                className="min-h-[44px] px-3.5 py-2 bg-disha-purple hover:bg-disha-purple-deep text-white rounded-xl text-xs font-bold transition-ui flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Login</span>
              </button>
            ) : (
              <button
                onClick={onNavigateHome}
                className="inline-flex items-center min-h-[44px] px-3.5 py-2 bg-disha-purple hover:bg-disha-purple-deep text-white rounded-xl text-xs font-bold transition-ui cursor-pointer whitespace-nowrap shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              >
                Practice PYQs
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Category Filter Bar */}
      <section className="bg-white dark:bg-ink-900 border-b border-slate-200/80 dark:border-ink-600">
        <div className="max-w-6xl mx-auto px-4 py-3 sm:py-4">
          {/* Interactive Category Filter Buttons with smooth layoutId indicator */}
          <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
            {categories.map((cat) => {
              const isSelected = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`relative inline-flex items-center min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer active:scale-95 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
                    isSelected
                      ? "text-white"
                      : "bg-[#F8FAFC] dark:bg-ink-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-ink-600 hover:border-disha-purple/50"
                  }`}
                >
                  {isSelected && (
                    <motion.span
                      layoutId="news-category-pill-active"
                      transition={springs.snappy}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-xl bg-disha-purple shadow-xs"
                    />
                  )}
                  <span className="relative z-10">{cat}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-4 pt-6 space-y-6">

        {/* Exam-wise Complete Guides Directory (18 dedicated exam pages) */}
        <ExamGuideDirectory
          onSelectSlug={handleSelectArticle}
          availableSlugs={availableArticleSlugs}
        />

        {/* Featured Hero Article Banner */}
        {!loading && heroArticle && selectedCategory === "All" && (
          <div
            onClick={() => handleSelectArticle(heroArticle.slug)}
            className={`group relative bg-slate-50/70 dark:bg-ink-800 rounded-[20px] border border-slate-200/80 dark:border-ink-600 overflow-hidden hover:border-disha-purple/50 dark:hover:border-disha-purple-light/50 transition-[border-color,box-shadow] cursor-pointer grid grid-cols-1 ${
 heroArticle.coverImageUrl ? "md:grid-cols-12" : ""
 } gap-0 items-stretch`}
          >
            {heroArticle.coverImageUrl && (
              <div className="md:col-span-6 aspect-[16/9] md:aspect-auto relative overflow-hidden bg-slate-100 dark:bg-ink-700">
                <img
                  src={heroArticle.coverImageUrl}
                  alt={heroArticle.title}
                  width={1200}
                  height={675}
                  loading="eager"
                  fetchPriority="high"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-500"
                />
              </div>
            )}

            <div className={`${heroArticle.coverImageUrl ? "md:col-span-6" : ""} p-5 sm:p-6 flex flex-col justify-between space-y-3`}>
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-[12px] font-bold text-disha-purple dark:text-disha-purple-light tabular-nums">
                  <span className="px-2 py-0.5 rounded-full bg-disha-purple/10 dark:bg-disha-purple-light/15">Featured</span>
                  <span>{heroArticle.category}</span>
                  <span className="text-slate-300 dark:text-ink-600">·</span>
                  <span className="text-slate-500 dark:text-slate-400">{getReadingTime(heroArticle.content)}</span>
                </div>

                <h2 className="text-lg sm:text-2xl font-bold text-slate-900 dark:text-slate-50 leading-snug group-hover:text-disha-purple dark:group-hover:text-disha-purple-light transition-colors">
                  {heroArticle.title}
                </h2>

                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                  {heroArticle.excerpt}
                </p>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-200/60 dark:border-ink-600 text-xs text-slate-500 dark:text-slate-400 tabular-nums font-medium">
                <span>
                  {new Date(
                    heroArticle.publishedAt || heroArticle.createdAt
                  ).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </span>
                <span className="font-semibold text-disha-purple dark:text-disha-purple-light flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                  Read Guide →
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Article Grid / Skeleton Loading States */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div
                key={n}
                className="bg-white dark:bg-ink-900 rounded-3xl border border-slate-200 dark:border-ink-600 p-4 space-y-3.5 shadow-xs overflow-hidden relative"
              >
                <div className="w-full aspect-[16/9] bg-slate-100 dark:bg-ink-700 rounded-[20px] relative overflow-hidden">
                  <div className="absolute inset-0 animate-pulse" />
                </div>
                <div className="h-3 bg-slate-100 dark:bg-ink-700 rounded-full w-1/4" />
                <div className="h-4 bg-slate-100 dark:bg-ink-700 rounded-full w-full" />
                <div className="h-4 bg-slate-100 dark:bg-ink-700 rounded-full w-3/4" />
                <div className="h-3 bg-slate-100 dark:bg-ink-700 rounded-full w-1/2" />
              </div>
            ))}
          </div>
        ) : gridArticles.length === 0 ? (
          <div className="py-16 text-center bg-white dark:bg-ink-800 rounded-3xl border border-slate-200 dark:border-ink-600 p-8 space-y-2 shadow-xs">
            <BookOpen className="w-8 h-8 text-disha-purple/40 dark:text-disha-purple-light/40 mx-auto" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50">
              No exam news or guides found
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">
              Try picking another category.
            </p>
          </div>
        ) : (
          <motion.div
            key={selectedCategory}
            initial="hidden"
            animate="show"
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5"
          >
            {gridArticles.map((article, idx) => (
              <motion.div
                key={article.id}
                custom={idx}
                variants={staggerItemCapped}
                onClick={() => handleSelectArticle(article.slug)}
                className="bg-white dark:bg-ink-800 rounded-3xl border border-slate-200 dark:border-ink-600 p-4 shadow-xs hover:border-disha-purple/50 dark:hover:border-disha-purple-light/50 hover:-translate-y-0.5 hover:shadow-md transition-ui duration-200 cursor-pointer flex flex-col justify-between space-y-3 group"
              >
                <div className="space-y-3">
                  {article.coverImageUrl ? (
                    <div className="w-full aspect-[16/9] rounded-xl overflow-hidden bg-slate-100 dark:bg-ink-700">
                      <img
                        src={article.coverImageUrl}
                        alt={article.title}
                        width={1200}
                        height={675}
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-300"
                        loading="lazy"
                      />
                    </div>
                  ) : null}

                  {/* Category & Read Time Metadata */}
                  <div className="flex items-center gap-2 text-[12px] font-bold text-disha-purple dark:text-disha-purple-light tabular-nums">
                    <span>{article.category}</span>
                    <span className="text-slate-200 dark:text-ink-600">·</span>
                    <span className="text-slate-600 dark:text-slate-300">{getReadingTime(article.content)}</span>
                  </div>

                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50 leading-snug line-clamp-2 font-hindi group-hover:text-disha-purple dark:group-hover:text-disha-purple transition-colors">
                    <a
                      href={`/news/${encodeURIComponent(article.slug)}`}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        handleSelectArticle(article.slug);
                      }}
                      className="hover:underline"
                    >
                      {getDisplayArticleTitle(article)}
                    </a>
                  </h3>

                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed font-hindi">
                    {article.excerpt}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-200/70 dark:border-ink-600 text-[12px] text-slate-600 dark:text-slate-300 tabular-nums font-bold">
                  <span>
                    {new Date(
                      article.publishedAt || article.createdAt
                    ).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </span>
                  <div className="flex items-center gap-2">
                    <a
                      href={`/news/${encodeURIComponent(article.slug)}`}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        handleSelectArticle(article.slug);
                      }}
                      className="text-disha-purple dark:text-disha-purple-light text-xs font-semibold inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform"
                    >
                      Read More <ArrowRight className="w-3 h-3 text-amber-700" />
                    </a>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenShare(article);
                      }}
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-ink-700 text-slate-600 dark:text-slate-300 hover:text-disha-purple dark:hover:text-disha-purple-light transition-colors cursor-pointer flex items-center gap-1 font-bold text-[12px]"
                      title="Share article"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Share</span>
                    </button>
                  </div>
                </div>
              </motion.div>
            ))}
          </motion.div>
        )}
      </div>

      {shareData && (
        <ShareModal
          isOpen={!!shareData}
          onClose={() => setShareData(null)}
          data={shareData}
        />
      )}
    </div>
  );
};
