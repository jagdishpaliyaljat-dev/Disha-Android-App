import React, { useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Globe,
  Loader2,
  Mail,
  Send,
} from "lucide-react";
import { LegalPageHeader } from "./legal/LegalPageHeader";
import { submitContactMessage } from "../utils/contactStorage";

interface ContactUsPageProps {
  onNavigateHome: () => void;
  onStartPracticing: () => void;
  onOpenAbout?: () => void;
  onOpenPrivacyPolicy?: () => void;
  onOpenTerms?: () => void;
  onOpenDisclaimer?: () => void;
}

type SubjectOption =
  | "General Inquiry"
  | "Technical Support"
  | "Incorrect Question Report"
  | "Feedback and Suggestions"
  | "Account Related Issue"
  | "Other";

type FieldName = "fullName" | "email" | "subject" | "message";

const SUBJECT_OPTIONS: ReadonlyArray<{ value: SubjectOption; label: string }> = [
  { value: "General Inquiry", label: "General Inquiry" },
  { value: "Technical Support", label: "Technical Issue / Bug" },
  { value: "Incorrect Question Report", label: "Wrong Question / Answer" },
  { value: "Account Related Issue", label: "Account / Payment Issue" },
  { value: "Feedback and Suggestions", label: "Feedback / Suggestion" },
  { value: "Other", label: "Other" },
];

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const validateField = (field: FieldName, value: string): string => {
  const trimmed = value.trim();
  switch (field) {
    case "fullName":
      if (!trimmed) return "Please enter your name.";
      if (trimmed.length < 2) return "Name must be at least 2 characters.";
      return "";
    case "email":
      if (!trimmed) return "Please enter your email address.";
      if (!EMAIL_REGEX.test(trimmed)) {
        return "Enter a valid email address (e.g. you@example.com).";
      }
      return "";
    case "subject":
      if (!value) return "Please choose a topic.";
      return "";
    case "message":
      if (!trimmed) return "Please write your message.";
      if (trimmed.length < 10) return "Write at least 10 characters so we can help.";
      return "";
  }
};

