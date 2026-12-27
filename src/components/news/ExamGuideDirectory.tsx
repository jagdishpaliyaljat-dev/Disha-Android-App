import React, { useMemo, useState } from "react";
import { motion } from "motion/react";
import { Search, ArrowRight, GraduationCap, X } from "lucide-react";
import { staggerItemCapped } from "../../utils/motionPresets";
import { springs } from "../../lib/motion-tokens";

export type ExamGroup = "All" | "RPSC" | "RSSB" | "Teaching" | "Police" | "National";

export interface ExamGuideEntry {
  id: string;
  exam: string;
  hindiTag: string;
  board: string;
  group: Exclude<ExamGroup, "All">;
  slug: string;
  practiceHref: string;
  highlight: string;
}

/**
 * Curated master catalog of DishaPYQ's dedicated Exam Guide article pages
 * (strictly /news/<slug> routes — zero changes to non-news app tabs).
 */
export const EXAM_GUIDE_DIRECTORY: ReadonlyArray<ExamGuideEntry> = [
  {
    id: "ras",
    exam: "RPSC RAS",
    hindiTag: "आरएएस प्री व मेन्स",
    board: "RPSC",
    group: "RPSC",
    slug: "ras-previous-year-question-paper-hindi",
    practiceHref: "/exam/ras",
    highlight: "Pattern, Cutoff & 2016–25 PYQs",
  },
  {
    id: "cet-grad",
    exam: "CET Graduate Level",
    hindiTag: "स्नातक स्तर सीईटी",
    board: "RSSB",
    group: "RSSB",
    slug: "rajasthan-cet-graduate-previous-year-papers-hindi",
    practiceHref: "/exam/cet/graduate",
    highlight: "Syllabus, Weightage & Papers",
  },
  {
    id: "cet-12th",
    exam: "CET 12th Level",
    hindiTag: "12वीं स्तर सीईटी",
    board: "RSSB",
    group: "RSSB",
    slug: "rajasthan-cet-12th-level-complete-exam-guide-hindi",
    practiceHref: "/exam/cet/12th",
    highlight: "Eligibility, Pattern & PYQs",
  },
  {
    id: "reet-l1",
    exam: "REET Level 1",
    hindiTag: "रीट लेवल 1 (कक्षा 1–5)",
    board: "RBSE / RSSB",
    group: "Teaching",
    slug: "reet-level-1-previous-year-papers-hindi",
    practiceHref: "/exam/reet/level-1",
    highlight: "CDP, Syllabus & Solved PYQs",
  },
  {
    id: "reet-l2",
    exam: "REET Level 2",
    hindiTag: "रीट लेवल 2 (कक्षा 6–8)",
    board: "RBSE / RSSB",
    group: "Teaching",
    slug: "reet-level-2-previous-year-papers-hindi",
    practiceHref: "/exam/reet/level-2",
    highlight: "Subject-wise Pattern & PYQs",
  },
  {
    id: "reet-mains",
    exam: "REET Mains (3rd Grade)",
    hindiTag: "तृतीय श्रेणी शिक्षक",
    board: "RSSB",
    group: "Teaching",
    slug: "reet-mains-previous-year-question-paper-pdf-all-years-hindi",
    practiceHref: "/exam/reet",
    highlight: "300 Marks Scheme & Papers",
  },
  {
    id: "patwar",
    exam: "Rajasthan Patwar",
    hindiTag: "पटवारी भर्ती गाइड",
    board: "RSSB",
    group: "RSSB",
    slug: "patwar-previous-year-papers-answer-key-hindi",
    practiceHref: "/exam/patwar",
    highlight: "Syllabus, Answer Key & PYQs",
  },
  {
    id: "vdo",
    exam: "RSSB VDO",
    hindiTag: "ग्राम विकास अधिकारी",
    board: "RSSB",
    group: "RSSB",
    slug: "rssb-vdo-previous-year-papers-hindi",
    practiceHref: "/exam/vdo",
    highlight: "Eligibility, Pattern & PYQs",
  },
  {
    id: "police-constable",
    exam: "Police Constable",
    hindiTag: "राजस्थान पुलिस कांस्टेबल",
    board: "Raj Police",
    group: "Police",
    slug: "rajasthan-police-constable-pyq-pattern-2026",
    practiceHref: "/exam/rajasthan-police",
    highlight: "PET/PST, Pattern & PYQs",
  },
  {
    id: "police-si",
    exam: "Rajasthan Police SI",
    hindiTag: "सब इंस्पेक्टर (उप निरीक्षक)",
    board: "RPSC",
    group: "Police",
    slug: "rajasthan-police-si-complete-exam-guide-hindi",
    practiceHref: "/exam/rajasthan-police",
    highlight: "Hindi, GK, Physical & Salary",
  },
  {
    id: "1st-grade",
    exam: "1st Grade Teacher",
    hindiTag: "स्कूल व्याख्याता",
    board: "RPSC",
    group: "Teaching",
    slug: "1st-grade-teacher-previous-year-papers-hindi",
    practiceHref: "/exam/1st-grade-teacher",
    highlight: "Paper 1 & 2 Guide + PYQs",
  },
  {
    id: "2nd-grade",
    exam: "2nd Grade Teacher",
    hindiTag: "वरिष्ठ अध्यापक",
    board: "RPSC",
    group: "Teaching",
    slug: "2nd-grade-teacher-previous-year-papers-hindi",
    practiceHref: "/exam/2nd-grade-teacher",
    highlight: "GK, Psychology & Old Papers",
  },
  {
    id: "hc-ldc",
    exam: "High Court LDC",
    hindiTag: "उच्च न्यायालय लिपिक",
    board: "RHC",
    group: "RPSC",
    slug: "high-court-ldc-previous-year-papers-hindi",
    practiceHref: "/exam/high-court-ldc",
    highlight: "Written + Typing Test Guide",
  },
  {
    id: "rssb-ldc",
    exam: "RSSB LDC",
    hindiTag: "कनिष्ठ सहायक / लिपिक",
    board: "RSSB",
    group: "RSSB",
    slug: "rssb-ldc-complete-exam-guide-syllabus-pyq-hindi",
    practiceHref: "/exam/high-court-ldc",
    highlight: "Paper 1, 2, Typing & Salary",
  },
  {
    id: "comp-instructor",
    exam: "Computer Instructor",
    hindiTag: "कंप्यूटर अनुदेशक",
    board: "RSSB",
    group: "RSSB",
    slug: "rajasthan-computer-instructor-pyq-syllabus-hindi",
    practiceHref: "/topics",
    highlight: "Basic & Senior Syllabus + PYQs",
  },
  {
    id: "rscit",
    exam: "RSCIT Exam",
    hindiTag: "आरएस-सीआईटी मॉडल पेपर",
    board: "VMOU / RKCL",
    group: "RSSB",
    slug: "rscit-important-questions-2026-model-paper-hindi",
    practiceHref: "/topics",
    highlight: "Passing Marks & Model Paper",
  },
  {
    id: "ssc",
    exam: "SSC (CGL / CHSL / GD)",
    hindiTag: "एसएससी संपूर्ण गाइड",
    board: "SSC",
    group: "National",
    slug: "ssc-cgl-chsl-gd-complete-exam-guide-hindi",
    practiceHref: "/exam/ssc",
    highlight: "Tier 1/2 Pattern, Salary & PYQs",
  },
  {
    id: "upsc",
    exam: "UPSC Prelims (GS)",
    hindiTag: "सिविल सेवा प्रारंभिक परीक्षा",
    board: "UPSC",
    group: "National",
    slug: "upsc-prelims-complete-exam-guide-syllabus-pyq-hindi",
    practiceHref: "/exam/upsc",
    highlight: "GS + CSAT, Cutoff & Booklist",
  },
];

