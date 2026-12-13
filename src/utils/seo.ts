import { SITE_CONFIG, resolvePublicOgImageUrl } from "../config/siteConfig";

/**
 * Schema.org JSON-LD builders for DishaPYQ (BreadcrumbList, Quiz QAPage, FAQPage).
 * NOTE: live <head> management happens in seoHelper.ts (updateSEOHead via
 * routeSeoConfig). The parallel updateDocumentHead implementation that used
 * to live here had zero callers and was removed in the 2026-12-13 audit
 * cleanup — this module is builders-only now.
 */


export interface SEOMetadata {
  title: string;
  description: string;
  canonicalUrl: string;
  ogType?: "website" | "article";
  ogImage?: string;
  robots?: string;
  jsonLd?: object | object[];
  hasHindiAlternate?: boolean;
  articleData?: {
    publishedTime?: string;
    modifiedTime?: string;
    author?: string;
    section?: string;
    tags?: string[];
  };
}


/**
 * Builds standard BreadcrumbList JSON-LD object for Google Search.
 */
export function buildBreadcrumbJsonLd(items: { name: string; url: string }[]): object {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": items.map((item, index) => ({
      "@type": "ListItem",
      "position": index + 1,
      "name": item.name,
      "item": item.url,
    })),
  };
}

export interface QuizQuestionItem {
  questionText: string;
  options: string[];
  correctAnswer: string;
  explanation?: string;
}

export interface QuizSchemaOptions {
  name: string;
  description: string;
  questions: QuizQuestionItem[];
}

/**
 * Builds Google-certified Schema.org Quiz & Practice Problems JSON-LD markup.
 */
export function generateQuizSchema(options: QuizSchemaOptions): Record<string, any> {
  return {
    "@context": "https://schema.org",
    "@type": "Quiz",
    "name": options.name,
    "description": options.description,
    "educationalLevel": "Competitive Examination",
    "about": {
      "@type": "Thing",
      "name": "Rajasthan Competitive Examinations",
    },
    "hasPart": options.questions.map((q) => ({
      "@type": "Question",
      "eduQuestionType": "Multiple choice",
      "text": q.questionText,
      "suggestedAnswer": q.options.map((opt) => ({
        "@type": "Answer",
        "text": opt,
      })),
      "acceptedAnswer": {
        "@type": "Answer",
        "text": q.correctAnswer,
        ...(q.explanation ? { "comment": { "@type": "Comment", "text": q.explanation } } : {}),
      },
    })),
  };
}

export interface FAQItem {
  question: string;
  answer: string;
}

/**
 * Builds Google-certified Schema.org FAQPage JSON-LD markup.
 */
export function generateFAQSchema(faqs: FAQItem[]): Record<string, any> {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": faqs.map((faq) => ({
      "@type": "Question",
      "name": faq.question,
      "acceptedAnswer": {
        "@type": "Answer",
        "text": faq.answer,
      },
    })),
  };
}
