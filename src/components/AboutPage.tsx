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
    <div className="min-h-full bg-[#F8FAFC] dark:bg-ink-900 text-slate-900 dark:text-slate-50 flex flex-col pb-24 select-text">
      {/* Top Header / Navigation Bar */}
            <LegalPageHeader
        title="About Disha PYQ"
        onNavigateHome={onNavigateHome}
        variant="horizontal"
        showClose={false}
      />

      {/* Main Content Area */}
      <div className="max-w-2xl mx-auto w-full px-4 pt-6 space-y-6">
        {/* 1. Hero & Welcome Section */}
        <section className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-7 border border-slate-200 dark:border-ink-600 shadow-2xs space-y-4">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-disha-purple/10 dark:bg-disha-purple/20 border border-disha-purple/20 dark:border-disha-purple-light/30 text-disha-purple dark:text-disha-purple-light text-[12px] font-semibold uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5" />
            <span>About Disha PYQ</span>
          </div>

          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-50 tracking-tight leading-snug">
            Welcome to Disha PYQ — Previous Year Questions &amp; Precision Learning!
          </h1>

          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed font-normal">
            <strong>DishaPYQ</strong> is a <strong>100% Free (₹0)</strong>, bilingual (Hindi &amp; English) online practice platform and Android app (<code>com.rajexam.prep</code>) for{" "}
            <a href="/exam/ras" onClick={(e) => navigateInApp("/exam/ras", e)} className="text-disha-purple dark:text-disha-purple-light font-bold underline">RPSC RAS</a>,{" "}
            <a href="/exam/reet" onClick={(e) => navigateInApp("/exam/reet", e)} className="text-disha-purple dark:text-disha-purple-light font-bold underline">REET (Level 1 &amp; 2)</a>,{" "}
            <a href="/exam/cet" onClick={(e) => navigateInApp("/exam/cet", e)} className="text-disha-purple dark:text-disha-purple-light font-bold underline">RSSB Rajasthan CET</a>,{" "}
            <a href="/exam/patwar" onClick={(e) => navigateInApp("/exam/patwar", e)} className="text-disha-purple dark:text-disha-purple-light font-bold underline">Patwar</a>,{" "}
            <a href="/exam/rajasthan-police" onClick={(e) => navigateInApp("/exam/rajasthan-police", e)} className="text-disha-purple dark:text-disha-purple-light font-bold underline">Police Constable/SI</a>,{" "}
            <a href="/exam/high-court-ldc" onClick={(e) => navigateInApp("/exam/high-court-ldc", e)} className="text-disha-purple dark:text-disha-purple-light font-bold underline">High Court LDC</a>,{" "}
            <a href="/exam/ssc" onClick={(e) => navigateInApp("/exam/ssc", e)} className="text-disha-purple dark:text-disha-purple-light font-bold underline">SSC</a>, and{" "}
            <a href="/exam/upsc" onClick={(e) => navigateInApp("/exam/upsc", e)} className="text-disha-purple dark:text-disha-purple-light font-bold underline">UPSC Prelims</a>. Aspirants practice{" "}
            <a href="/topics" onClick={(e) => navigateInApp("/topics", e)} className="text-disha-purple dark:text-disha-purple-light font-bold underline">16,004 topic-wise bilingual MCQs</a>{" "}
            across 7 subjects,{" "}
            <a href="/pyq-vault" onClick={(e) => navigateInApp("/pyq-vault", e)} className="text-disha-purple dark:text-disha-purple-light font-bold underline">Official Previous Year Question Papers (PYQs)</a>,{" "}
            <a href="/test-series" onClick={(e) => navigateInApp("/test-series", e)} className="text-disha-purple dark:text-disha-purple-light font-bold underline">full-length exam test series</a>,{" "}
            with verified board answer keys, Mistake Bank spaced repetition, offline PWA caching, and{" "}
            <a href="/live-tests" onClick={(e) => navigateInApp("/live-tests", e)} className="text-disha-purple dark:text-disha-purple-light font-bold underline">5th Option (E) OMR mock tests</a>. All practice features are <strong>100% Free (₹0)</strong> with no paid subscription required — view our{" "}
            <a href="/pricing" onClick={(e) => navigateInApp("/pricing", e)} className="text-disha-purple dark:text-disha-purple-light font-bold underline">free plan &amp; pricing overview</a>{" "}
            or <a href="https://dishapyq.online/compare" className="text-disha-purple dark:text-disha-purple-light font-bold underline">compare Rajasthan PYQ platforms</a>. Note: DishaPYQ is an independent digital practice app and is not affiliated with Disha Publication or any government board.
          </p>

          <div className="pt-2 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={onStartPracticing}
              className="min-h-[44px] px-5 py-2.5 bg-disha-purple hover:bg-disha-purple-deep text-white font-bold text-xs rounded-xl shadow-sm transition-ui active:scale-95 flex items-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              <span>Start Practicing</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onNavigateHome}
              className="min-h-[44px] px-4 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-ink-700 dark:hover:bg-ink-600 text-slate-900 dark:text-slate-50 font-bold text-xs rounded-xl transition-ui active:scale-95 flex items-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              <Home className="w-4 h-4" />
              <span>Explore Homepage</span>
            </button>
          </div>
        </section>

        {/* 2. Our Mission */}
        <section className="bg-slate-100 dark:bg-ink-800 rounded-3xl p-5 sm:p-6 border border-slate-200 dark:border-ink-600 shadow-2xs space-y-2.5">
          <div className="flex items-center gap-2 text-disha-purple dark:text-disha-purple-light">
            <Target className="w-5 h-5" />
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50">
              Our Mission
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Our mission is to make quality bilingual practice resources accessible to every aspirant and help them build exam confidence through consistent practice, self-assessment, and continuous improvement.
          </p>
        </section>

        {/* 3. What We Offer */}
        <section className="space-y-3.5">
          <div className="px-1">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-50 tracking-tight">
              What We Offer
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Available features and study modules on the Disha PYQ platform:
            </p>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 shadow-2xs">
            <table className="w-full text-left border-collapse text-xs">
              <caption className="sr-only">DishaPYQ Platform Features and 100% Free Access Overview</caption>
              <thead>
                <tr className="bg-slate-50 dark:bg-ink-700 border-b border-slate-200 dark:border-ink-600 text-slate-900 dark:text-slate-50">
                  <th scope="col" className="py-2.5 px-3 font-semibold">Feature / Rule</th>
                  <th scope="col" className="py-2.5 px-3 font-semibold">Access &amp; Price</th>
                  <th scope="col" className="py-2.5 px-3 font-semibold">Live Coverage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-ink-600 text-slate-700 dark:text-slate-200">
                <tr>
                  <th scope="row" className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">Topic-Wise Bilingual MCQs</th>
                  <td className="py-2.5 px-3">100% Free (₹0)</td>
                  <td className="py-2.5 px-3">16,004 MCQs across 7 Rajasthan GK &amp; Science subjects</td>
                </tr>
                <tr>
                  <th scope="row" className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">Official PYQ Vault</th>
                  <td className="py-2.5 px-3">100% Free (₹0)</td>
                  <td className="py-2.5 px-3">6 CET 12th Level official papers (719 questions) live; more being uploaded</td>
                </tr>
                <tr>
                  <th scope="row" className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">5th Option (E) OMR &amp; -1/3rd Marking</th>
                  <td className="py-2.5 px-3">100% Free (₹0)</td>
                  <td className="py-2.5 px-3">Timed live mock tests, Mistake Bank &amp; AI Doubt Tutor</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {offerings.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="bg-white dark:bg-ink-800 rounded-2xl p-4 border border-slate-200 dark:border-ink-600 shadow-2xs flex items-start gap-3 hover:border-disha-purple dark:hover:border-disha-purple-light transition-colors"
                >
                  <div className={`p-2 rounded-xl shrink-0 ${item.bg} ${item.color} ${item.border} border`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-50">
                      {item.title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-snug">
                      {item.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 4. Our Vision */}
        <section className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-6 border border-slate-200 dark:border-ink-600 shadow-2xs space-y-2.5">
          <div className="flex items-center gap-2 text-disha-purple dark:text-disha-purple-light">
            <Eye className="w-5 h-5" />
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50">
              Our Vision
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            We envision a learning platform where students can practice authentic previous year questions, track progress, identify weak areas, and master their examinations with speed and precision.
          </p>
        </section>

        {/* 5. Why Choose Disha PYQ? — Q&A */}
        <section className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-6 border border-slate-200 dark:border-ink-600 shadow-2xs space-y-3.5">
          <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="w-5 h-5" />
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50">
              Frequently Asked Questions (Why Choose DishaPYQ?)
            </h2>
          </div>

          <div className="space-y-3 pt-1">
            <div>
              <h3 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
                Which exams are supported on DishaPYQ?
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                DishaPYQ covers RPSC RAS, REET (Level 1 &amp; 2), Rajasthan CET, Patwar, Police Constable/SI, 1st/2nd Grade Teacher, High Court LDC, SSC, and UPSC Prelims.
              </p>
            </div>
            <div>
              <h3 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
                Does DishaPYQ work offline and support bilingual Hindi &amp; English?
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                Yes. Questions, options, and solutions support Hindi and English, and IndexedDB caching enables offline revision across mobile and web devices.
              </p>
            </div>
            <div>
              <h3 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
                Is DishaPYQ 100% free to use?
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                Yes. DishaPYQ is currently 100% Free (₹0) with no paid subscription required — all 16,004 topic-wise bilingual MCQs, Official PYQ Vault papers, 5th Option (E) OMR mock tests, Mistake Bank, and AI explanations are free.
              </p>
            </div>
            <div>
              <h3 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
                Is DishaPYQ affiliated with Disha Publication or any government exam board?
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                No. DishaPYQ (<code>dishapyq.online</code> and Android app{" "}
                <a href="https://play.google.com/store/apps/details?id=com.rajexam.prep" target="_blank" rel="noopener noreferrer" className="text-disha-purple dark:text-disha-purple-light font-semibold underline">com.rajexam.prep</a>) is an independent digital practice platform, not affiliated with Disha Publication, RPSC, or RSSB. Official updates are shared via{" "}
                <a href="https://t.me/disha2020_official" target="_blank" rel="noopener noreferrer" className="text-disha-purple dark:text-disha-purple-light font-semibold underline">t.me/disha2020_official</a>.
              </p>
            </div>
          </div>

          <ul className="space-y-2 pt-2 border-t border-slate-100 dark:border-ink-600">
            {whyChoosePoints.map((point) => (
              <li key={point} className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                <span className="p-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5">
                  <Check className="w-3 h-3 stroke-[3]" />
                </span>
                <span className="leading-relaxed">{point}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* 6. Our Commitment */}
        <section className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-6 border border-slate-200 dark:border-ink-600 shadow-2xs space-y-2.5">
          <div className="flex items-center gap-2 text-disha-purple dark:text-disha-purple-light">
            <HeartHandshake className="w-5 h-5" />
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50">
              Our Commitment
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            At Disha PYQ, we aim to provide an authentic, high-speed, and accessible learning experience. We continuously update our question repository with verified answer keys, detailed explanations, and performance metrics.
          </p>
        </section>

        {/* 6B. Source & Verification (E-E-A-T) */}
        <section className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-6 border border-slate-200 dark:border-ink-600 shadow-2xs space-y-2.5">
          <div className="flex items-center gap-2 text-disha-purple dark:text-disha-purple-light">
            <ShieldAlert className="w-5 h-5" />
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50">
              Source &amp; Verification Policy
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Previous year papers (PYQs) hosted in the <a href="/pyq-vault" onClick={(e) => navigateInApp("/pyq-vault", e)} className="text-disha-purple dark:text-disha-purple-light font-bold underline">Official PYQ Vault</a> are taken from papers and answer keys as published by <strong>RPSC / RSSB (RSMSSB)</strong> and cross-checked against the official keys before publishing (page-wise verification status updated Dec 2026). Explanations are written in Hindi and English by the DishaPYQ editorial team; where a key is revised by the board, the vault copy is corrected and re-verified.
          </p>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Found an error in a question or answer key? Report it from the <a href="/contact" onClick={(e) => navigateInApp("/contact", e)} className="text-disha-purple dark:text-disha-purple-light font-bold underline">Contact page</a> with the question link — verified corrections are applied to the live question bank. Exam pattern, syllabus and dates always follow the latest official RPSC / RSSB notification; this platform is an independent practice resource and is not affiliated with any examination board.
          </p>
        </section>

        {/* 7. Important Disclaimer */}
        <section className="bg-slate-100 dark:bg-ink-800 rounded-3xl p-5 sm:p-6 border border-disha-purple/25 dark:border-disha-purple-light/25 shadow-2xs space-y-2.5">
          <div className="flex items-center gap-2 text-disha-purple dark:text-disha-purple-light">
            <ShieldAlert className="w-5 h-5 shrink-0" />
            <h2 className="text-sm sm:text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50">
              Important Disclaimer
            </h2>
          </div>
          <p className="text-xs sm:text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Disha PYQ is an independent educational practice platform. Unless explicitly stated, it is not affiliated with or endorsed by any government authority, examination board, or recruitment organization. Users should verify official examination notifications, syllabi, and rules through the relevant official sources.
          </p>
        </section>

        {/* 8. Get Started with Disha PYQ (Bottom CTA) */}
        <section className="bg-gradient-to-br from-disha-purple to-disha-purple-deep text-white rounded-3xl p-6 sm:p-8 shadow-md space-y-4 text-center">
          <div className="space-y-1.5 max-w-md mx-auto">
            <h2 className="text-lg sm:text-xl font-bold tracking-tight">
              Get Started with Disha PYQ
            </h2>
            <p className="text-xs sm:text-sm text-white/90 leading-relaxed">
              Make every practice session count. Explore Disha PYQ and take the next step toward your competitive exam goals.
            </p>
          </div>

          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={onStartPracticing}
              className="w-full sm:w-auto min-h-[44px] px-6 py-3 bg-white text-disha-purple hover:bg-slate-100 font-semibold text-xs sm:text-sm rounded-xl shadow-md transition-ui active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Start Practicing</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onNavigateHome}
              className="w-full sm:w-auto min-h-[44px] px-5 py-3 bg-white/10 hover:bg-white/20 text-white font-bold text-xs sm:text-sm rounded-xl transition-ui active:scale-95 flex items-center justify-center gap-2 cursor-pointer border border-white/20"
            >
              <Home className="w-4 h-4" />
              <span>Back to Home</span>
            </button>
          </div>
        </section>

        {/* 9. Trust & Legal Navigation Links (Semantic Footer <a> Links) */}
        <footer aria-label="Legal and Info Footer" className="pt-4 border-t border-slate-200 dark:border-ink-600 text-center space-y-3">
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigateHome();
              }}
              className="hover:text-disha-purple dark:hover:text-disha-purple-light transition-colors cursor-pointer"
            >
              Home
            </a>
            <span>•</span>
            <a
              href="/privacy-policy"
              onClick={(e) => {
                e.preventDefault();
                if (onOpenPrivacyPolicy) onOpenPrivacyPolicy();
                else navigateInApp("/privacy-policy", e);
              }}
              className="hover:text-disha-purple dark:hover:text-disha-purple-light transition-colors cursor-pointer"
            >
              Privacy Policy
            </a>
            <span>•</span>
            <a
              href="/terms-of-service"
              onClick={(e) => {
                e.preventDefault();
                if (onOpenTerms) onOpenTerms();
                else navigateInApp("/terms-of-service", e);
              }}
              className="hover:text-disha-purple dark:hover:text-disha-purple-light transition-colors cursor-pointer"
            >
              Terms &amp; Conditions
            </a>
            <span>•</span>
            <a
              href="/contact"
              onClick={(e) => {
                e.preventDefault();
                if (onOpenContact) onOpenContact();
                else navigateInApp("/contact", e);
              }}
              className="hover:text-disha-purple dark:hover:text-disha-purple-light transition-colors cursor-pointer"
            >
              Contact Us
            </a>
            <span>•</span>
            <a
              href="/disclaimer"
              onClick={(e) => {
                e.preventDefault();
                if (onOpenDisclaimer) onOpenDisclaimer();
                else navigateInApp("/disclaimer", e);
              }}
              className="hover:text-disha-purple dark:hover:text-disha-purple-light transition-colors cursor-pointer"
            >
              Disclaimer
            </a>
          </div>

          <p className="text-[12px] text-slate-500 dark:text-slate-400">
            © 2026 Disha PYQ. All rights reserved. Competitive Exam Preparation Platform.
          </p>
        </footer>
      </div>
    </div>
  );
};
