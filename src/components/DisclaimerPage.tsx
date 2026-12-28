import React from "react";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Award,
  Building2,
  HelpCircle,
  Clock,
  ExternalLink,
  ShieldCheck,
  Server,
  AlertTriangle,
  Lock,
  RefreshCw,
  Mail,
  Globe,
  AlertCircle,
  ChevronRight,
} from "lucide-react";
import { LegalPageHeader } from "./legal/LegalPageHeader";

interface DisclaimerPageProps {
  onNavigateHome: () => void;
  onStartPracticing: () => void;
  onOpenAbout?: () => void;
  onOpenPrivacyPolicy?: () => void;
  onOpenTerms?: () => void;
  onOpenContact?: () => void;
}

export const DisclaimerPage: React.FC<DisclaimerPageProps> = ({
  onNavigateHome,
  onStartPracticing,
  onOpenAbout,
  onOpenPrivacyPolicy,
  onOpenTerms,
  onOpenContact,
}) => {
  const sections = [
    { id: "educational-purpose", num: "01", title: "Educational Purpose Only", icon: BookOpen },
    { id: "accuracy-information", num: "02", title: "Accuracy of Information", icon: CheckCircle2 },
    { id: "no-results-guarantee", num: "03", title: "No Guarantee of Results", icon: Award },
    { id: "no-government-affiliation", num: "04", title: "No Government Affiliation", icon: Building2 },
    { id: "questions-explanations", num: "05", title: "Practice Questions & Explanations", icon: HelpCircle },
    { id: "time-sensitive-info", num: "06", title: "Current Affairs & Time-Sensitive Info", icon: Clock },
    { id: "external-links", num: "07", title: "External Links & Third Parties", icon: ExternalLink },
    { id: "intellectual-property", num: "08", title: "Intellectual Property & Ownership", icon: ShieldCheck },
    { id: "website-availability", num: "09", title: "Website Availability & Tech Support", icon: Server },
    { id: "limitation-responsibility", num: "10", title: "Limitation of Responsibility", icon: AlertTriangle },
    { id: "privacy-data", num: "11", title: "Personal Information & Privacy", icon: Lock },
    { id: "changes-disclaimer", num: "12", title: "Changes to This Disclaimer", icon: RefreshCw },
    { id: "contact-us", num: "13", title: "Contact Us", icon: Mail },
  ];

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div className="min-h-full bg-disha-bg-light dark:bg-ink-900 text-slate-900 dark:text-slate-50 flex flex-col pb-24 select-text">
      {/* Sticky Header Bar */}
      <LegalPageHeader
        title="Disclaimer"
        onNavigateHome={onNavigateHome}
        variant="stacked"
        showClose={true}
      />

      {/* Main Content Article */}
      <article className="max-w-3xl w-full mx-auto px-4 sm:px-6 pt-6 sm:pt-8 space-y-5 sm:space-y-6 flex-1">
        {/* Page Hero & Quick Summary Card */}
        <section className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-ink-600 shadow-card space-y-5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light text-xs font-semibold tracking-wide">
            <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Educational &amp; Legal Disclaimer</span>
          </div>

          <div className="space-y-2.5">
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-50 tracking-[-0.02em] leading-[1.2] text-balance">
              Disclaimer
            </h1>

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 tabular-nums">
              <span>Last Updated: October 26, 2026</span>
              <span aria-hidden="true" className="text-slate-300 dark:text-ink-600">·</span>
              <span className="break-all">https://dishapyq.online/disclaimer</span>
            </div>
          </div>

          <div className="p-4 sm:p-5 rounded-2xl bg-disha-bg-light/80 dark:bg-ink-700/60 space-y-1.5">
            <span className="text-xs font-semibold uppercase tracking-[0.06em] text-disha-purple dark:text-disha-purple-light block">
              Quick Summary
            </span>
            <p className="text-sm sm:text-base text-slate-800 dark:text-slate-100 leading-[1.65] font-normal max-w-[65ch] text-pretty">
              Disha PYQ is an independent platform for educational practice and MCQ revision. We are <strong className="font-semibold text-slate-900 dark:text-slate-50">NOT</strong> a government entity. All content is for self-study purposes only.
            </p>
          </div>

          <p className="text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch] text-pretty">
            Welcome to Disha PYQ. The information and educational materials available on{" "}
            <a
              href="https://dishapyq.online"
              target="_blank"
              rel="noopener noreferrer"
              className="text-disha-purple dark:text-disha-purple-light hover:underline underline-offset-2 font-semibold"
            >
              https://dishapyq.online
            </a>{" "}
            are provided for general educational and informational purposes.
          </p>

          {/* Quick Table of Contents Jump Nav */}
          <nav aria-label="Table of contents" className="pt-5 border-t border-slate-100 dark:border-ink-600/70">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
                Table of Contents
              </h2>
              <span className="text-xs font-semibold text-disha-purple dark:text-disha-purple-light tabular-nums">
                13 sections
              </span>
            </div>

            <ol className="grid grid-cols-1 sm:grid-cols-2 gap-1">
              {sections.map((sec) => (
                <li key={sec.id}>
                  <button
                    type="button"
                    onClick={() => scrollToSection(sec.id)}
                    className="w-full flex items-center min-h-[44px] gap-2.5 px-3 py-2 rounded-xl text-left text-sm font-medium leading-snug text-slate-700 dark:text-slate-200 hover:text-disha-purple dark:hover:text-disha-purple-light hover:bg-disha-bg-light dark:hover:bg-ink-700/60 transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple dark:focus-visible:ring-disha-purple-light"
                  >
                    <span className="text-xs tabular-nums font-semibold text-slate-500 dark:text-slate-400 w-6 shrink-0">
                      {sec.num}
                    </span>
                    <span className="min-w-0">{sec.title}</span>
                  </button>
                </li>
              ))}
            </ol>
          </nav>
        </section>

        {/* Legal Disclaimer Sections */}
        <div className="space-y-5 sm:space-y-6">
          {/* 1. Educational Purpose Only */}
          <section
            id="educational-purpose"
            className="bg-white dark:bg-ink-800 rounded-3xl border border-slate-200 dark:border-ink-600 p-5 sm:p-8 shadow-card space-y-4 scroll-mt-24"
          >
            <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
              <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
                <BookOpen className="w-[18px] h-[18px]" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                  Section 01 · Self-Study &amp; Revision Assistance
                </span>
                <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                  Educational Purpose Only
                </h2>
              </div>
            </div>

            <div className="space-y-3.5 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch]">
              <p className="text-pretty">
                Disha PYQ is an independent educational practice platform designed to help users improve their knowledge through multiple-choice questions (MCQs), practice tests, revision activities, and other available learning resources.
              </p>
              <p className="text-pretty">
                The content provided on Disha PYQ is intended to support self-study and examination preparation.
              </p>
              <p className="text-pretty">
                Disha PYQ does not replace official examination notifications, prescribed syllabi, authoritative publications, professional guidance, or other official information sources.
              </p>
              <p className="px-4 py-3 bg-amber-50 dark:bg-amber-950/35 rounded-xl text-amber-950 dark:text-amber-100 text-sm leading-[1.6]">
                <strong className="font-semibold">Note:</strong> Users should independently verify important information before relying on it for official or examination purposes.
              </p>
            </div>
          </section>

          {/* 2. Accuracy of Information */}
          <section
            id="accuracy-information"
            className="bg-white dark:bg-ink-800 rounded-3xl border border-slate-200 dark:border-ink-600 p-5 sm:p-8 shadow-card space-y-4 scroll-mt-24"
          >
            <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-[18px] h-[18px]" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                  Section 02 · Content Quality &amp; Correction Reporting
                </span>
                <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                  Accuracy of Information
                </h2>
              </div>
            </div>

            <div className="space-y-3.5 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch]">
              <p className="text-pretty">
                We aim to provide useful, clear, and accurate questions, answers, explanations, and educational resources.
              </p>
              <p className="text-pretty">
                However, despite reasonable efforts, some content may contain errors, omissions, outdated information, or differences in interpretation.
              </p>
              <p className="text-pretty">
                We do not guarantee that all information available on the platform is complete, accurate, current, or suitable for every user&apos;s needs.
              </p>

              <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-ink-700/50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-50 block">
                    Found an incorrect question or explanation?
                  </span>
                  <span className="text-xs text-slate-600 dark:text-slate-300 block leading-[1.5]">
                    Report it to our editorial team for quick review and updates.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onOpenContact}
                  className="min-h-[44px] px-4 py-2 bg-disha-purple hover:bg-disha-purple-deep active:scale-95 text-white text-sm font-semibold rounded-xl transition-ui shrink-0 cursor-pointer flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple focus-visible:ring-offset-2 dark:focus-visible:ring-offset-ink-700"
                >
                  <Mail className="w-4 h-4" aria-hidden="true" />
                  <span>Report Error on Contact Us</span>
                </button>
              </div>
            </div>
          </section>

          {/* 3. No Guarantee of Examination Results */}
          <section
            id="no-results-guarantee"
            className="bg-white dark:bg-ink-800 rounded-3xl border border-slate-200 dark:border-ink-600 p-5 sm:p-8 shadow-card space-y-4 scroll-mt-24"
          >
            <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
              <div className="w-9 h-9 rounded-xl bg-amber-500/10 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                <Award className="w-[18px] h-[18px]" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                  Section 03 · Supplementary Practice Disclaimer
                </span>
                <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                  No Guarantee of Examination Results
                </h2>
              </div>
            </div>

            <div className="space-y-3.5 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch]">
              <p className="text-pretty">
                Disha PYQ provides tools and resources to support learning and practice.
              </p>
              <p className="text-pretty">
                Your examination results depend on various factors, including your preparation, understanding, practice, examination conditions, and applicable selection criteria.
              </p>

              <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/35 space-y-2">
                <span className="text-sm font-semibold text-rose-900 dark:text-rose-200 block">
                  We do not guarantee:
                </span>
                <ul className="list-disc pl-5 marker:text-rose-600 dark:marker:text-rose-400 space-y-1.5 text-sm text-rose-900 dark:text-rose-100 leading-[1.58]">
                  <li>Passing any competitive examination.</li>
                  <li>Qualification for any recruitment process.</li>
                  <li>Admission to any educational institution.</li>
                  <li>Selection for any job or position.</li>
                  <li>Any particular score, rank, or result.</li>
                </ul>
              </div>

              <p className="text-xs leading-[1.6] text-slate-600 dark:text-slate-300 pt-2 border-t border-slate-100 dark:border-ink-600/70 text-pretty">
                Use Disha PYQ as a supplementary learning resource and prepare according to the official syllabus and examination requirements.
              </p>
            </div>
          </section>

          {/* 4. No Government Affiliation */}
          <section
            id="no-government-affiliation"
            className="bg-white dark:bg-ink-800 rounded-3xl border border-slate-200 dark:border-ink-600 p-5 sm:p-8 shadow-card space-y-4 scroll-mt-24"
          >
            <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
              <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
                <Building2 className="w-[18px] h-[18px]" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                  Section 04 · Independent Platform Status
                </span>
                <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                  No Government Affiliation
                </h2>
              </div>
            </div>

            <div className="space-y-3.5 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch]">
              <p className="font-semibold text-slate-900 dark:text-slate-50">
                Disha PYQ is an independent educational platform.
              </p>
              <p className="text-pretty">
                Unless explicitly stated and verifiably established, Disha PYQ is not affiliated with, sponsored by, or endorsed by any government department, public service commission, examination board, recruitment agency, or other official authority.
              </p>
              <p className="text-pretty">
                References to examinations, organizations, recruitment processes, or educational institutions are provided strictly for identification and educational purposes.
              </p>
              <p className="text-xs leading-[1.6] text-slate-600 dark:text-slate-300 pt-2 border-t border-slate-100 dark:border-ink-600/70 text-pretty">
                Users should consult the relevant official websites for authoritative notifications, application dates, eligibility criteria, examination schedules, syllabi, answer keys, and official results.
              </p>
            </div>
          </section>

          {/* 5. Practice Questions and Answer Explanations */}
          <section
            id="questions-explanations"
            className="bg-white dark:bg-ink-800 rounded-3xl border border-slate-200 dark:border-ink-600 p-5 sm:p-8 shadow-card space-y-4 scroll-mt-24"
          >
            <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
              <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
                <HelpCircle className="w-[18px] h-[18px]" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                  Section 05 · Self-Assessment Material Scope
                </span>
                <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                  Practice Questions and Answer Explanations
                </h2>
              </div>
            </div>

            <div className="space-y-3.5 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch]">
              <p className="text-pretty">
                MCQs, answer keys, explanations, mock tests, and practice exercises available on Disha PYQ are intended to help users assess their knowledge.
              </p>
              <p className="text-pretty">
                Practice questions may not represent the exact format, difficulty level, question distribution, or content of an actual examination.
              </p>
              <p className="text-pretty">
                Unless explicitly verified, questions must not be interpreted as official examination questions or guaranteed predictions of future examinations.
              </p>
              <p className="text-xs leading-[1.6] text-slate-600 dark:text-slate-300 pt-2 border-t border-slate-100 dark:border-ink-600/70 text-pretty">
                Users are encouraged to review explanations and consult reliable reference materials when clarification is needed.
              </p>
            </div>
          </section>

          {/* 6. Current Affairs and Time-Sensitive Information */}
          <section
            id="time-sensitive-info"
            className="bg-white dark:bg-ink-800 rounded-3xl border border-slate-200 dark:border-ink-600 p-5 sm:p-8 shadow-card space-y-4 scroll-mt-24"
          >
            <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
              <div className="w-9 h-9 rounded-xl bg-sky-500/10 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
                <Clock className="w-[18px] h-[18px]" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                  Section 06 · Dynamic Content Updates
                </span>
                <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                  Current Affairs and Time-Sensitive Information
                </h2>
              </div>
            </div>

            <div className="space-y-3.5 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch]">
              <p className="text-pretty">
                Some educational topics, including current affairs, government schemes, policies, statistics, and institutional information, may change over time.
              </p>
              <p className="text-pretty">
                Although we may update relevant content when appropriate, we cannot guarantee that every item reflects the latest official position at all times.
              </p>
              <p className="px-4 py-3 rounded-xl bg-disha-bg-light/80 dark:bg-ink-700/60 text-sm font-medium text-disha-purple-deep dark:text-disha-purple-light leading-[1.6] text-pretty">
                Always verify time-sensitive information through authoritative and up-to-date sources before relying on it for an examination or other important decision.
              </p>
            </div>
          </section>

          {/* 7. External Links and Third-Party Content */}
          <section
            id="external-links"
            className="bg-white dark:bg-ink-800 rounded-3xl border border-slate-200 dark:border-ink-600 p-5 sm:p-8 shadow-card space-y-4 scroll-mt-24"
          >
            <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
              <div className="w-9 h-9 rounded-xl bg-sky-500/10 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
                <ExternalLink className="w-[18px] h-[18px]" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                  Section 07 · Outbound Resources Policy
                </span>
                <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                  External Links and Third-Party Content
                </h2>
              </div>
            </div>

            <div className="space-y-3.5 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch]">
              <p className="text-pretty">
                Disha PYQ may contain links to external websites, resources, or services for additional information.
              </p>
              <p className="text-pretty">
                These external resources are operated by third parties and may be governed by their own policies and terms.
              </p>
              <p className="text-pretty">
                We do not control all external content and do not guarantee its accuracy, availability, completeness, or suitability.
              </p>
              <p className="text-xs leading-[1.6] text-slate-600 dark:text-slate-300 pt-2 border-t border-slate-100 dark:border-ink-600/70 text-pretty">
                The inclusion of an external link does not necessarily imply endorsement or affiliation. Users access third-party websites at their own discretion.
              </p>
            </div>
          </section>

          {/* 8. Intellectual Property and Content Ownership */}
          <section
            id="intellectual-property"
            className="bg-white dark:bg-ink-800 rounded-3xl border border-slate-200 dark:border-ink-600 p-5 sm:p-8 shadow-card space-y-4 scroll-mt-24"
          >
            <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
              <div className="w-9 h-9 rounded-xl bg-teal-500/10 dark:bg-teal-500/20 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-[18px] h-[18px]" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                  Section 08 · Trademarks &amp; Copyright Notice
                </span>
                <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                  Intellectual Property and Content Ownership
                </h2>
              </div>
            </div>

            <div className="space-y-3.5 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch]">
              <p className="text-pretty">
                Disha PYQ&apos;s original branding, software, design, and original educational materials may be protected by applicable intellectual property laws.
              </p>
              <p className="text-pretty">
                Third-party names, trademarks, logos, publications, and other materials belong to their respective owners.
              </p>
              <p className="text-pretty">
                Any use of third-party material on the platform is subject to applicable legal requirements and the relevant rights of its owners.
              </p>
              <p className="text-pretty">
                If you believe that material on Disha PYQ infringes your intellectual property rights, please contact us with sufficient information to identify the material and explain your concern. We will review legitimate reports and take appropriate action where warranted.
              </p>
            </div>
          </section>

          {/* 9. Website Availability and Technical Issues */}
          <section
            id="website-availability"
            className="bg-white dark:bg-ink-800 rounded-3xl border border-slate-200 dark:border-ink-600 p-5 sm:p-8 shadow-card space-y-4 scroll-mt-24"
          >
            <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
              <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
                <Server className="w-[18px] h-[18px]" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                  Section 09 · Service Uptime &amp; Maintenance
                </span>
                <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                  Website Availability and Technical Issues
                </h2>
              </div>
            </div>

            <div className="space-y-3.5 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch]">
              <p className="text-pretty">
                We aim to provide a reliable and accessible learning platform. However, we cannot guarantee uninterrupted or error-free access.
              </p>
              <p className="text-pretty">
                Disha PYQ may occasionally experience maintenance, service interruptions, technical errors, connectivity problems, or other disruptions.
              </p>
              <p className="text-pretty">
                Features, content, and services may change as the platform develops.
              </p>
              <p className="text-xs leading-[1.6] text-slate-600 dark:text-slate-300 pt-2 border-t border-slate-100 dark:border-ink-600/70 text-pretty">
                To the extent permitted by applicable law, we are not responsible for losses arising from interruptions or technical issues that are outside our reasonable control. Nothing in this section excludes liability that cannot legally be excluded.
              </p>
            </div>
          </section>

          {/* 10. Limitation of Responsibility */}
          <section
            id="limitation-responsibility"
            className="bg-white dark:bg-ink-800 rounded-3xl border border-slate-200 dark:border-ink-600 p-5 sm:p-8 shadow-card space-y-4 scroll-mt-24"
          >
            <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
              <div className="w-9 h-9 rounded-xl bg-amber-500/10 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-[18px] h-[18px]" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                  Section 10 · Legal Disclaimer Scope
                </span>
                <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                  Limitation of Responsibility
                </h2>
              </div>
            </div>

            <div className="space-y-3.5 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch]">
              <p className="text-pretty">
                Disha PYQ and its operators are not responsible for decisions made solely on the basis of information obtained from the platform without appropriate verification.
              </p>
              <p className="text-pretty">
                Users are responsible for evaluating the suitability of educational materials for their individual learning requirements.
              </p>
              <p className="text-pretty">
                To the extent permitted by applicable law, Disha PYQ disclaims responsibility for losses arising from reliance on inaccurate, incomplete, or outdated educational information.
              </p>
              <p className="text-xs leading-[1.6] text-slate-600 dark:text-slate-300 pt-2 border-t border-slate-100 dark:border-ink-600/70 text-pretty">
                Nothing in this Disclaimer excludes or limits any rights, warranties, or liabilities that cannot lawfully be excluded or limited under applicable law.
              </p>
            </div>
          </section>

          {/* 11. Personal Information and Privacy */}
          <section
            id="privacy-data"
            className="bg-white dark:bg-ink-800 rounded-3xl border border-slate-200 dark:border-ink-600 p-5 sm:p-8 shadow-card space-y-4 scroll-mt-24"
          >
            <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                <Lock className="w-[18px] h-[18px]" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                  Section 11 · Data Governance Cross-Reference
                </span>
                <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                  Personal Information and Privacy
                </h2>
              </div>
            </div>

            <div className="space-y-3.5 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch]">
              <p className="text-pretty">
                The collection and use of personal information through Disha PYQ are described in our Privacy Policy.
              </p>
              <p className="text-pretty">
                Please review our Privacy Policy for information about data collection, storage, use, security, and applicable privacy rights.
              </p>

              <div className="pt-1">
                <button
                  type="button"
                  onClick={onOpenPrivacyPolicy}
                  className="min-h-[44px] px-4 py-2 bg-emerald-700 hover:bg-emerald-800 active:scale-95 text-white text-sm font-semibold rounded-xl transition-ui cursor-pointer inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-ink-800"
                >
                  <Lock className="w-4 h-4" aria-hidden="true" />
                  <span>Read Privacy Policy</span>
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </section>

          {/* 12. Changes to This Disclaimer */}
          <section
            id="changes-disclaimer"
            className="bg-white dark:bg-ink-800 rounded-3xl border border-slate-200 dark:border-ink-600 p-5 sm:p-8 shadow-card space-y-4 scroll-mt-24"
          >
            <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
              <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
                <RefreshCw className="w-[18px] h-[18px]" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                  Section 12 · Periodic Policy Revisions
                </span>
                <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                  Changes to This Disclaimer
                </h2>
              </div>
            </div>

            <div className="space-y-3.5 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch]">
              <p className="text-pretty">
                We may update this Disclaimer to reflect changes to our services, educational resources, website features, or legal obligations.
              </p>
              <p className="text-pretty">
                Any revised version will be published on this page with an updated &quot;Last Updated&quot; date.
              </p>
              <p className="text-xs leading-[1.6] text-slate-600 dark:text-slate-300 pt-2 border-t border-slate-100 dark:border-ink-600/70">
                We encourage users to review this page periodically to stay informed about our platform policies.
              </p>
            </div>
          </section>

          {/* 13. Contact Us */}
          <section
            id="contact-us"
            className="bg-white dark:bg-ink-800 rounded-3xl border border-slate-200 dark:border-ink-600 p-5 sm:p-8 shadow-card space-y-4 scroll-mt-24"
          >
            <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
              <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
                <Mail className="w-[18px] h-[18px]" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                  Section 13 · Official Communication Channel
                </span>
                <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                  Contact Us
                </h2>
              </div>
            </div>

            <div className="space-y-4 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch]">
              <p className="text-pretty">
                If you have questions about this Disclaimer, notice an error in our educational content, or wish to report a concern, please contact us through our official Contact Us page.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <a
                  href="https://dishapyq.online"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[60px] p-4 rounded-2xl bg-slate-50 dark:bg-ink-700/50 hover:bg-disha-bg-light dark:hover:bg-ink-700 transition-ui flex items-center gap-3 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                >
                  <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
                    <Globe className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-xs font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400 block">
                      Website
                    </span>
                    <span className="text-sm font-semibold text-disha-purple dark:text-disha-purple-light group-hover:underline underline-offset-2 break-all block">
                      https://dishapyq.online
                    </span>
                  </div>
                </a>

                <button
                  type="button"
                  onClick={onOpenContact}
                  className="min-h-[60px] p-4 rounded-2xl bg-slate-50 dark:bg-ink-700/50 hover:bg-disha-bg-light dark:hover:bg-ink-700 transition-ui flex items-center gap-3 group text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                >
                  <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
                    <Mail className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-xs font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400 block">
                      Official Contact Page
                    </span>
                    <span className="text-sm font-semibold text-disha-purple dark:text-disha-purple-light group-hover:underline underline-offset-2 break-all block">
                      https://dishapyq.online/contact
                    </span>
                  </div>
                </button>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300 leading-[1.6]">
                Please use only the contact details officially published on the website.
              </p>
            </div>
          </section>
        </div>

        {/* Practice Callout Banner */}
        <section className="bg-gradient-to-br from-disha-purple to-disha-purple-deep text-white rounded-3xl p-6 sm:p-8 text-center space-y-4 shadow-card">
          <div className="space-y-2 max-w-md mx-auto">
            <h2 className="text-xl sm:text-2xl font-bold tracking-[-0.015em] text-balance">
              Ready to Practice MCQs?
            </h2>
            <p className="text-sm text-white/90 leading-[1.6] text-pretty">
              Test your knowledge with chapter-wise quizzes, official PYQ vault, and timed test simulator.
            </p>
          </div>

          <button
            type="button"
            onClick={onStartPracticing}
            className="min-h-[44px] px-6 py-2.5 bg-white text-disha-purple-deep hover:bg-slate-100 active:scale-95 font-semibold text-sm rounded-xl shadow-xs transition-ui cursor-pointer inline-flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-disha-purple-deep"
          >
            <span>Start Practicing Now</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </section>

        {/* Navigation Footer */}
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
            <button
              type="button"
              onClick={onOpenTerms}
              className="inline-flex items-center min-h-[44px] px-2 hover:text-disha-purple dark:hover:text-disha-purple-light transition-ui cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              Terms of Service
            </button>
            <span aria-hidden="true" className="text-slate-300 dark:text-ink-600">·</span>
            <button
              type="button"
              onClick={onOpenContact}
              className="inline-flex items-center min-h-[44px] px-2 hover:text-disha-purple dark:hover:text-disha-purple-light transition-ui cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              Contact Us
            </button>
            <span aria-hidden="true" className="text-slate-300 dark:text-ink-600">·</span>
            <span className="inline-flex items-center min-h-[44px] px-2 text-slate-900 dark:text-slate-50 font-semibold">Disclaimer</span>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            © 2026 Disha PYQ. All rights reserved. Online MCQ Practice Platform.
          </p>
        </footer>
      </article>
    </div>
  );
};
