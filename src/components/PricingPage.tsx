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
  vipEnabled?: boolean;
}

export const PricingPage: React.FC<PricingPageProps> = ({
  onNavigateHome,
  onStartPracticing,
  onOpenPremium,
  plans,
  vipEnabled = false,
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
            <span>{vipEnabled ? "DishaPYQ Free & VIP Plans" : "100% Free Access (₹0)"}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            {vipEnabled
              ? "DishaPYQ Plans & Pricing (₹0 Free to ₹249 Lifetime)"
              : "DishaPYQ Pricing — 100% Free (₹0) Forever"}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {vipEnabled ? (
              <>
                Core bilingual Previous Year Questions (PYQs), topic-wise MCQs, and daily current affairs are{" "}
                <strong>₹0 forever</strong>. Upgrade to <strong>Disha VIP</strong> for unlimited Live Mock Tests, full-length Test Series, Mistake Bank auto-revision, 24x7 Disha AI Doubt Tutor, and an ad-free experience.
              </>
            ) : (
              <>
                <strong>DishaPYQ</strong> is currently <strong>100% Free (₹0)</strong>. Paid VIP subscriptions are disabled, so every aspirant gets full access to 16,004 bilingual topic MCQs, official PYQ papers, 5th Option (E) OMR mock tests, Mistake Bank, and AI doubt explanations at zero cost.
              </>
            )}
          </p>
          <div className="flex flex-wrap gap-2.5 pt-1">
            {vipEnabled ? (
              <>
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
              </>
            ) : (
              <a
                href="/pyq-vault"
                onClick={(e) => {
                  if (navigateInApp("/pyq-vault", e)) return;
                  onStartPracticing();
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-disha-purple hover:bg-disha-purple-dark text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-ui"
              >
                <span>Start Free Practice (₹0)</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </a>
            )}
          </div>
        </section>

        <section
          className={
            vipEnabled
              ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
              : "grid grid-cols-1 gap-4"
          }
          aria-label="Subscription Plans"
        >
          <article className="bg-white dark:bg-ink-800 rounded-3xl p-5 border border-slate-200 dark:border-ink-600 shadow-2xs flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                100% Free
              </span>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
                {vipEnabled ? "Free Plan" : "Full Platform Access (100% Free)"}
              </h2>
              <p className="text-2xl font-bold text-slate-900 dark:text-slate-50">
                ₹0 <span className="text-xs font-medium text-slate-500">{vipEnabled ? "/ Forever" : "/ Unlimited"}</span>
              </p>
              <ul className="space-y-1.5 pt-2 text-xs text-slate-600 dark:text-slate-300">
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>16,004 bilingual Hindi &amp; English topic MCQs &amp; PYQ practice</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>Official PYQ Vault with verified RPSC &amp; RSSB answer keys</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    {vipEnabled
                      ? "Daily topic quizzes & current affairs"
                      : "5th Option (E) OMR live mock tests, Mistake Bank & AI doubt explanations"}
                  </span>
                </li>
              </ul>
            </div>
            <button
              type="button"
              onClick={onStartPracticing}
              className={`min-h-[44px] w-full rounded-xl text-xs font-bold cursor-pointer transition-ui ${
                vipEnabled
                  ? "bg-slate-100 dark:bg-ink-700 text-slate-900 dark:text-slate-50 hover:bg-slate-200 dark:hover:bg-ink-600"
                  : "bg-disha-purple hover:bg-disha-purple-dark text-white"
              }`}
            >
              Start Free Practice
            </button>
          </article>

          {vipEnabled &&
            activePlans.map((plan) => (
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

        {!vipEnabled && (
          <section
            className="bg-white dark:bg-ink-800 rounded-3xl p-5 border border-slate-200 dark:border-ink-600 shadow-2xs space-y-3"
            aria-label="Pricing Frequently Asked Questions"
          >
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
              Frequently Asked Questions
            </h2>
            <div className="space-y-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              <div>
                <h3 className="font-bold text-slate-900 dark:text-slate-100">Is DishaPYQ free to use?</h3>
                <p>
                  Yes. DishaPYQ is currently 100% Free (₹0) with no paid subscription required for bilingual PYQs, topic practice, 5th Option (E) OMR tests, or AI doubt explanations.
                </p>
              </div>
              <div>
                <h3 className="font-bold text-slate-900 dark:text-slate-100">Are there any hidden charges or paywalls?</h3>
                <p>
                  No. Paid subscriptions are currently disabled, and every core feature is available for ₹0 on web and Android.
                </p>
              </div>
            </div>
          </section>
        )}

        <section className="bg-white dark:bg-ink-800 rounded-3xl p-5 border border-slate-200 dark:border-ink-600 shadow-2xs space-y-3" aria-label="Explore Practice Hubs & Comparisons">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
            Explore Free Practice Hubs &amp; Platform Comparisons
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Jump directly into{" "}
            <a href="/topics" onClick={(e) => navigateInApp("/topics", e)} className="text-disha-purple dark:text-disha-purple-light font-semibold underline">16,004 bilingual topic MCQs</a>,{" "}
            <a href="/live-tests" onClick={(e) => navigateInApp("/live-tests", e)} className="text-disha-purple dark:text-disha-purple-light font-semibold underline">5th Option (E) OMR live mock tests</a>, and{" "}
            <a href="/test-series" onClick={(e) => navigateInApp("/test-series", e)} className="text-disha-purple dark:text-disha-purple-light font-semibold underline">full-length exam test series</a>, or read our side-by-side comparisons:{" "}
            <a href="https://dishapyq.online/compare" className="text-disha-purple dark:text-disha-purple-light font-semibold underline">compare Rajasthan PYQ platforms</a>,{" "}
            <a href="https://dishapyq.online/compare/dishapyq-vs-tayari24" className="text-disha-purple dark:text-disha-purple-light font-semibold underline">DishaPYQ vs Tayari24</a>, and{" "}
            <a href="https://dishapyq.online/compare/dishapyq-vs-testline" className="text-disha-purple dark:text-disha-purple-light font-semibold underline">DishaPYQ vs Testline</a>.
          </p>
        </section>
      </main>
    </div>
  );
};