export const ContactUsPage: React.FC<ContactUsPageProps> = ({
  onNavigateHome,
  onStartPracticing,
  onOpenAbout,
  onOpenPrivacyPolicy,
  onOpenTerms,
  onOpenDisclaimer,
}) => {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState<SubjectOption | "">("");
  const [message, setMessage] = useState("");

  const [touched, setTouched] = useState<Partial<Record<FieldName, boolean>>>({});
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({});
  const [announcement, setAnnouncement] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const fieldRefs = useRef<Record<FieldName, HTMLElement | null>>({
    fullName: null,
    email: null,
    subject: null,
    message: null,
  });

  const getValues = (): Record<FieldName, string> => ({
    fullName,
    email,
    subject,
    message,
  });

  const handleFieldChange = (field: FieldName, value: string) => {
    if (field === "fullName") setFullName(value);
    if (field === "email") setEmail(value);
    if (field === "subject") setSubject(value as SubjectOption | "");
    if (field === "message") setMessage(value);

    // Clear error as soon as the user starts fixing the field
    if (errors[field]) {
      const nextErr = validateField(field, value);
      if (!nextErr) {
        setErrors((prev) => ({ ...prev, [field]: "" }));
        setAnnouncement("");
      }
    }
    if (submitError) setSubmitError(null);
  };

  const handleBlur = (field: FieldName) => {
    const value = getValues()[field];
    // Validate only after the user has entered something or already touched the field
    if (!value && !touched[field]) return;
    setTouched((prev) => ({ ...prev, [field]: true }));
    const err = validateField(field, value);
    setErrors((prev) => ({ ...prev, [field]: err }));
    if (err) setAnnouncement(err);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const values = getValues();
    const order: FieldName[] = ["fullName", "email", "subject", "message"];
    const nextErrors: Partial<Record<FieldName, string>> = {};
    let firstInvalid: FieldName | null = null;

    for (const field of order) {
      const err = validateField(field, values[field]);
      if (err) {
        nextErrors[field] = err;
        if (!firstInvalid) firstInvalid = field;
      }
    }

    setTouched({ fullName: true, email: true, subject: true, message: true });
    setErrors(nextErrors);

    if (firstInvalid) {
      fieldRefs.current[firstInvalid]?.focus();
      setAnnouncement(nextErrors[firstInvalid] || "");
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const result = await submitContactMessage({
        name: fullName.trim(),
        email: email.trim(),
        subject,
        message: message.trim(),
      });

      if (result.success) {
        setSubmitSuccess(true);
        setFullName("");
        setEmail("");
        setSubject("");
        setMessage("");
        setTouched({});
        setErrors({});
        setAnnouncement("Message sent successfully.");
      } else {
        setSubmitError(result.message);
      }
    } catch (err) {
      setSubmitError("Could not send your message right now. Please try again.");
      if (import.meta.env.DEV) {
        console.error("Contact submission unexpected error:", err);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const inputBaseClass = (hasError: boolean) =>
    `w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-white dark:bg-ink-900 border text-base text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 transition-colors focus-visible:outline-none focus-visible:ring-2 ${
      hasError
        ? "border-rose-500 dark:border-rose-400 focus-visible:ring-rose-500/30"
        : "border-slate-300 dark:border-ink-600 focus-visible:border-disha-purple dark:focus-visible:border-disha-purple-light focus-visible:ring-disha-purple/25"
    }`;

  const errorText = (field: FieldName) =>
    touched[field] && errors[field] ? (
      <p
        id={`contact-${field}-error`}
        className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 flex items-center gap-1"
      >
        <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{errors[field]}</span>
      </p>
    ) : null;

  const describedBy = (field: FieldName, hintId?: string) => {
    const ids: string[] = [];
    if (hintId) ids.push(hintId);
    if (touched[field] && errors[field]) ids.push(`contact-${field}-error`);
    return ids.length > 0 ? ids.join(" ") : undefined;
  };

  return (
    <div className="min-h-full bg-[#F8FAFC] dark:bg-ink-900 text-slate-900 dark:text-slate-50 flex flex-col pb-24 select-text">
      <LegalPageHeader
        title="Contact Us"
        onNavigateHome={onNavigateHome}
        variant="stacked"
        showClose={false}
      />

      {/* Single polite live region for screen reader announcements */}
      <div className="sr-only" aria-live="polite" role="status">
        {announcement}
      </div>

      <main className="max-w-lg w-full mx-auto px-4 py-6 sm:py-10 space-y-6 flex-1">
        {/* Minimal Title */}
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-50 tracking-tight">
            Contact Us
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Have a question or issue? Send us a message below.
          </p>
        </div>

        {/* Main Form */}
        <section
          aria-labelledby="contact-form-heading"
          className="bg-white dark:bg-ink-800 rounded-2xl border border-slate-200 dark:border-ink-600 p-5 sm:p-6 shadow-xs"
        >
          <h2 id="contact-form-heading" className="sr-only">
            Send a message
          </h2>

          {submitSuccess ? (
            <div role="status" className="py-4 text-center space-y-4">
              <div className="w-12 h-12 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
                  Message Sent
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Thanks for contacting us. We&apos;ll get back to you on your email soon.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setSubmitSuccess(false);
                    setSubmitError(null);
                    setAnnouncement("");
                  }}
                  className="flex-1 min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-ink-600 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-ink-700 text-sm font-semibold transition-colors cursor-pointer"
                >
                  Send Another
                </button>
                <button
                  type="button"
                  onClick={onStartPracticing}
                  className="flex-1 min-h-[44px] px-4 rounded-xl bg-disha-purple hover:bg-disha-purple-deep text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  Back to Practice
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              method="POST"
              noValidate
              aria-labelledby="contact-form-heading"
              className="space-y-4"
            >
              {submitError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200 text-sm flex items-start gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                  <span>{submitError}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="contact-full-name"
                  className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
                >
                  Name <span className="text-rose-500" aria-hidden="true">*</span>
                </label>
                <input
                  ref={(el) => {
                    fieldRefs.current.fullName = el;
                  }}
                  id="contact-full-name"
                  name="fullName"
                  type="text"
                  required
                  autoComplete="name"
                  enterKeyHint="next"
                  value={fullName}
                  onChange={(e) => handleFieldChange("fullName", e.target.value)}
                  onBlur={() => handleBlur("fullName")}
                  placeholder="Your name"
                  aria-invalid={Boolean(touched.fullName && errors.fullName)}
                  aria-describedby={describedBy("fullName")}
                  disabled={isSubmitting}
                  className={inputBaseClass(Boolean(touched.fullName && errors.fullName))}
                />
                {errorText("fullName")}
              </div>

              <div>
                <label
                  htmlFor="contact-email"
                  className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
                >
                  Email <span className="text-rose-500" aria-hidden="true">*</span>
                </label>
                <input
                  ref={(el) => {
                    fieldRefs.current.email = el;
                  }}
                  id="contact-email"
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="next"
                  value={email}
                  onChange={(e) => handleFieldChange("email", e.target.value)}
                  onBlur={() => handleBlur("email")}
                  placeholder="you@example.com"
                  aria-invalid={Boolean(touched.email && errors.email)}
                  aria-describedby={describedBy("email")}
                  disabled={isSubmitting}
                  className={inputBaseClass(Boolean(touched.email && errors.email))}
                />
                {errorText("email")}
              </div>

              <div>
                <label
                  htmlFor="contact-subject"
                  className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
                >
                  Topic <span className="text-rose-500" aria-hidden="true">*</span>
                </label>
                <div className="relative">
                  <select
                    ref={(el) => {
                      fieldRefs.current.subject = el;
                    }}
                    id="contact-subject"
                    name="subject"
                    required
                    value={subject}
                    onChange={(e) => handleFieldChange("subject", e.target.value)}
                    onBlur={() => handleBlur("subject")}
                    aria-invalid={Boolean(touched.subject && errors.subject)}
                    aria-describedby={describedBy("subject")}
                    disabled={isSubmitting}
                    className={`${inputBaseClass(Boolean(touched.subject && errors.subject))} appearance-none pr-10 cursor-pointer`}
                  >
                    <option value="">Select a topic</option>
                    {SUBJECT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="w-4 h-4 text-slate-500 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                </div>
                {errorText("subject")}
              </div>

              <div>
                <label
                  htmlFor="contact-message"
                  className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
                >
                  Message <span className="text-rose-500" aria-hidden="true">*</span>
                </label>
                <p id="contact-message-hint" className="text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                  At least 10 characters.
                </p>
                <textarea
                  ref={(el) => {
                    fieldRefs.current.message = el;
                  }}
                  id="contact-message"
                  name="message"
                  rows={4}
                  required
                  minLength={10}
                  maxLength={5000}
                  value={message}
                  onChange={(e) => handleFieldChange("message", e.target.value)}
                  onBlur={() => handleBlur("message")}
                  placeholder="Write your question or issue here..."
                  aria-invalid={Boolean(touched.message && errors.message)}
                  aria-describedby={describedBy("message", "contact-message-hint")}
                  disabled={isSubmitting}
                  className={`${inputBaseClass(Boolean(touched.message && errors.message))} resize-y font-hindi`}
                />
                {errorText("message")}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full min-h-[48px] px-5 rounded-xl bg-disha-purple hover:bg-disha-purple-deep active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-ink-800"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Sending...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" aria-hidden="true" />
                    <span>Send Message</span>
                  </>
                )}
              </button>
            </form>
          )}
        </section>

        {/* Simple Direct Contact Links */}
        <section aria-label="Direct contact links" className="divide-y divide-slate-200 dark:divide-ink-600 rounded-2xl border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 overflow-hidden">
          <a
            href="mailto:contact@dishapyq.online"
            className="flex items-center justify-between gap-3 px-4 min-h-[52px] hover:bg-slate-50 dark:hover:bg-ink-700/60 transition-colors"
          >
            <span className="flex items-center gap-3 text-sm font-medium text-slate-700 dark:text-slate-200">
              <Mail className="w-4 h-4 text-disha-purple dark:text-disha-purple-light shrink-0" aria-hidden="true" />
              Email
            </span>
            <span className="text-sm text-slate-900 dark:text-slate-50 font-medium truncate">
              contact@dishapyq.online
            </span>
          </a>

          <a
            href="https://t.me/disha2020_official"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-3 px-4 min-h-[52px] hover:bg-slate-50 dark:hover:bg-ink-700/60 transition-colors"
          >
            <span className="flex items-center gap-3 text-sm font-medium text-slate-700 dark:text-slate-200">
              <Send className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" aria-hidden="true" />
              Telegram
            </span>
            <span className="text-sm text-slate-900 dark:text-slate-50 font-medium truncate">
              @disha2020_official
            </span>
          </a>

          <a
            href="https://dishapyq.online"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-3 px-4 min-h-[52px] hover:bg-slate-50 dark:hover:bg-ink-700/60 transition-colors"
          >
            <span className="flex items-center gap-3 text-sm font-medium text-slate-700 dark:text-slate-200">
              <Globe className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true" />
              Website
            </span>
            <span className="text-sm text-slate-900 dark:text-slate-50 font-medium truncate">
              dishapyq.online
            </span>
          </a>
        </section>

        {/* Minimal Footer */}
        <footer className="pt-2 text-center space-y-2">
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400">
            <button
              type="button"
              onClick={onOpenAbout}
              className="hover:text-disha-purple dark:hover:text-disha-purple-light transition-colors cursor-pointer"
            >
              About
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={onOpenPrivacyPolicy}
              className="hover:text-disha-purple dark:hover:text-disha-purple-light transition-colors cursor-pointer"
            >
              Privacy
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={onOpenTerms}
              className="hover:text-disha-purple dark:hover:text-disha-purple-light transition-colors cursor-pointer"
            >
              Terms
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={onOpenDisclaimer}
              className="hover:text-disha-purple dark:hover:text-disha-purple-light transition-colors cursor-pointer"
            >
              Disclaimer
            </button>
          </div>
          <p className="text-xs text-slate-400 dark:text-slate-500">© 2026 DishaPYQ</p>
        </footer>
      </main>
    </div>
  );
};
