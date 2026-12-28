import React from "react";
import {
  ArrowRight,
  ShieldCheck,
  Lock,
  Eye,
  FileText,
  Database,
  Share2,
  ExternalLink,
  Clock,
  UserCheck,
  Baby,
  GraduationCap,
  RefreshCw,
  Mail,
  Home,
  CheckCircle2,
  HelpCircle,
  Trash2,
} from "lucide-react";
import { LegalPageHeader } from "./legal/LegalPageHeader";

interface PrivacyPolicyPageProps {
  onNavigateHome: () => void;
  onStartPracticing: () => void;
  onOpenAbout?: () => void;
  onOpenTerms?: () => void;
  onOpenContact?: () => void;
  onOpenDisclaimer?: () => void;
}

export const PrivacyPolicyPage: React.FC<PrivacyPolicyPageProps> = ({
  onNavigateHome,
  onStartPracticing,
  onOpenAbout,
  onOpenTerms,
  onOpenContact,
  onOpenDisclaimer,
}) => {
  const sections = [
    { id: "info-collect", num: "01", title: "Information We Collect", icon: Database },
    { id: "how-we-use", num: "02", title: "How We Use Your Information", icon: FileText },
    { id: "account-auth", num: "03", title: "Account & Authentication", icon: UserCheck },
    { id: "cookies-storage", num: "04", title: "Cookies & Similar Technologies", icon: Eye },
    { id: "storage-security", num: "05", title: "Data Storage & Security", icon: Lock },
    { id: "sharing-disclosure", num: "06", title: "Sharing & Disclosure", icon: Share2 },
    { id: "third-party", num: "07", title: "Third-Party Links & Services", icon: ExternalLink },
    { id: "retention", num: "08", title: "Data Retention", icon: Clock },
    { id: "privacy-rights", num: "09", title: "Your Privacy Rights & Choices", icon: ShieldCheck },
    { id: "children-privacy", num: "10", title: "Children's Privacy", icon: Baby },
    { id: "educational-data", num: "11", title: "Educational & Performance Data", icon: GraduationCap },
    { id: "changes-policy", num: "12", title: "Changes to This Privacy Policy", icon: RefreshCw },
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
      {/* Top Header / Sticky Navigation Bar */}
      <LegalPageHeader
        title="Privacy Policy"
        onNavigateHome={onNavigateHome}
        variant="stacked"
        showClose={true}
      />

      {/* Main Content Area */}
      <article className="max-w-3xl mx-auto w-full px-4 sm:px-6 pt-6 sm:pt-8 space-y-5 sm:space-y-6">
        {/* Hero & Document Metadata Card */}
        <section className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-ink-600 shadow-card space-y-5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light text-xs font-semibold tracking-wide">
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Legal &amp; Privacy</span>
          </div>

          <div className="space-y-2.5">
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-50 tracking-[-0.02em] leading-[1.2] text-balance">
              Privacy Policy
            </h1>

            {/* Clean unboxed metadata with typographic separators */}
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 tabular-nums">
              <span>Last Updated: October 26, 2026</span>
              <span aria-hidden="true" className="text-slate-300 dark:text-ink-600">·</span>
              <span className="break-all">https://dishapyq.online/privacy-policy</span>
              <span aria-hidden="true" className="text-slate-300 dark:text-ink-600">·</span>
              <span>Online MCQ Practice &amp; Exam Prep</span>
            </div>
          </div>

          <div className="p-4 sm:p-5 rounded-2xl bg-disha-bg-light/80 dark:bg-ink-700/60 space-y-2.5">
            <p className="text-sm sm:text-base text-slate-800 dark:text-slate-100 leading-[1.68] font-normal max-w-[65ch] text-pretty">
              Welcome to DishaPYQ. We respect your privacy and are committed to protecting your personal information. This Privacy Policy explains how DishaPYQ collects, uses, stores, and protects information when you access or use our website and services.
            </p>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-[1.62] max-w-[65ch] text-pretty">
              By using DishaPYQ, you acknowledge that you have read this Privacy Policy.
            </p>
          </div>

          {/* Quick Table of Contents for Fast Navigation */}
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

        {/* Section 1: Information We Collect */}
        <section
          id="info-collect"
          className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-ink-600 shadow-card space-y-4 scroll-mt-24"
        >
          <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
            <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
              <Database className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                Section 01
              </span>
              <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                Information We Collect
              </h2>
            </div>
          </div>

          <p className="text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch] text-pretty">
            Depending on how you use DishaPYQ and which features are available, we may collect the following categories of information:
          </p>

          <div className="space-y-3 pt-1">
            {/* Subsection A */}
            <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-ink-700/50 space-y-2.5">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50 flex items-center gap-2.5">
                <span className="w-6 h-6 rounded-lg bg-disha-purple/10 dark:bg-disha-purple/25 text-disha-purple dark:text-disha-purple-light text-xs font-semibold flex items-center justify-center shrink-0">A</span>
                Personal Information
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-[1.62] max-w-[62ch]">
                Information you voluntarily provide when creating an account, contacting us, or using our services, such as:
              </p>
              <ul className="text-sm text-slate-700 dark:text-slate-200 space-y-1.5 pl-5 list-disc marker:text-disha-purple/70 dark:marker:text-disha-purple-light/80 leading-[1.6]">
                <li>Name</li>
                <li>Email address</li>
                <li>Account details</li>
                <li>Other information you choose to provide</li>
              </ul>
            </div>

            {/* Subsection B */}
            <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-ink-700/50 space-y-2.5">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50 flex items-center gap-2.5">
                <span className="w-6 h-6 rounded-lg bg-disha-purple/10 dark:bg-disha-purple/25 text-disha-purple dark:text-disha-purple-light text-xs font-semibold flex items-center justify-center shrink-0">B</span>
                Study and Activity Information
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-[1.62] max-w-[62ch]">
                To provide and improve our educational services, we may process information such as:
              </p>
              <ul className="text-sm text-slate-700 dark:text-slate-200 space-y-1.5 pl-5 list-disc marker:text-disha-purple/70 dark:marker:text-disha-purple-light/80 leading-[1.6]">
                <li>MCQ answers and test attempts</li>
                <li>Test scores and performance records</li>
                <li>Subjects and topics practiced</li>
                <li>Wrong answers and revision activity</li>
                <li>Learning progress and related usage information</li>
              </ul>
            </div>

            {/* Subsection C */}
            <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-ink-700/50 space-y-2.5">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50 flex items-center gap-2.5">
                <span className="w-6 h-6 rounded-lg bg-disha-purple/10 dark:bg-disha-purple/25 text-disha-purple dark:text-disha-purple-light text-xs font-semibold flex items-center justify-center shrink-0">C</span>
                Technical Information
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-[1.62] max-w-[62ch]">
                When you access our website, certain technical information may be collected, depending on our hosting, security, and analytics configuration. This may include:
              </p>
              <ul className="text-sm text-slate-700 dark:text-slate-200 space-y-1.5 pl-5 list-disc marker:text-disha-purple/70 dark:marker:text-disha-purple-light/80 leading-[1.6]">
                <li>IP address</li>
                <li>Browser type and version</li>
                <li>Device and operating system information</li>
                <li>Pages visited and interaction data</li>
                <li>Access dates and times</li>
              </ul>
            </div>
          </div>

          <p className="text-xs leading-[1.6] text-slate-600 dark:text-slate-300 pt-3.5 border-t border-slate-100 dark:border-ink-600/70 max-w-[65ch] text-pretty">
            We collect only the information reasonably necessary for the purposes described in this policy, subject to applicable law.
          </p>
        </section>

        {/* Section 2: How We Use Your Information */}
        <section
          id="how-we-use"
          className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-ink-600 shadow-card space-y-4 scroll-mt-24"
        >
          <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
            <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
              <FileText className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                Section 02
              </span>
              <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                How We Use Your Information
              </h2>
            </div>
          </div>

          <p className="text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch]">
            We may use collected information to:
          </p>

          <ul className="space-y-2.5 max-w-[65ch]">
            {[
              "Create and manage user accounts.",
              "Provide MCQ practice, mock tests, and other available educational features.",
              "Save test attempts, scores, and learning progress.",
              "Display performance reports and revision information.",
              "Maintain website functionality and security.",
              "Troubleshoot errors and improve user experience.",
              "Respond to questions, support requests, and feedback.",
              "Detect fraud, abuse, and unauthorized access.",
              "Comply with applicable legal obligations.",
            ].map((item, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2.5 text-sm sm:text-base leading-[1.62] text-slate-700 dark:text-slate-200"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-1" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <p className="text-xs leading-[1.6] text-slate-600 dark:text-slate-300 pt-3.5 border-t border-slate-100 dark:border-ink-600/70 max-w-[65ch] text-pretty">
            We will not use personal information for purposes that are incompatible with this policy unless permitted or required by applicable law.
          </p>
        </section>

        {/* Section 3: Account Information and Authentication */}
        <section
          id="account-auth"
          className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-ink-600 shadow-card space-y-4 scroll-mt-24"
        >
          <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <UserCheck className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                Section 03
              </span>
              <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                Account Information and Authentication
              </h2>
            </div>
          </div>

          <div className="space-y-3.5 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch]">
            <p className="text-pretty">
              If DishaPYQ offers account registration or login, we may process the information needed to authenticate users and maintain their accounts.
            </p>
            <p className="text-pretty">
              If third-party authentication services are enabled, those services may process information according to their own privacy policies.
            </p>
            <p className="px-4 py-3 rounded-xl bg-amber-50 dark:bg-amber-950/35 text-amber-950 dark:text-amber-100 text-sm leading-[1.6] font-medium">
              Please keep your login credentials confidential and notify us immediately if you suspect unauthorized access to your account.
            </p>
          </div>
        </section>

        {/* Section 4: Cookies and Similar Technologies */}
        <section
          id="cookies-storage"
          className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-ink-600 shadow-card space-y-4 scroll-mt-24"
        >
          <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
            <div className="w-9 h-9 rounded-xl bg-teal-500/10 dark:bg-teal-500/20 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
              <Eye className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                Section 04
              </span>
              <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                Cookies and Similar Technologies
              </h2>
            </div>
          </div>

          <p className="text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch]">
            DishaPYQ and its service providers may use cookies, local storage, or similar technologies where necessary to:
          </p>

          <ul className="text-sm sm:text-base text-slate-700 dark:text-slate-200 space-y-2 pl-5 list-disc marker:text-disha-purple/70 dark:marker:text-disha-purple-light/80 leading-[1.62] max-w-[65ch]">
            <li>Maintain login sessions.</li>
            <li>Remember preferences (such as dark mode and text size).</li>
            <li>Support essential website functionality.</li>
            <li>Improve website performance.</li>
            <li>Measure usage, where analytics are enabled.</li>
          </ul>

          <p className="text-xs leading-[1.6] text-slate-600 dark:text-slate-300 pt-3.5 border-t border-slate-100 dark:border-ink-600/70 max-w-[65ch] text-pretty">
            You can manage or disable cookies through your browser settings. However, disabling cookies may affect certain features of the website.
          </p>
        </section>

        {/* Section 5: Data Storage and Security */}
        <section
          id="storage-security"
          className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-ink-600 shadow-card space-y-4 scroll-mt-24"
        >
          <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
            <div className="w-9 h-9 rounded-xl bg-rose-500/10 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0">
              <Lock className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                Section 05
              </span>
              <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                Data Storage and Security
              </h2>
            </div>
          </div>

          <div className="space-y-3.5 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch]">
            <p className="text-pretty">
              We take reasonable technical, administrative, and organizational measures to safeguard your information against unauthorized access, loss, misuse, or alteration.
            </p>
            <p className="text-pretty">
              While we implement security measures designed to protect your data, no method of transmission over the internet or electronic storage is completely secure. We cannot guarantee absolute security.
            </p>
          </div>
        </section>

        {/* Section 6: Sharing and Disclosure of Information */}
        <section
          id="sharing-disclosure"
          className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-ink-600 shadow-card space-y-4 scroll-mt-24"
        >
          <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
            <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
              <Share2 className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                Section 06
              </span>
              <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                Sharing and Disclosure of Information
              </h2>
            </div>
          </div>

          <div className="px-4 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 text-emerald-950 dark:text-emerald-100 text-sm font-semibold flex items-center gap-2.5 max-w-[65ch]">
            <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-300 shrink-0" aria-hidden="true" />
            <span>DishaPYQ does not sell your personal information.</span>
          </div>

          <p className="text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch]">
            We may disclose information only in the following circumstances:
          </p>

          <dl className="divide-y divide-slate-100 dark:divide-ink-600/70 max-w-[65ch]">
            <div className="pb-3.5 first:pt-0 space-y-1">
              <dt className="text-base font-semibold text-slate-900 dark:text-slate-50">Service Providers</dt>
              <dd className="text-sm text-slate-700 dark:text-slate-200 leading-[1.62] text-pretty">
                With trusted third-party providers who assist in operating our website, hosting, authentication, analytics, or support, subject to appropriate privacy and security standards.
              </dd>
            </div>
            <div className="py-3.5 space-y-1">
              <dt className="text-base font-semibold text-slate-900 dark:text-slate-50">Legal Compliance</dt>
              <dd className="text-sm text-slate-700 dark:text-slate-200 leading-[1.62] text-pretty">
                When required by law, regulation, court order, or governmental authority.
              </dd>
            </div>
            <div className="py-3.5 space-y-1">
              <dt className="text-base font-semibold text-slate-900 dark:text-slate-50">Protection of Rights</dt>
              <dd className="text-sm text-slate-700 dark:text-slate-200 leading-[1.62] text-pretty">
                To enforce our policies, protect user safety, investigate suspected fraud or abuse, or protect the rights and property of DishaPYQ.
              </dd>
            </div>
            <div className="pt-3.5 space-y-1">
              <dt className="text-base font-semibold text-slate-900 dark:text-slate-50">Business Changes</dt>
              <dd className="text-sm text-slate-700 dark:text-slate-200 leading-[1.62] text-pretty">
                In connection with a merger, reorganization, or transfer of website operations, where permitted by law.
              </dd>
            </div>
          </dl>
        </section>

        {/* Section 7: Third-Party Links and Services */}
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
                Section 07
              </span>
              <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                Third-Party Links and Services
              </h2>
            </div>
          </div>

          <p className="text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch] text-pretty">
            Our website may include links to third-party websites or services. We are not responsible for the privacy practices, content, or policies of third parties. We encourage you to review their privacy policies before providing any personal information.
          </p>
        </section>

        {/* Section 8: Data Retention */}
        <section
          id="retention"
          className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-ink-600 shadow-card space-y-4 scroll-mt-24"
        >
          <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <Clock className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                Section 08
              </span>
              <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                Data Retention
              </h2>
            </div>
          </div>

          <p className="text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch]">
            We retain personal information and study activity data for as long as necessary to:
          </p>

          <ul className="text-sm sm:text-base text-slate-700 dark:text-slate-200 space-y-2 pl-5 list-disc marker:text-disha-purple/70 dark:marker:text-disha-purple-light/80 leading-[1.62] max-w-[65ch]">
            <li>Provide our services.</li>
            <li>Maintain learning progress and accounts.</li>
            <li>Resolve disputes.</li>
            <li>Comply with legal obligations.</li>
          </ul>

          <p className="text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] pt-1 max-w-[65ch] text-pretty">
            If you request account deletion or no longer use our services, we may delete or anonymize your information, subject to applicable legal requirements.
          </p>
        </section>

        {/* Section 9: Your Privacy Rights and Choices */}
        <section
          id="privacy-rights"
          className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-ink-600 shadow-card space-y-4 scroll-mt-24"
        >
          <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                Section 09
              </span>
              <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                Your Privacy Rights and Choices
              </h2>
            </div>
          </div>

          <p className="text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch] text-pretty">
            Depending on your jurisdiction and applicable privacy laws, you may have rights regarding your personal information, including the right to:
          </p>

          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 pt-1 max-w-[65ch]">
            {[
              "Access the personal information we hold about you.",
              "Request correction of inaccurate information.",
              "Request deletion of your personal data.",
              "Withdraw consent where processing is based on consent.",
              "Opt out of non-essential communications.",
            ].map((right, idx) => (
              <li
                key={idx}
                className="text-sm text-slate-700 dark:text-slate-200 flex items-start gap-2.5 leading-[1.58]"
              >
                <CheckCircle2 className="w-4 h-4 text-disha-purple dark:text-disha-purple-light shrink-0 mt-0.5" aria-hidden="true" />
                <span>{right}</span>
              </li>
            ))}
          </ul>

          {/* Google Play Store Mandated Account & Data Deletion Instructions */}
          <div
            id="account-deletion"
            className="p-4 sm:p-5 rounded-2xl bg-disha-bg-light/85 dark:bg-ink-700/65 space-y-3 scroll-mt-24"
          >
            <h3 className="flex items-center gap-2 text-base font-semibold text-disha-purple-deep dark:text-disha-purple-light leading-snug">
              <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>How to Request Account &amp; Data Deletion (Google Play Compliance)</span>
            </h3>
            <p className="text-sm text-slate-700 dark:text-slate-200 leading-[1.62] max-w-[62ch]">
              DishaPYQ empowers users with full ownership of their data. You can request permanent deletion of your account and all associated personal data via either method below:
            </p>
            <ol className="space-y-2 text-sm text-slate-700 dark:text-slate-200 leading-[1.6] max-w-[62ch]">
              <li className="flex items-start gap-2">
                <span className="font-semibold text-disha-purple dark:text-disha-purple-light shrink-0 tabular-nums">1. In-App:</span>
                <span>Open Profile Tab → Settings &amp; Privacy → Tap <strong className="font-semibold text-slate-900 dark:text-slate-50">&quot;Clear Data &amp; Delete Account&quot;</strong>.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="font-semibold text-disha-purple dark:text-disha-purple-light shrink-0 tabular-nums">2. By Email:</span>
                <span>Send an email to <a href="mailto:disha2020prep@gmail.com?subject=Account%20Deletion%20Request" className="tabular-nums text-disha-purple dark:text-disha-purple-light underline underline-offset-2 font-semibold break-all">disha2020prep@gmail.com</a> with subject <em>&quot;Account Deletion Request&quot;</em> from your registered email address.</span>
              </li>
            </ol>
            <div className="pt-3 text-xs leading-[1.6] text-slate-600 dark:text-slate-300 border-t border-disha-purple/15 dark:border-ink-600 space-y-1.5 max-w-[62ch]">
              <p><strong className="font-semibold text-slate-900 dark:text-slate-100">Data Deleted:</strong> Your profile details, email, full name, avatar, quiz attempt logs, mock test scores, and bookmark history are permanently purged within 30 days of request.</p>
              <p><strong className="font-semibold text-slate-900 dark:text-slate-100">Data Retained:</strong> Only fully anonymized, aggregate metrics that cannot be linked to any individual user are retained for exam question difficulty calibration.</p>
            </div>
          </div>

          <p className="text-xs leading-[1.6] text-slate-600 dark:text-slate-300 pt-3.5 border-t border-slate-100 dark:border-ink-600/70 max-w-[65ch]">
            To submit a privacy-related request, contact us using the details below. We may need to verify your identity before processing your request.
          </p>
        </section>

        {/* Section 10: Children's Privacy */}
        <section
          id="children-privacy"
          className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-ink-600 shadow-card space-y-4 scroll-mt-24"
        >
          <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
            <div className="w-9 h-9 rounded-xl bg-rose-500/10 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0">
              <Baby className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                Section 10
              </span>
              <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                Children&apos;s Privacy
              </h2>
            </div>
          </div>

          <div className="space-y-3.5 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch]">
            <p className="text-pretty">
              DishaPYQ is designed for general student use, including individuals preparing for competitive examinations. We do not knowingly collect personal information directly from children under 13 (or the applicable minimum age in your jurisdiction) without required parental consent.
            </p>
            <p className="text-pretty">
              If you believe a child has provided personal information without appropriate consent, please contact us so we can take suitable action.
            </p>
          </div>
        </section>

        {/* Section 11: Educational and Performance Data */}
        <section
          id="educational-data"
          className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-ink-600 shadow-card space-y-4 scroll-mt-24"
        >
          <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
            <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
              <GraduationCap className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                Section 11
              </span>
              <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                Educational and Performance Data
              </h2>
            </div>
          </div>

          <p className="text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch] text-pretty">
            Study records, mock test attempts, scores, and practice analytics are used solely to provide educational features, help users track their preparation, and improve the platform. We do not use individual student practice answers to build public profiles without permission.
          </p>
        </section>

        {/* Section 12: Changes to This Privacy Policy */}
        <section
          id="changes-policy"
          className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-ink-600 shadow-card space-y-4 scroll-mt-24"
        >
          <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
            <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
              <RefreshCw className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                Section 12
              </span>
              <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                Changes to This Privacy Policy
              </h2>
            </div>
          </div>

          <div className="space-y-3.5 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch]">
            <p className="text-pretty">
              We may update this Privacy Policy from time to time to reflect changes in our services, technologies, or legal obligations.
            </p>
            <p className="text-pretty">
              Any updates will be posted on this page with an updated &quot;Last Updated&quot; date. We encourage you to review this Privacy Policy periodically.
            </p>
          </div>
        </section>

        {/* Section 13: Contact Us */}
        <section
          id="contact-us"
          className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-ink-600 shadow-card space-y-4 scroll-mt-24"
        >
          <div className="flex items-center gap-3.5 border-b border-slate-100 dark:border-ink-600/70 pb-3.5">
            <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
              <Mail className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="block text-xs tabular-nums font-semibold tracking-wide text-disha-purple dark:text-disha-purple-light">
                Section 13
              </span>
              <h2 className="text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.3] text-slate-900 dark:text-slate-50">
                Contact Us
              </h2>
            </div>
          </div>

          <p className="text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-[1.68] max-w-[65ch]">
            If you have any questions, concerns, or requests regarding this Privacy Policy or your personal information, please contact us:
          </p>

          <dl className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-ink-700/50 space-y-3 text-sm max-w-[65ch]">
            <div className="font-semibold text-base text-slate-900 dark:text-slate-50 pb-2 border-b border-slate-200/70 dark:border-ink-600/70">
              DishaPYQ
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-3">
              <dt className="text-slate-600 dark:text-slate-300 sm:w-28 shrink-0 font-medium">Website</dt>
              <dd>
                <a
                  href="https://dishapyq.online"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-disha-purple dark:text-disha-purple-light underline underline-offset-2 font-semibold hover:text-disha-purple-deep break-all"
                >
                  https://dishapyq.online
                </a>
              </dd>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-3">
              <dt className="text-slate-600 dark:text-slate-300 sm:w-28 shrink-0 font-medium">Email</dt>
              <dd>
                <a
                  href="mailto:contact@dishapyq.online"
                  className="text-disha-purple dark:text-disha-purple-light underline underline-offset-2 font-semibold hover:text-disha-purple-deep break-all"
                >
                  contact@dishapyq.online
                </a>
              </dd>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-3">
              <dt className="text-slate-600 dark:text-slate-300 sm:w-28 shrink-0 font-medium">Alternative</dt>
              <dd>
                <a
                  href="mailto:jagdishpaliyaljat2003@gmail.com"
                  className="text-disha-purple dark:text-disha-purple-light underline underline-offset-2 font-semibold hover:text-disha-purple-deep tabular-nums break-all"
                >
                  jagdishpaliyaljat2003@gmail.com
                </a>
              </dd>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-3 pt-2.5 border-t border-slate-200/70 dark:border-ink-600/70">
              <dt className="text-slate-600 dark:text-slate-300 sm:w-28 shrink-0 font-medium">Platform</dt>
              <dd className="font-medium text-slate-900 dark:text-slate-100">
                Online MCQ Practice and Exam Preparation
              </dd>
            </div>
          </dl>

          <p className="text-xs leading-[1.6] text-slate-600 dark:text-slate-300 pt-1 max-w-[65ch]">
            By using DishaPYQ, you agree to the terms described in this Privacy Policy.
          </p>
        </section>

        {/* CTA & Quick Jump Section */}
        <section className="bg-gradient-to-br from-disha-purple to-disha-purple-deep rounded-3xl p-6 sm:p-8 text-white text-center space-y-4 shadow-card">
          <div className="space-y-2 max-w-md mx-auto">
            <h2 className="text-xl sm:text-2xl font-bold tracking-[-0.015em] text-balance">
              Ready to Practice?
            </h2>
            <p className="text-sm text-white/90 leading-[1.6] text-pretty">
              Master multiple-choice questions with verified explanations, exam-standard test simulators, and personalized progress analysis.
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

        {/* Trust & Legal Navigation Links */}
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
            <span className="inline-flex items-center min-h-[44px] px-2 text-slate-900 dark:text-slate-50 font-semibold">Privacy Policy</span>
            <span aria-hidden="true" className="text-slate-300 dark:text-ink-600">·</span>
            <button
              type="button"
              onClick={onOpenTerms}
              className="inline-flex items-center min-h-[44px] px-2 hover:text-disha-purple dark:hover:text-disha-purple-light transition-ui cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              Terms &amp; Conditions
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
