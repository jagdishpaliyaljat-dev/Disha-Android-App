import React, { useState } from "react";
import {
  ArrowRight,
  FileText,
  ShieldCheck,
  Scale,
  BookOpen,
  UserCheck,
  AlertTriangle,
  Copyright,
  MessageSquare,
  Award,
  CreditCard,
  ExternalLink,
  Server,
  HelpCircle,
  ShieldAlert,
  Gavel,
  RefreshCw,
  Mail,
  Home,
  CheckCircle2,
  Lock,
  Check,
  Info,
} from "lucide-react";
import { LegalPageHeader } from "./legal/LegalPageHeader";

interface TermsOfServicePageProps {
  onNavigateHome: () => void;
  onStartPracticing: () => void;
  onOpenAbout?: () => void;
  onOpenPrivacyPolicy?: () => void;
  onOpenContact?: () => void;
  onOpenDisclaimer?: () => void;
}

export const TermsOfServicePage: React.FC<TermsOfServicePageProps> = ({
  onNavigateHome,
  onStartPracticing,
  onOpenAbout,
  onOpenPrivacyPolicy,
  onOpenContact,
  onOpenDisclaimer,
}) => {
  const [activeSectionId, setActiveSectionId] = useState<string>("");

  const sections = [
    { id: "about-disha", num: "01", title: "About DishaPYQ", icon: BookOpen },
    { id: "eligibility", num: "02", title: "Eligibility & User Responsibilities", icon: UserCheck },
    { id: "educational-disclaimer", num: "03", title: "Educational Purpose & Disclaimer", icon: AlertTriangle },
    { id: "user-accounts", num: "04", title: "User Accounts", icon: Lock },
    { id: "acceptable-use", num: "05", title: "Acceptable Use", icon: ShieldCheck },
    { id: "intellectual-property", num: "06", title: "Intellectual Property Rights", icon: Copyright },
    { id: "user-submissions", num: "07", title: "User Content & Feedback", icon: MessageSquare },
    { id: "practice-tests", num: "08", title: "Practice Questions, Mock Tests & Scores", icon: Award },
    { id: "third-party", num: "09", title: "Third-Party Services & Links", icon: ExternalLink },
    { id: "service-availability", num: "10", title: "Service Availability & Modifications", icon: Server },
    { id: "disclaimer-warranties", num: "11", title: "Disclaimer of Warranties", icon: HelpCircle },
    { id: "limitation-liability", num: "12", title: "Limitation of Liability", icon: ShieldAlert },
    { id: "indemnification", num: "13", title: "Indemnification", icon: Scale },
    { id: "governing-law", num: "14", title: "Governing Law & Disputes", icon: Gavel },
    { id: "changes-terms", num: "15", title: "Changes to These Terms", icon: RefreshCw },
    { id: "contact-info", num: "16", title: "Contact Information", icon: Mail },
  ];

  const scrollToSection = (id: string) => {
    setActiveSectionId(id);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div className="min-h-full bg-disha-bg-light dark:bg-ink-900 text-slate-900 dark:text-slate-50 flex flex-col pb-24 select-text">
      {/* Top Header / Sticky Navigation Bar */}
      <LegalPageHeader
        title="Terms of Service"
        onNavigateHome={onNavigateHome}
        variant="stacked"
        showClose={true}
      />

      {/* Main Content Container */}
      <article className="w-full max-w-3xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8 space-y-5 sm:space-y-6">
        {/* Hero Section */}
        <section className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-ink-600 shadow-card space-y-5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-disha-purple/10 dark:bg-disha-purple/20 rounded-full text-xs font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
            <Scale className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Legal Agreement &amp; User Terms</span>
          </div>

          <div className="space-y-2.5">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.02em] leading-[1.2] text-slate-900 dark:text-slate-50 text-balance">
              Terms of Service
            </h1>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 tabular-nums">
              <span>Last Updated: October 26, 2026</span>
              <span aria-hidden="true" className="text-slate-300 dark:text-ink-600">·</span>
              <span className="break-all">https://dishapyq.online/terms-of-service</span>
            </div>
          </div>

          <div className="p-4 sm:p-5 bg-disha-bg-light/80 dark:bg-ink-700/60 rounded-2xl text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] space-y-2.5">
            <p className="max-w-[65ch] text-pretty">
              <strong className="font-semibold text-slate-900 dark:text-slate-50">Welcome to DishaPYQ.</strong> These Terms of Service (&quot;Terms&quot;) govern your access to and use of the DishaPYQ website, available at{" "}
              <a href="https://dishapyq.online" className="text-disha-purple dark:text-disha-purple-light underline underline-offset-2 font-semibold">https://dishapyq.online</a>, and the educational services, multiple-choice questions, and mock test features provided through the platform.
            </p>
            <p className="text-sm font-medium text-slate-800 dark:text-slate-100 max-w-[65ch] text-pretty">
              By accessing or using DishaPYQ, you agree to these Terms. If you do not agree, please discontinue using the platform.
            </p>
          </div>

          {/* Quick Jump / Table of Contents */}
          <nav aria-label="Table of contents" className="pt-5 border-t border-slate-100 dark:border-ink-600/70">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
                Table of Contents
              </h2>
              <span className="text-xs font-semibold text-disha-purple dark:text-disha-purple-light tabular-nums">
                16 sections · Tap to jump
              </span>
            </div>
            <ol className="grid grid-cols-1 sm:grid-cols-2 gap-1">
              {sections.map((sec) => {
                const isSelected = activeSectionId === sec.id;
                return (
                  <li key={sec.id}>
                    <button
                      type="button"
                      onClick={() => scrollToSection(sec.id)}
                      className={`w-full flex items-center min-h-[44px] gap-2.5 px-3 py-2 rounded-xl text-left text-sm leading-snug transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple dark:focus-visible:ring-disha-purple-light ${
                        isSelected
                          ? "bg-disha-purple/10 dark:bg-disha-purple/25 text-disha-purple-deep dark:text-disha-purple-light font-semibold"
                          : "text-slate-700 dark:text-slate-200 font-medium hover:bg-disha-bg-light dark:hover:bg-ink-700/60 hover:text-disha-purple dark:hover:text-disha-purple-light"
                      }`}
                    >
                      <span className={`text-xs tabular-nums font-semibold w-6 shrink-0 ${
                        isSelected
                          ? "text-disha-purple dark:text-disha-purple-light"
                          : "text-slate-500 dark:text-slate-400"
                      }`}>
                        {sec.num}
                      </span>
                      <span className="min-w-0 flex-1">{sec.title}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>
        </section>

        {/* Section 1: About DishaPYQ */}
        <section
          id="about-disha"
          className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-ink-600 shadow-card space-y-4 scroll-mt-24"
        >
          <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
            <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
              <BookOpen className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                Section 01
              </span>
              <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                About DishaPYQ
              </h2>
            </div>
          </div>

          <div className="space-y-3.5 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch]">
            <p className="text-pretty">
              DishaPYQ is an online educational platform designed to help users practice multiple-choice questions (MCQs), take available mock tests, review answers, and improve their subject knowledge.
            </p>
            <p className="text-pretty">
              The features available to each user may depend on the current functionality of the platform.
            </p>
            <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/35 text-amber-950 dark:text-amber-100">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-1 text-amber-700 dark:text-amber-300" aria-hidden="true" />
                <p className="text-sm leading-[1.6] text-pretty">
                  <strong className="font-semibold">Independent Platform Notice:</strong> DishaPYQ is an independent educational platform and is not affiliated with or endorsed by any government authority, examination board, or recruitment organization unless explicitly stated.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Eligibility and User Responsibilities */}
        <section
          id="eligibility"
          className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-ink-600 shadow-card space-y-4 scroll-mt-24"
        >
          <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
            <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
              <UserCheck className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                Section 02
              </span>
              <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                Eligibility and User Responsibilities
              </h2>
            </div>
          </div>

          <div className="space-y-3.5 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch]">
            <p className="font-semibold text-slate-900 dark:text-slate-50">
              By using DishaPYQ, you agree that:
            </p>
            <ul className="space-y-2.5">
              {[
                "You will provide accurate information when creating an account, where registration is required.",
                "You will use the platform in compliance with applicable laws.",
                "You will keep your account credentials confidential.",
                "You will not impersonate another person or misuse another user's account.",
                "You will not use the platform for fraudulent, unlawful, or harmful activities.",
                "You will not knowingly submit false information or interfere with the proper operation of the website.",
              ].map((item, idx) => (
                <li key={idx} className="flex items-start gap-2.5 leading-[1.62]">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-1" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <p className="px-4 py-3 bg-slate-50 dark:bg-ink-700/50 rounded-xl text-sm leading-[1.6] text-slate-600 dark:text-slate-300 text-pretty">
              <strong className="font-semibold text-slate-900 dark:text-slate-100">Legal Eligibility:</strong> If you are not legally eligible to agree to these Terms independently, you must use the platform with the involvement of a parent or legal guardian where required by applicable law.
            </p>
          </div>
        </section>

        {/* Section 3: Educational Purpose and Disclaimer */}
        <section
          id="educational-disclaimer"
          className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-ink-600 shadow-card space-y-4 scroll-mt-24"
        >
          <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                Section 03
              </span>
              <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                Educational Purpose and Disclaimer
              </h2>
            </div>
          </div>

          <div className="space-y-3.5 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch]">
            <p className="text-pretty">
              DishaPYQ is intended to support learning, practice, revision, and self-assessment.
            </p>
            <p className="text-pretty">
              Our questions, explanations, mock tests, and other educational materials are provided for informational and educational purposes.
            </p>
            <p className="text-pretty">
              Although we aim to maintain accuracy and quality, we do not guarantee that every question, answer, explanation, or reference will always be complete, current, or error-free.
            </p>
            <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/35 text-amber-950 dark:text-amber-100 space-y-1.5 text-sm leading-[1.6]">
              <p className="font-semibold">
                Independent Verification Required
              </p>
              <p className="text-pretty">
                Users should independently verify important information using authoritative sources, especially when preparing for competitive examinations.
              </p>
              <p className="font-semibold text-amber-950 dark:text-amber-50 pt-0.5 text-pretty">
                DishaPYQ does not guarantee exam qualification, selection, employment, admission, or any particular academic result.
              </p>
            </div>
          </div>
        </section>

        {/* Section 4: User Accounts */}
        <section
          id="user-accounts"
          className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-ink-600 shadow-card space-y-4 scroll-mt-24"
        >
          <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
            <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
              <Lock className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                Section 04
              </span>
              <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                User Accounts
              </h2>
            </div>
          </div>

          <div className="space-y-3.5 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch]">
            <p>Certain features may require you to register for an account.</p>
            <p className="font-semibold text-slate-900 dark:text-slate-50">You are responsible for:</p>
            <ul className="space-y-2.5">
              {[
                "Providing accurate registration information.",
                "Maintaining the security of your account.",
                "Keeping your login credentials private.",
                "Informing us of suspected unauthorized access immediately.",
                "Ensuring that activity carried out through your account complies with these Terms.",
              ].map((item, idx) => (
                <li key={idx} className="flex items-start gap-2.5 leading-[1.62]">
                  <Check className="w-4 h-4 text-disha-purple dark:text-disha-purple-light shrink-0 mt-1" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <p className="text-pretty">
              We may restrict or suspend accounts where reasonably necessary to protect the platform, its users, or its services, subject to applicable law.
            </p>
            <p className="text-pretty">
              If account deletion is available, users may use the designated account settings or contact our support team for assistance.
            </p>
          </div>
        </section>

        {/* Section 5: Acceptable Use */}
        <section
          id="acceptable-use"
          className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-ink-600 shadow-card space-y-4 scroll-mt-24"
        >
          <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
            <div className="w-9 h-9 rounded-xl bg-rose-500/10 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                Section 05
              </span>
              <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                Acceptable Use
              </h2>
            </div>
          </div>

          <div className="space-y-3.5 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch]">
            <p className="font-semibold text-slate-900 dark:text-slate-50">You agree not to:</p>
            <ul className="space-y-2.5">
              {[
                "Attempt unauthorized access to the website, server, accounts, or databases.",
                "Scrape, copy, reproduce, aggregate, or extract platform content using automated means (such as bots, spiders, or scrapers) without express written permission.",
                "Interfere with or disrupt the security, integrity, or performance of the website.",
                "Upload or transmit malware, viruses, malicious code, or disruptive technologies.",
                "Use the platform to distribute unsolicited promotional material, spam, or chain letters.",
                "Reverse engineer, decompile, or attempt to extract source code from the platform, except where permitted by applicable law.",
                "Engage in any activity that burdens or impairs website functionality or other users' enjoyment of the services.",
              ].map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 leading-[1.62]"
                >
                  <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-1" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Section 6: Intellectual Property Rights */}
        <section
          id="intellectual-property"
          className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-ink-600 shadow-card space-y-4 scroll-mt-24"
        >
          <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
            <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
              <Copyright className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                Section 06
              </span>
              <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                Intellectual Property Rights
              </h2>
            </div>
          </div>

          <div className="space-y-3.5 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch]">
            <p className="text-pretty">
              The platform, including its software, layout, user interface design, logo, branding, text, MCQ test structures, and materials, is protected by intellectual property rights owned by DishaPYQ or used under lawful authorization.
            </p>
            <p className="text-pretty">
              Subject to your compliance with these Terms, DishaPYQ grants you a limited, non-exclusive, non-transferable, and revocable license to access and use the platform for your personal, non-commercial educational practice.
            </p>
            <p className="px-4 py-3 bg-slate-50 dark:bg-ink-700/50 rounded-xl text-sm leading-[1.6] text-slate-700 dark:text-slate-200 text-pretty">
              <strong className="font-semibold text-slate-900 dark:text-slate-50">Restrictions:</strong> Except as expressly permitted, you must not copy, reproduce, modify, distribute, sell, publish, or create derivative works from platform content without prior written permission from DishaPYQ.
            </p>
          </div>
        </section>

        {/* Section 7: User Content and Feedback */}
        <section
          id="user-submissions"
          className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-ink-600 shadow-card space-y-4 scroll-mt-24"
        >
          <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
            <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
              <MessageSquare className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                Section 07
              </span>
              <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                User Content and Feedback
              </h2>
            </div>
          </div>

          <div className="space-y-3.5 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch]">
            <p className="text-pretty">
              If you submit questions, corrections, feedback, suggestions, or comments to DishaPYQ, you grant us a perpetual, worldwide, non-exclusive, royalty-free license to use, adapt, publish, and implement your suggestions to improve the platform.
            </p>
            <p className="text-pretty">
              You confirm that any content or suggestion you submit does not violate the intellectual property or legal rights of any third party.
            </p>
          </div>
        </section>

        {/* Section 8: Practice Questions, Mock Tests, and Scores */}
        <section
          id="practice-tests"
          className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-ink-600 shadow-card space-y-4 scroll-mt-24"
        >
          <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
            <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
              <Award className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                Section 08
              </span>
              <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                Practice Questions, Mock Tests, and Scores
              </h2>
            </div>
          </div>

          <div className="space-y-3.5 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch]">
            <p className="text-pretty">
              Practice tests, scoring metrics, test timers, wrong answer reviews, and performance reports are designed strictly for personal study and self-assessment purposes.
            </p>
            <p className="text-pretty">
              Scoring on DishaPYQ reflects your performance on simulated practice questions and does not guarantee or determine official exam results, merit percentiles, or qualification cutoffs.
            </p>
            <p className="text-pretty">
              We reserve the right to add, update, revise, or retire questions and test categories at any time to maintain curriculum quality and accuracy.
            </p>
          </div>
        </section>

        {/* Section 09: Third-Party Services and External Links */}
        <section
          id="third-party"
          className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-ink-600 shadow-card space-y-4 scroll-mt-24"
        >
          <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
            <div className="w-9 h-9 rounded-xl bg-sky-500/10 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
              <ExternalLink className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                Section 09
              </span>
              <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                Third-Party Services and External Links
              </h2>
            </div>
          </div>

          <div className="space-y-3.5 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch]">
            <p className="text-pretty">
              DishaPYQ may contain links to external websites, third-party authentication services, or study references that are not operated or controlled by DishaPYQ.
            </p>
            <p className="text-pretty">
              We do not endorse and are not responsible for the content, privacy policies, practices, or availability of any third-party websites or services. Accessing third-party resources is entirely at your own discretion and risk.
            </p>
          </div>
        </section>

        {/* Section 10: Service Availability, Modifications, and Termination */}
        <section
          id="service-availability"
          className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-ink-600 shadow-card space-y-4 scroll-mt-24"
        >
          <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
            <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
              <Server className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                Section 10
              </span>
              <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                Service Availability, Modifications, and Termination
              </h2>
            </div>
          </div>

          <div className="space-y-3.5 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch]">
            <p className="text-pretty">
              We continuously strive to maintain uninterrupted service, but we do not guarantee that the website will always be available, secure, error-free, or free of technical interruptions.
            </p>
            <p className="text-pretty">
              We may modify, suspend, update, or discontinue features or the platform at any time, with or without notice, for maintenance, security, or platform improvements.
            </p>
            <p className="text-pretty">
              We reserve the right to suspend or terminate user accounts or access to the platform for violations of these Terms, abusive conduct, or compliance with legal mandates.
            </p>
          </div>
        </section>

        {/* Section 11: Disclaimer of Warranties */}
        <section
          id="disclaimer-warranties"
          className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-ink-600 shadow-card space-y-4 scroll-mt-24"
        >
          <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
            <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
              <HelpCircle className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                Section 11
              </span>
              <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                Disclaimer of Warranties
              </h2>
            </div>
          </div>

          <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-ink-700/50 space-y-2.5 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch]">
            <p className="font-semibold text-slate-900 dark:text-slate-50 text-base">
              &quot;As Is&quot; and &quot;As Available&quot; Basis
            </p>
            <p className="text-pretty">
              To the maximum extent permitted by applicable law, DishaPYQ and its services are provided on an &quot;AS IS&quot; and &quot;AS AVAILABLE&quot; basis without warranties of any kind, whether express, implied, statutory, or otherwise.
            </p>
            <p className="text-pretty">
              We disclaim all warranties, including but not limited to implied warranties of merchantability, fitness for a particular purpose, and non-infringement.
            </p>
          </div>
        </section>

        {/* Section 12: Limitation of Liability */}
        <section
          id="limitation-liability"
          className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-ink-600 shadow-card space-y-4 scroll-mt-24"
        >
          <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                Section 12
              </span>
              <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                Limitation of Liability
              </h2>
            </div>
          </div>

          <div className="space-y-3.5 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch]">
            <p className="text-pretty">
              To the maximum extent permitted by applicable law, DishaPYQ, its operators, affiliates, and representatives shall not be liable for any indirect, incidental, consequential, special, or exemplary damages, or any loss of profits, data, opportunities, or academic outcomes arising out of your access to or use of the platform.
            </p>
            <p className="text-pretty">
              Where liability cannot be excluded by law, DishaPYQ&apos;s aggregate liability for all claims arising out of these Terms or use of the platform shall be limited to <strong className="font-semibold text-slate-900 dark:text-slate-50 tabular-nums">INR 500 / USD 10</strong>.
            </p>
          </div>
        </section>

        {/* Section 13: Indemnification */}
        <section
          id="indemnification"
          className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-ink-600 shadow-card space-y-4 scroll-mt-24"
        >
          <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
            <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
              <Scale className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                Section 13
              </span>
              <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                Indemnification
              </h2>
            </div>
          </div>

          <div className="space-y-3.5 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch]">
            <p className="text-pretty">
              You agree to defend, indemnify, and hold harmless DishaPYQ, its operators, and team members from and against any claims, damages, liabilities, costs, or expenses (including reasonable legal fees) arising from:
            </p>
            <ul className="space-y-2 pl-5 list-disc marker:text-disha-purple/70 dark:marker:text-disha-purple-light/80 leading-[1.62]">
              <li>Your violation of these Terms of Service.</li>
              <li>Your improper or unauthorized use of the platform.</li>
              <li>Your infringement of any third-party intellectual property or privacy rights.</li>
            </ul>
          </div>
        </section>

        {/* Section 14: Governing Law and Dispute Resolution */}
        <section
          id="governing-law"
          className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-ink-600 shadow-card space-y-4 scroll-mt-24"
        >
          <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
            <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
              <Gavel className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                Section 14
              </span>
              <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                Governing Law and Dispute Resolution
              </h2>
            </div>
          </div>

          <div className="space-y-3.5 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch]">
            <p className="text-pretty">
              These Terms shall be governed by and interpreted in accordance with the applicable laws of India, without regard to its conflict of law provisions.
            </p>
            <p className="text-pretty">
              Any disputes arising from or relating to these Terms or DishaPYQ services shall first be addressed through good-faith mutual discussion. If unresolved, the competent courts having jurisdiction over the platform operator shall have exclusive jurisdiction.
            </p>
          </div>
        </section>

        {/* Section 15: Changes to These Terms */}
        <section
          id="changes-terms"
          className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-ink-600 shadow-card space-y-4 scroll-mt-24"
        >
          <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
            <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
              <RefreshCw className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                Section 15
              </span>
              <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                Changes to These Terms
              </h2>
            </div>
          </div>

          <div className="space-y-3.5 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch]">
            <p className="text-pretty">
              DishaPYQ reserves the right to revise or update these Terms of Service at any time.
            </p>
            <p className="text-pretty">
              When changes are made, we will update the &quot;Last Updated&quot; date at the top of this page. Your continued use of the platform after revised Terms become effective constitutes your acceptance of the updated Terms.
            </p>
            <p className="text-pretty">
              We recommend reviewing this page periodically to stay informed about our terms and policies.
            </p>
          </div>
        </section>

        {/* Section 16: Contact Information */}
        <section
          id="contact-info"
          className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-ink-600 shadow-card space-y-4 scroll-mt-24"
        >
          <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
            <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
              <Mail className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                Section 16
              </span>
              <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                Contact Information
              </h2>
            </div>
          </div>

          <div className="space-y-4 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch]">
            <p className="text-pretty">
              If you have any questions, feedback, or concerns regarding these Terms of Service, please reach out to us:
            </p>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-ink-700/50 space-y-1">
                <dt className="text-xs font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">Website</dt>
                <dd>
                  <a
                    href="https://dishapyq.online"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm font-semibold text-disha-purple dark:text-disha-purple-light hover:underline underline-offset-2 inline-flex items-center gap-1.5 break-all"
                  >
                    <span>https://dishapyq.online</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </a>
                </dd>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-ink-700/50 space-y-1">
                <dt className="text-xs font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">Official Support Email</dt>
                <dd>
                  <a
                    href="mailto:contact@dishapyq.online"
                    className="text-sm font-semibold text-disha-purple dark:text-disha-purple-light hover:underline underline-offset-2 inline-flex items-center gap-1.5 break-all"
                  >
                    <span>contact@dishapyq.online</span>
                    <Mail className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </a>
                </dd>
              </div>
            </dl>

            <p className="text-xs leading-[1.6] text-slate-600 dark:text-slate-300">
              For privacy-related matters, please review our{" "}
              <button
                type="button"
                onClick={onOpenPrivacyPolicy}
                className="text-disha-purple dark:text-disha-purple-light underline underline-offset-2 font-semibold cursor-pointer transition-ui focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple rounded-sm"
              >
                Privacy Policy
              </button>
              .
            </p>
          </div>
        </section>

        {/* Bottom CTA Card */}
        <section className="bg-gradient-to-br from-disha-purple to-disha-purple-deep text-white rounded-3xl p-6 sm:p-8 shadow-card space-y-4 text-center">
          <div className="space-y-2 max-w-md mx-auto">
            <h2 className="text-xl sm:text-2xl font-bold tracking-[-0.015em] text-balance">
              Ready to Prepare for Your Exams?
            </h2>
            <p className="text-sm text-white/90 leading-[1.6] text-pretty">
              Start practicing multiple-choice questions, take simulated mock tests, and review performance analytics on DishaPYQ.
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

          <div className="pt-1 text-xs text-white/85 tabular-nums flex items-center justify-center gap-1.5">
            <span>Website:</span>
            <a
              href="https://dishapyq.online"
              target="_blank"
              rel="noopener noreferrer"
              className="text-white underline underline-offset-2 font-semibold hover:text-white/80 inline-flex items-center gap-1"
            >
              <span>https://dishapyq.online</span>
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
          </div>
        </section>

        {/* Trust & Legal Navigation Footer */}
        <footer aria-label="Legal and Info Footer" className="pt-4 border-t border-slate-200 dark:border-ink-600 text-center space-y-2">
          <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs font-medium text-slate-600 dark:text-slate-300">
            <button
              type="button"
              onClick={onNavigateHome}
              className="inline-flex items-center min-h-[44px] px-2 hover:text-disha-purple dark:hover:text-disha-purple-light transition-ui cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              Home
            </button>
            <span aria-hidden="true" className="text-slate-300 dark:text-ink-600">·</span>
            <button
              type="button"
              onClick={onOpenAbout}
              className="inline-flex items-center min-h-[44px] px-2 hover:text-disha-purple dark:hover:text-disha-purple-light transition-ui cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              About Us
            </button>
            <span aria-hidden="true" className="text-slate-300 dark:text-ink-600">·</span>
            <button
              type="button"
              onClick={onOpenPrivacyPolicy}
              className="inline-flex items-center min-h-[44px] px-2 hover:text-disha-purple dark:hover:text-disha-purple-light transition-ui cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              Privacy Policy
            </button>
            <span aria-hidden="true" className="text-slate-300 dark:text-ink-600">·</span>
            <span className="inline-flex items-center min-h-[44px] px-2 text-slate-900 dark:text-slate-50 font-semibold">Terms of Service</span>
            <span aria-hidden="true" className="text-slate-300 dark:text-ink-600">·</span>
            <button
              type="button"
              onClick={onOpenContact}
              className="inline-flex items-center min-h-[44px] px-2 hover:text-disha-purple dark:hover:text-disha-purple-light transition-ui cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              Contact Us
            </button>
            <span aria-hidden="true" className="text-slate-300 dark:text-ink-600">·</span>
            <button
              type="button"
              onClick={onOpenDisclaimer}
              className="inline-flex items-center min-h-[44px] px-2 hover:text-disha-purple dark:hover:text-disha-purple-light transition-ui cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              Disclaimer
            </button>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            © 2026 DishaPYQ. All rights reserved. Online MCQ Practice Platform.
          </p>
        </footer>
      </article>
    </div>
  );
};
