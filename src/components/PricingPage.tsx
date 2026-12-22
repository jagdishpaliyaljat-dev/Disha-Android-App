import React from "react";
import { Check, Crown, Sparkles, ArrowRight, ChevronRight } from "lucide-react";
import { LegalPageHeader } from "./legal/LegalPageHeader";
import { DEFAULT_PREMIUM_PLANS, AdminPremiumPlan } from "../services/payment/premiumConfigService";
import { navigateInApp } from "../utils/routeNavigation";

interface PricingPageProps {
  onNavigateHome: () => void;
  onStartPracticing: () => void;
  onOpenPremium: () => void;
  plans?: AdminPremiumPlan[];
}

export const PricingPage: React.FC<PricingPageProps> = ({
  onNavigateHome,
  onStartPracticing,
  onOpenPremium,
  plans,
}) => {
  const activePlans = (plans && plans.length > 0 ? plans : DEFAULT_PREMIUM_PLANS).filter(
    (p) => p.enabled !== false
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-ink-900 pb-24">
      <LegalPageHeader title="Plans & Pricing" onNavigateHome={onNavigateHome} />

      <main className="max-w-4xl mx-auto px-4 pt-6 space-y-6">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
          <a
            href="/"
            onClick={(e) => {
              if (navigateInApp("/", e)) return;
              onNavigateHome();
            }}
            className="hover:text-disha-purple dark:hover:text-disha-purple-light transition-ui"
          >
            Home
          </a>
          <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span aria-current="page" className="text-disha-purple dark:text-disha-purple-light">
            Plans &amp; Pricing
          </span>
        </nav>

        <section className="bg-white dark:bg-ink-800 rounded-3xl p-5 sm:p-7 border border-slate-200 dark:border-ink-600 shadow-2xs space-y-3">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light text-xs font-bold">
            <Crown className="w-3.5 h-3.5" aria-hidden="true" />
            <span>DishaPYQ Free &amp; VIP Plans</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            DishaPYQ Plans &amp; Pricing (₹0 Free to ₹249 Lifetime)
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Core bilingual Previous Year Questions (PYQs), topic-wise MCQs, and daily current affairs are{" "}
            <strong>₹0 forever</strong>. Upgrade to <strong>Disha VIP</strong> for unlimited Live Mock Tests, full-length Test Series, Mistake Bank auto-revision, 24x7 Disha AI Doubt Tutor, and an ad-free experience.
          </p>
          <div className="flex flex-wrap gap-2.5 pt-1">
            <button
              type="button"
              onClick={onOpenPremium}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-disha-purple hover:bg-disha-purple-dark text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer transition-ui"
            >
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              <span>Unlock Disha VIP</span>
            </button>
            <a
              href="/pyq-vault"
              onClick={(e) => {
                if (navigateInApp("/pyq-vault", e)) return;
                onStartPracticing();
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 dark:bg-ink-700 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 hover:bg-slate-200 dark:hover:bg-ink-600 transition-ui"
            >
              <span>Practice Free PYQs (₹0)</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </a>
          </div>
        </section>

        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4" aria-label="Subscription Plans">
          <article className="bg-white dark:bg-ink-800 rounded-3xl p-5 border border-slate-200 dark:border-ink-600 shadow-2xs flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                Free Forever
              </span>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">Free Plan</h2>
              <p className="text-2xl font-bold text-slate-900 dark:text-slate-50">
                ₹0 <span className="text-xs font-medium text-slate-500">/ Forever</span>
              </p>
              <ul className="space-y-1.5 pt-2 text-xs text-slate-600 dark:text-slate-300">
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>Bilingual Hindi &amp; English PYQ practice</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>Daily topic quizzes &amp; current affairs</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>Verified RPSC &amp; RSSB official answer keys</span>
                </li>
              </ul>
            </div>
            <button
              type="button"
              onClick={onStartPracticing}
              className="min-h-[44px] w-full rounded-xl bg-slate-100 dark:bg-ink-700 text-slate-900 dark:text-slate-50 text-xs font-bold hover:bg-slate-200 dark:hover:bg-ink-600 cursor-pointer transition-ui"
            >
              Start Free Practice
            </button>
          </article>

          {activePlans.map((plan) => (
            <article
              key={plan.id}
              className={`bg-white dark:bg-ink-800 rounded-3xl p-5 border shadow-2xs flex flex-col justify-between space-y-4 ${
                plan.isPopular
                  ? "border-disha-purple dark:border-disha-purple-light ring-1 ring-disha-purple/20"
                  : "border-slate-200 dark:border-ink-600"
              }`}
            >
              <div className="space-y-2">
                {plan.tag && (
                  <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light">
                    {plan.tag}
                  </span>
                )}
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">{plan.name}</h2>
                <p className="text-2xl font-bold text-slate-900 dark:text-slate-50">
                  ₹{plan.amount}{" "}
                  <span className="text-xs font-medium text-slate-500">/ {plan.duration}</span>
                </p>
                <ul className="space-y-1.5 pt-2 text-xs text-slate-600 dark:text-slate-300">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                onClick={onOpenPremium}
                className="min-h-[44px] w-full rounded-xl bg-disha-purple hover:bg-disha-purple-dark text-white text-xs font-bold cursor-pointer transition-ui"
              >
                Choose {plan.name}
              </button>
            </article>
          ))}
        </section>

        <section className="bg-white dark:bg-ink-800 rounded-3xl p-5 border border-slate-200 dark:border-ink-600 shadow-2xs space-y-3" aria-label="Explore Practice Hubs & Comparisons">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
            Explore Free Practice Hubs &amp; Platform Comparisons
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Jump directly into{" "}
            <a href="/topics" onClick={(e) => navigateInApp("/topics", e)} className="text-disha-purple dark:text-disha-purple-light font-semibold underline">16,004 bilingual topic MCQs</a>,{" "}
            <a href="/live-tests" onClick={(e) => navigateInApp("/live-tests", e)} className="text-disha-purple dark:text-disha-purple-light font-semibold underline">5th Option (E) OMR live mock tests</a>, and{" "}
            <a href="/test-series" onClick={(e) => navigateInApp("/test-series", e)} className="text-disha-purple dark:text-disha-purple-light font-semibold underline">full-length exam test series</a>, or read our side-by-side comparisons:{" "}
            <a href="/compare" className="text-disha-purple dark:text-disha-purple-light font-semibold underline">compare Rajasthan PYQ platforms</a>,{" "}
            <a href="/compare/dishapyq-vs-tayari24" className="text-disha-purple dark:text-disha-purple-light font-semibold underline">DishaPYQ vs Tayari24</a>, and{" "}
            <a href="/compare/dishapyq-vs-testline" className="text-disha-purple dark:text-disha-purple-light font-semibold underline">DishaPYQ vs Testline</a>.
          </p>
        </section>
      </main>
    </div>
  );
};