const EXAM_GROUPS: { id: ExamGroup; label: string }[] = [
  { id: "All", label: "All Exams" },
  { id: "RPSC", label: "RPSC" },
  { id: "RSSB", label: "RSSB" },
  { id: "Teaching", label: "Teaching" },
  { id: "Police", label: "Police" },
  { id: "National", label: "SSC & UPSC" },
];

interface ExamGuideDirectoryProps {
  onSelectSlug: (slug: string) => void;
  availableSlugs?: Set<string>;
}

export const ExamGuideDirectory: React.FC<ExamGuideDirectoryProps> = ({
  onSelectSlug,
  availableSlugs,
}) => {
  const [group, setGroup] = useState<ExamGroup>("All");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return EXAM_GUIDE_DIRECTORY.filter((entry) => {
      if (group !== "All" && entry.group !== group) return false;
      if (!q) return true;
      return (
        entry.exam.toLowerCase().includes(q) ||
        entry.hindiTag.toLowerCase().includes(q) ||
        entry.board.toLowerCase().includes(q) ||
        entry.highlight.toLowerCase().includes(q)
      );
    });
  }, [group, query]);

  return (
    <section
      aria-label="Exam-wise Complete Guides"
      className="rounded-[20px] border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 p-4 sm:p-5 space-y-4"
    >
      {/* Header + Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-disha-purple/10 dark:bg-disha-purple-light/15 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-50 leading-snug font-hindi">
              हर Exam का Complete Guide Page
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 font-hindi">
              Syllabus, Pattern, Eligibility, Cutoff, Salary और PYQs — एक ही जगह
            </p>
          </div>
        </div>

        <div className="relative w-full md:w-64 shrink-0">
          <Search
            aria-hidden="true"
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Exam खोजें (RAS, CET, SSC…)"
            aria-label="Search exam guides"
            className="w-full min-h-[44px] pl-9 pr-9 rounded-xl border border-slate-200 dark:border-ink-600 bg-[#f4f2fa] dark:bg-ink-900 text-xs font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-disha-purple"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="w-9 h-9 rounded-lg flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2 text-slate-500 hover:bg-slate-200/70 dark:hover:bg-ink-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Group Filter Pills with sliding layoutId spring */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
        {EXAM_GROUPS.map((tab) => {
          const isActive = group === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setGroup(tab.id)}
              className={`relative min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
                isActive
                  ? "text-white"
                  : "text-slate-700 dark:text-slate-200 hover:bg-[#f4f2fa] dark:hover:bg-ink-700"
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="exam-directory-group-pill"
                  transition={springs.snappy}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-xl bg-disha-purple"
                />
              )}
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Cards Grid (borderless tonal inset tiles for clean Flat Inset look) */}
      {filtered.length === 0 ? (
        <p className="py-6 text-center text-xs font-medium text-slate-500 dark:text-slate-400">
          कोई Exam Guide नहीं मिला — दूसरा नाम खोजें।
        </p>
      ) : (
        <motion.div
          key={`${group}-${query}`}
          initial="hidden"
          animate="show"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5"
        >
          {filtered.map((entry, idx) => {
            const isLive = !availableSlugs || availableSlugs.size === 0 || availableSlugs.has(entry.slug);
            return (
              <motion.a
                key={entry.id}
                custom={idx}
                variants={staggerItemCapped}
                href={`/news/${encodeURIComponent(entry.slug)}`}
                onClick={(e) => {
                  e.preventDefault();
                  onSelectSlug(entry.slug);
                }}
                className="group min-h-[76px] rounded-xl bg-[#f4f2fa] dark:bg-[#130e26]/85 hover:bg-[#ede9f7] dark:hover:bg-[#241b47] px-3.5 py-3 flex items-center justify-between gap-3 transition-ui active:scale-[0.985] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-50 truncate">
                      {entry.exam}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-disha-purple-deep/10 dark:bg-disha-purple-light/15 text-disha-purple-deep dark:text-disha-purple-light text-[12px] font-semibold shrink-0">
                      {entry.board}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 truncate font-hindi">
                    {entry.hindiTag} · {entry.highlight}
                  </p>
                </div>
                <span
                  aria-hidden="true"
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-transform group-hover:translate-x-0.5 ${
                    isLive
                      ? "bg-white dark:bg-ink-800 text-disha-purple dark:text-disha-purple-light"
                      : "bg-white/60 dark:bg-ink-800/60 text-slate-400"
                  }`}
                >
                  <ArrowRight className="w-4 h-4" />
                </span>
              </motion.a>
            );
          })}
        </motion.div>
      )}
    </section>
  );
};
