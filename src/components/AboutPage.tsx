import React from "react";
import {
  CheckCircle2,
  Trophy,
  TrendingUp,
  RotateCcw,
  BookOpen,
  Zap,
  Target,
  Eye,
  ShieldAlert,
  ArrowRight,
  ExternalLink,
  Sparkles,
  Home,
  Check,
  HeartHandshake,
} from "lucide-react";
import { LegalPageHeader } from "./legal/LegalPageHeader";
import { navigateInApp } from "../utils/routeNavigation";

interface AboutPageProps {
  onNavigateHome: () => void;
  onStartPracticing: () => void;
  onOpenPrivacyPolicy?: () => void;
  onOpenTerms?: () => void;
  onOpenContact?: () => void;
  onOpenDisclaimer?: () => void;
}

export const AboutPage: React.FC<AboutPageProps> = ({
  onNavigateHome,
  onStartPracticing,
  onOpenPrivacyPolicy,
  onOpenTerms,
  onOpenContact,
  onOpenDisclaimer,
}) => {
  const offerings = [
    {
      title: "MCQ Practice",
      description: "Practice multiple-choice questions across various subjects and topics.",
      icon: CheckCircle2,
      color: "text-disha-purple dark:text-disha-purple-light",
      bg: "bg-disha-purple/10 dark:bg-disha-purple/15",
      border: "border-disha-purple/20 dark:border-disha-purple-light/25",
    },
    {
      title: "Mock Tests",
      description: "Test your knowledge and improve your exam readiness.",
      icon: Trophy,
      color: "text-amber-600 dark:text-amber-400",
      bg: "bg-amber-500/10 dark:bg-amber-500/15",
      border: "border-amber-500/25",
    },
    {
      title: "Performance Analysis",
      description: "Understand your performance and identify areas for improvement.",
      icon: TrendingUp,
      color: "text-emerald-600 dark:text-emerald-400",
      bg: "bg-emerald-500/10 dark:bg-emerald-500/20",
      border: "border-emerald-500/25",
    },
    {
      title: "Wrong Question Practice",
      description: "Revisit incorrectly answered questions to strengthen your understanding.",
      icon: RotateCcw,
      color: "text-disha-purple dark:text-disha-purple-light",
      bg: "bg-disha-purple/10 dark:bg-disha-purple/20",
      border: "border-disha-purple/25",
    },
    {
      title: "Topic-Wise Learning",
      description: "Organize your practice by subject, chapter, and topic wherever supported.",
      icon: BookOpen,
      color: "text-disha-purple dark:text-disha-purple-light",
      bg: "bg-disha-purple/10 dark:bg-disha-purple-light/15",
      border: "border-disha-purple/20 dark:border-disha-purple-light/25",
    },
    {
      title: "Continuous Improvement",
      description: "Develop a consistent study routine through regular practice and revision.",
      icon: Zap,
      color: "text-amber-600 dark:text-amber-400",
      bg: "bg-amber-500/10 dark:bg-amber-500/15",
      border: "border-amber-500/25",
    },
  ];

  const whyChoosePoints = [
    "Simple and user-friendly interface.",
    "Convenient access across supported devices.",
    "Organized MCQ practice experience.",
    "Focus on learning, revision, and self-assessment.",
    "Designed to support consistent preparation habits.",
  ];

  return (
    <div className="min-h-full bg-disha-bg-light dark:bg-ink-900 text-slate-900 dark:text-slate-50 flex flex-col pb-24 select-text">
      {/* Top Header / Navigation Bar */}
      <LegalPageHeader
        title="About Disha PYQ"
        onNavigateHome={onNavigateHome}
        variant="horizontal"
        showClose={false}
      />

      {/* Main Content Area */}
      <article className="max-w-3xl mx-auto w-full px-4 sm:px-6 pt-6 sm:pt-8 space-y-5 sm:space-y-6">
        {/* 1. Hero & Welcome Section */}
        <section className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-ink-600 shadow-card space-y-5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light text-xs font-semibold tracking-wide">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>About Disha PYQ</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-50 tracking-[-0.02em] leading-[1.2] text-balance">
            Welcome to Disha PYQ — Previous Year Questions &amp; Precision Learning!
          </h1>

          <p className="text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] font-normal max-w-[65ch] text-pretty">
            <strong className="font-semibold text-slate-900 dark:text-slate-50">DishaPYQ</strong> is a <strong className="font-semibold text-slate-900 dark:text-slate-50">100% Free (₹0)</strong>, bilingual (Hindi &amp; English) online practice platform and Android app (<code className="font-sans font-semibold text-xs tabular-nums bg-disha-bg-light dark:bg-ink-700 text-slate-900 dark:text-slate-100 px-1.5 py-0.5 rounded-md">com.rajexam.prep</code>) for{" "}
            <a href="/exam/ras" onClick={(e) => navigateInApp("/exam/ras", e)} className="text-disha-purple dark:text-disha-purple-light font-semibold underline underline-offset-2 decoration-disha-purple/40 hover:decoration-disha-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple rounded-sm">RPSC RAS</a>,{" "}
            <a href="/exam/reet" onClick={(e) => navigateInApp("/exam/reet", e)} className="text-disha-purple dark:text-disha-purple-light font-semibold underline underline-offset-2 decoration-disha-purple/40 hover:decoration-disha-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple rounded-sm">REET (Level 1 &amp; 2)</a>,{" "}
            <a href="/exam/cet" onClick={(e) => navigateInApp("/exam/cet", e)} className="text-disha-purple dark:text-disha-purple-light font-semibold underline underline-offset-2 decoration-disha-purple/40 hover:decoration-disha-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple rounded-sm">RSSB Rajasthan CET</a>,{" "}
            <a href="/exam/patwar" onClick={(e) => navigateInApp("/exam/patwar", e)} className="text-disha-purple dark:text-disha-purple-light font-semibold underline underline-offset-2 decoration-disha-purple/40 hover:decoration-disha-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple rounded-sm">Patwar</a>,{" "}
            <a href="/exam/rajasthan-police" onClick={(e) => navigateInApp("/exam/rajasthan-police", e)} className="text-disha-purple dark:text-disha-purple-light font-semibold underline underline-offset-2 decoration-disha-purple/40 hover:decoration-disha-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple rounded-sm">Police Constable/SI</a>,{" "}
            <a href="/exam/high-court-ldc" onClick={(e) => navigateInApp("/exam/high-court-ldc", e)} className="text-disha-purple dark:text-disha-purple-light font-semibold underline underline-offset-2 decoration-disha-purple/40 hover:decoration-disha-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple rounded-sm">High Court LDC</a>,{" "}
            <a href="/exam/ssc" onClick={(e) => navigateInApp("/exam/ssc", e)} className="text-disha-purple dark:text-disha-purple-light font-semibold underline underline-offset-2 decoration-disha-purple/40 hover:decoration-disha-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple rounded-sm">SSC</a>, and{" "}
            <a href="/exam/upsc" onClick={(e) => navigateInApp("/exam/upsc", e)} className="text-disha-purple dark:text-disha-purple-light font-semibold underline underline-offset-2 decoration-disha-purple/40 hover:decoration-disha-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple rounded-sm">UPSC Prelims</a>. Aspirants practice{" "}
            <a href="/topics" onClick={(e) => navigateInApp("/topics", e)} className="text-disha-purple dark:text-disha-purple-light font-semibold underline underline-offset-2 decoration-disha-purple/40 hover:decoration-disha-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple rounded-sm">16,004 topic-wise bilingual MCQs</a>{" "}
            across 7 subjects,{" "}
            <a href="/pyq-vault" onClick={(e) => navigateInApp("/pyq-vault", e)} className="text-disha-purple dark:text-disha-purple-light font-semibold underline underline-offset-2 decoration-disha-purple/40 hover:decoration-disha-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple rounded-sm">Official Previous Year Question Papers (PYQs)</a>,{" "}
            <a href="/test-series" onClick={(e) => navigateInApp("/test-series", e)} className="text-disha-purple dark:text-disha-purple-light font-semibold underline underline-offset-2 decoration-disha-purple/40 hover:decoration-disha-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple rounded-sm">full-length exam test series</a>,{" "}
            with verified board answer keys, Mistake Bank spaced repetition, offline PWA caching, and{" "}
            <a href="/live-tests" onClick={(e) => navigateInApp("/live-tests", e)} className="text-disha-purple dark:text-disha-purple-light font-semibold underline underline-offset-2 decoration-disha-purple/40 hover:decoration-disha-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple rounded-sm">5th Option (E) OMR mock tests</a>. All practice features are <strong className="font-semibold text-slate-900 dark:text-slate-50">100% Free (₹0)</strong> with no paid subscription required — view our{" "}
            <a href="/pricing" onClick={(e) => navigateInApp("/pricing", e)} className="text-disha-purple dark:text-disha-purple-light font-semibold underline underline-offset-2 decoration-disha-purple/40 hover:decoration-disha-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple rounded-sm">free plan &amp; pricing overview</a>.
          </p>

          <p className="rounded-xl bg-disha-bg-light/80 dark:bg-ink-700/60 px-4 py-3 text-xs leading-[1.6] text-slate-700 dark:text-slate-200 max-w-[65ch] text-pretty">
            <strong className="font-semibold text-slate-900 dark:text-slate-50">Note:</strong> DishaPYQ is an independent digital practice app and is not affiliated with Disha Publication or any government board.
          </p>

          <div className="pt-1 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={onStartPracticing}
              className="min-h-[44px] px-5 py-2.5 bg-disha-purple hover:bg-disha-purple-deep text-white font-semibold text-sm rounded-xl shadow-xs transition-ui active:scale-95 flex items-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple focus-visible:ring-offset-2 dark:focus-visible:ring-offset-ink-800"
            >
              <span>Start Practicing</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onNavigateHome}
              className="min-h-[44px] px-4 py-2.5 bg-disha-bg-light hover:bg-slate-200/70 dark:bg-ink-700 dark:hover:bg-ink-600 text-slate-900 dark:text-slate-50 font-semibold text-sm rounded-xl transition-ui active:scale-95 flex items-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple focus-visible:ring-offset-2 dark:focus-visible:ring-offset-ink-800"
            >
              <Home className="w-4 h-4" aria-hidden="true" />
              <span>Explore Homepage</span>
            </button>
          </div>
        </section>

        {/* 2. Our Mission */}
        <section className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-ink-600 shadow-card space-y-3.5">
          <div className="flex items-center gap-3 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
            <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
              <Target className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
              Our Mission
            </h2>
          </div>
          <p className="text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch] text-pretty">
            Our mission is to make quality bilingual practice resources accessible to every aspirant and help them build exam confidence through consistent practice, self-assessment, and continuous improvement.
          </p>
        </section>

        {/* 3. What We Offer */}
        <section className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-ink-600 shadow-card space-y-5">
          <div className="space-y-1 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50 tracking-[-0.015em] leading-[1.3]">
              What We Offer
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Available features and study modules on the Disha PYQ platform:
            </p>
          </div>

          <div className="overflow-x-auto rounded-2xl bg-[var(--disha-bg-subtle)] dark:bg-ink-700/50">
            <table className="w-full min-w-[500px] sm:min-w-0 text-left border-collapse text-sm">
              <caption className="sr-only">DishaPYQ Platform Features and 100% Free Access Overview</caption>
              <thead>
                <tr className="border-b border-[var(--disha-border-subtle)] dark:border-ink-600 text-slate-900 dark:text-slate-50">
                  <th scope="col" className="py-3 px-3.5 sm:px-4 font-semibold text-balance">Feature / Rule</th>
                  <th scope="col" className="py-3 px-3.5 sm:px-4 font-semibold text-balance whitespace-nowrap">Access &amp; Price</th>
                  <th scope="col" className="py-3 px-3.5 sm:px-4 font-semibold text-balance">Live Coverage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--disha-border-subtle)] dark:divide-ink-600/70 text-slate-700 dark:text-slate-200">
                <tr>
                  <th scope="row" className="py-3 px-3.5 sm:px-4 font-semibold text-slate-900 dark:text-slate-50">Topic-Wise Bilingual MCQs</th>
                  <td className="py-3 px-3.5 sm:px-4 tabular-nums whitespace-nowrap font-medium text-emerald-700 dark:text-emerald-300">100% Free (₹0)</td>
                  <td className="py-3 px-3.5 sm:px-4 leading-[1.55] tabular-nums">16,004 MCQs across 7 Rajasthan GK &amp; Science subjects</td>
                </tr>
                <tr>
                  <th scope="row" className="py-3 px-3.5 sm:px-4 font-semibold text-slate-900 dark:text-slate-50">Official PYQ Vault</th>
                  <td className="py-3 px-3.5 sm:px-4 tabular-nums whitespace-nowrap font-medium text-emerald-700 dark:text-emerald-300">100% Free (₹0)</td>
                  <td className="py-3 px-3.5 sm:px-4 leading-[1.55] tabular-nums">6 CET 12th Level official papers (719 questions) live; more being uploaded</td>
                </tr>
                <tr>
                  <th scope="row" className="py-3 px-3.5 sm:px-4 font-semibold text-slate-900 dark:text-slate-50">5th Option (E) OMR &amp; -1/3rd Marking</th>
                  <td className="py-3 px-3.5 sm:px-4 tabular-nums whitespace-nowrap font-medium text-emerald-700 dark:text-emerald-300">100% Free (₹0)</td>
                  <td className="py-3 px-3.5 sm:px-4 leading-[1.55]">Timed live mock tests, Mistake Bank &amp; AI Doubt Tutor</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            {offerings.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="bg-slate-50/80 dark:bg-ink-700/50 rounded-2xl p-4 flex items-start gap-3"
                >
                  <div className={`p-2 rounded-xl shrink-0 ${item.bg} ${item.color}`}>
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50 leading-snug">
                      {item.title}
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-[1.55] text-pretty">
                      {item.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 4. Our Vision */}
        <section className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-ink-600 shadow-card space-y-3.5">
          <div className="flex items-center gap-3 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
            <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
              <Eye className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
              Our Vision
            </h2>
          </div>
          <p className="text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch] text-pretty">
            We envision a learning platform where students can practice authentic previous year questions, track progress, identify weak areas, and master their examinations with speed and precision.
          </p>
        </section>

        {/* 5. Why Choose Disha PYQ? — Q&A */}
        <section className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-ink-600 shadow-card space-y-5">
          <div className="flex items-center gap-3 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50 text-balance">
              Frequently Asked Questions (Why Choose DishaPYQ?)
            </h2>
          </div>

          <dl className="divide-y divide-slate-100 dark:divide-ink-600/70">
            <div className="pb-4 first:pt-0 space-y-1.5">
              <dt className="text-base font-semibold text-slate-900 dark:text-slate-50 leading-snug">
                Which exams are supported on DishaPYQ?
              </dt>
              <dd className="text-[14px] sm:text-base text-slate-700 dark:text-slate-200 leading-[1.65] max-w-[65ch] text-pretty">
                DishaPYQ covers RPSC RAS, REET (Level 1 &amp; 2), Rajasthan CET, Patwar, Police Constable/SI, 1st/2nd Grade Teacher, High Court LDC, SSC, and UPSC Prelims.
              </dd>
            </div>
            <div className="py-4 space-y-1.5">
              <dt className="text-base font-semibold text-slate-900 dark:text-slate-50 leading-snug">
                Does DishaPYQ work offline and support bilingual Hindi &amp; English?
              </dt>
              <dd className="text-[14px] sm:text-base text-slate-700 dark:text-slate-200 leading-[1.65] max-w-[65ch] text-pretty">
                Yes. Questions, options, and solutions support Hindi and English, and IndexedDB caching enables offline revision across mobile and web devices.
              </dd>
            </div>
            <div className="py-4 space-y-1.5">
              <dt className="text-base font-semibold text-slate-900 dark:text-slate-50 leading-snug">
                Is DishaPYQ 100% free to use?
              </dt>
              <dd className="text-[14px] sm:text-base text-slate-700 dark:text-slate-200 leading-[1.65] max-w-[65ch] text-pretty">
                Yes. DishaPYQ is currently 100% Free (₹0) with no paid subscription required — all 16,004 topic-wise bilingual MCQs, Official PYQ Vault papers, 5th Option (E) OMR mock tests, Mistake Bank, and AI explanations are free.
              </dd>
            </div>
            <div className="pt-4 space-y-1.5">
              <dt className="text-base font-semibold text-slate-900 dark:text-slate-50 leading-snug">
                Is DishaPYQ affiliated with Disha Publication or any government exam board?
              </dt>
              <dd className="text-[14px] sm:text-base text-slate-700 dark:text-slate-200 leading-[1.65] max-w-[65ch] text-pretty">
                No. DishaPYQ (<code className="font-sans font-semibold text-xs bg-disha-bg-light dark:bg-ink-700 text-slate-900 dark:text-slate-100 px-1.5 py-0.5 rounded-md">dishapyq.online</code> and Android app{" "}
                <a href="https://play.google.com/store/apps/details?id=com.rajexam.prep" target="_blank" rel="noopener noreferrer" className="text-disha-purple dark:text-disha-purple-light font-semibold underline underline-offset-2 decoration-disha-purple/40 hover:decoration-disha-purple">com.rajexam.prep</a>) is an independent digital practice platform, not affiliated with Disha Publication, RPSC, or RSSB. Official updates are shared via{" "}
                <a href="https://t.me/disha2020_official" target="_blank" rel="noopener noreferrer" className="text-disha-purple dark:text-disha-purple-light font-semibold underline underline-offset-2 decoration-disha-purple/40 hover:decoration-disha-purple">t.me/disha2020_official</a>.
              </dd>
            </div>
          </dl>

          <ul className="space-y-2.5 pt-4 border-t border-slate-100 dark:border-ink-600/70">
            {whyChoosePoints.map((point) => (
              <li key={point} className="flex items-start gap-2.5 text-[14px] sm:text-base text-slate-700 dark:text-slate-200 leading-[1.6]">
                <span className="p-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 shrink-0 mt-1">
                  <Check className="w-3 h-3 stroke-[3]" aria-hidden="true" />
                </span>
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* 6. Our Commitment */}
        <section className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-ink-600 shadow-card space-y-3.5">
          <div className="flex items-center gap-3 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
            <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
              <HeartHandshake className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
              Our Commitment
            </h2>
          </div>
          <p className="text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch] text-pretty">
            At Disha PYQ, we aim to provide an authentic, high-speed, and accessible learning experience. We continuously update our question repository with verified answer keys, detailed explanations, and performance metrics.
          </p>
        </section>

        {/* 6B. Source & Verification (E-E-A-T) */}
        <section className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-ink-600 shadow-card space-y-4">
          <div className="flex items-center gap-3 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
            <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
              <ShieldAlert className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
              Source &amp; Verification Policy
            </h2>
          </div>
          <div className="space-y-3.5 max-w-[65ch]">
            <p className="text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] text-pretty">
              Previous year papers (PYQs) hosted in the <a href="/pyq-vault" onClick={(e) => navigateInApp("/pyq-vault", e)} className="text-disha-purple dark:text-disha-purple-light font-semibold underline underline-offset-2 decoration-disha-purple/40 hover:decoration-disha-purple">Official PYQ Vault</a> are taken from papers and answer keys as published by <strong className="font-semibold text-slate-900 dark:text-slate-50">RPSC / RSSB (RSMSSB)</strong> and cross-checked against the official keys before publishing (page-wise verification status updated Dec 2026). Explanations are written in Hindi and English by the DishaPYQ editorial team; where a key is revised by the board, the vault copy is corrected and re-verified.
            </p>
            <p className="text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] text-pretty">
              Found an error in a question or answer key? Report it from the <a href="/contact" onClick={(e) => navigateInApp("/contact", e)} className="text-disha-purple dark:text-disha-purple-light font-semibold underline underline-offset-2 decoration-disha-purple/40 hover:decoration-disha-purple">Contact page</a> with the question link — verified corrections are applied to the live question bank. Exam pattern, syllabus and dates always follow the latest official RPSC / RSSB notification; this platform is an independent practice resource and is not affiliated with any examination board.
            </p>
          </div>
        </section>

        {/* 7. Important Disclaimer */}
        <section className="bg-amber-50/90 dark:bg-amber-950/35 rounded-3xl p-5 sm:p-6 space-y-2">
          <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200">
            <ShieldAlert className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
            <h2 className="text-base font-bold tracking-[-0.01em] text-amber-950 dark:text-amber-100">
              Important Disclaimer
            </h2>
          </div>
          <p className="text-sm text-amber-950/90 dark:text-amber-100/90 leading-[1.65] max-w-[65ch] text-pretty">
            Disha PYQ is an independent educational practice platform. Unless explicitly stated, it is not affiliated with or endorsed by any government authority, examination board, or recruitment organization. Users should verify official examination notifications, syllabi, and rules through the relevant official sources.
          </p>
        </section>

        {/* 8. Get Started with Disha PYQ (Bottom CTA) */}
        <section className="bg-gradient-to-br from-disha-purple to-disha-purple-deep text-white rounded-3xl p-6 sm:p-8 shadow-card space-y-4 text-center">
          <div className="space-y-2 max-w-md mx-auto">
            <h2 className="text-xl sm:text-2xl font-bold tracking-[-0.015em] text-balance">
              Get Started with Disha PYQ
            </h2>
            <p className="text-sm text-white/90 leading-[1.6] text-pretty">
              Make every practice session count. Explore Disha PYQ and take the next step toward your competitive exam goals.
            </p>
          </div>

          <div className="pt-1 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={onStartPracticing}
              className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 bg-white text-disha-purple-deep hover:bg-slate-100 font-semibold text-sm rounded-xl shadow-xs transition-ui active:scale-95 flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-disha-purple-deep"
            >
              <span>Start Practicing</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onNavigateHome}
              className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 bg-white/15 hover:bg-white/25 text-white font-semibold text-sm rounded-xl transition-ui active:scale-95 flex items-center justify-center gap-2 cursor-pointer border border-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-disha-purple-deep"
            >
              <Home className="w-4 h-4" aria-hidden="true" />
              <span>Back to Home</span>
            </button>
          </div>
        </section>

        {/* 9. Trust & Legal Navigation Links (Semantic Footer <a> Links) */}
        <footer aria-label="Legal and Info Footer" className="pt-4 border-t border-slate-200 dark:border-ink-600 text-center space-y-2">
          <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs font-medium text-slate-600 dark:text-slate-300">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigateHome();
              }}
              className="inline-flex items-center min-h-[44px] px-2 hover:text-disha-purple dark:hover:text-disha-purple-light transition-ui cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              Home
            </a>
            <span aria-hidden="true" className="text-slate-300 dark:text-ink-600">·</span>
            <a
              href="/privacy-policy"
              onClick={(e) => {
                e.preventDefault();
                if (onOpenPrivacyPolicy) onOpenPrivacyPolicy();
                else navigateInApp("/privacy-policy", e);
              }}
              className="inline-flex items-center min-h-[44px] px-2 hover:text-disha-purple dark:hover:text-disha-purple-light transition-ui cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              Privacy Policy
            </a>
            <span aria-hidden="true" className="text-slate-300 dark:text-ink-600">·</span>
            <a
              href="/terms-of-service"
              onClick={(e) => {
                e.preventDefault();
                if (onOpenTerms) onOpenTerms();
                else navigateInApp("/terms-of-service", e);
              }}
              className="inline-flex items-center min-h-[44px] px-2 hover:text-disha-purple dark:hover:text-disha-purple-light transition-ui cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              Terms &amp; Conditions
            </a>
            <span aria-hidden="true" className="text-slate-300 dark:text-ink-600">·</span>
            <a
              href="/contact"
              onClick={(e) => {
                e.preventDefault();
                if (onOpenContact) onOpenContact();
                else navigateInApp("/contact", e);
              }}
              className="inline-flex items-center min-h-[44px] px-2 hover:text-disha-purple dark:hover:text-disha-purple-light transition-ui cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              Contact Us
            </a>
            <span aria-hidden="true" className="text-slate-300 dark:text-ink-600">·</span>
            <a
              href="/disclaimer"
              onClick={(e) => {
                e.preventDefault();
                if (onOpenDisclaimer) onOpenDisclaimer();
                else navigateInApp("/disclaimer", e);
              }}
              className="inline-flex items-center min-h-[44px] px-2 hover:text-disha-purple dark:hover:text-disha-purple-light transition-ui cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              Disclaimer
            </a>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            © 2026 Disha PYQ. All rights reserved. Competitive Exam Preparation Platform.
          </p>
        </footer>
      </article>
    </div>
  );
};
