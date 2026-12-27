import { ShareData } from "../components/ShareModal";
import { PYQPaper, LiveTest, Chapter, Subject, Question, NewsArticle, Topic } from "../types";
import { supabase } from "../lib/supabase";
import { normalizeTable } from "./tableUtils";
import { loadLocalPYQPapers } from "./pyqStorage";
import { loadLocalLiveTests } from "./liveTestStorage";
import { fetchQuestionsByTopic } from "./supabaseSyncService";
import { safeDecodeURIComponent } from "./routeNavigation";
import { getPublicShareOrigin } from "../config/siteConfig";

export type ShareContentType =
  | "test"
  | "pyq"
  | "practice"
  | "subject"
  | "chapter"
  | "topic"
  | "livetest"
  | "news"
  | "question";

export interface ResolvedShareContent {
  type: ShareContentType;
  id: string;
  data?: any;
  title?: string;
  subtitle?: string;
}

/**
 * Generates a unique, canonical share URL for any content item
 */
export function getShareUrl(type: ShareContentType, id: string): string {
  const origin = getPublicShareOrigin();
  return `${origin}/share/${type}/${encodeURIComponent(id)}`;
}

/**
 * Parses pathname and search parameters to extract share content type and ID
 */
export function parseShareUrl(
  pathname: string,
  search: string
): { type: ShareContentType; id: string } | null {
  if (!pathname) return null;

  // 1. Check standard /share/:type/:id format
  if (pathname.startsWith("/share/")) {
    const parts = pathname.replace("/share/", "").split("/").filter(Boolean);
    if (parts.length >= 2) {
      const type = parts[0].toLowerCase() as ShareContentType;
      const id = safeDecodeURIComponent(parts.slice(1).join("/"));
      if (id && id.trim()) {
        return { type, id: id.trim() };
      }
    }
  }

  // 2. Check direct URL routes (e.g., /pyq/123, /livetest/456, /chapter/789, /news/slug)
  const directMatch = pathname.match(
    /^\/(pyq|livetest|chapter|topic|subject|test|practice|news|question)\/([^\/]+)/i
  );
  if (directMatch) {
    const type = directMatch[1].toLowerCase() as ShareContentType;
    const id = safeDecodeURIComponent(directMatch[2]);
    if (id && id.trim()) {
      return { type, id: id.trim() };
    }
  }

  // 3. Check search params (e.g., ?shareType=pyq&shareId=123 or ?share=test&id=123)
  if (search) {
    const params = new URLSearchParams(search);
    const shareType = params.get("shareType") || params.get("share") || params.get("type");
    const shareId = params.get("shareId") || params.get("id");

    if (shareType && shareId && shareId.trim()) {
      return {
        type: shareType.toLowerCase() as ShareContentType,
        id: shareId.trim(),
      };
    }
  }

  return null;
}

/**
 * Builds ShareData payload for PYQ Paper
 */
export function buildPYQShareData(paper: PYQPaper): ShareData {
  const url = getShareUrl("pyq", paper.id);
  const title = paper.title || `${paper.examBoard} ${paper.paperYear} PYQ Paper`;
  const text = `Solve authentic ${paper.examBoard || "Official"} ${paper.paperYear || ""} Previous Year Question Paper on Disha PYQ with verified answer key & explanations.`;
  return {
    title,
    text,
    url,
    category: "PYQ Paper",
  };
}

/**
 * Builds ShareData payload for Live Test
 */
export function buildLiveTestShareData(test: LiveTest): ShareData {
  const url = getShareUrl("livetest", test.id);
  const title = test.title || "Live Mock Exam";
  const text = `Attempt live mock test for ${test.examCategory || "Competitive Exams"} on Disha PYQ with instant score analysis and state ranking.`;
  return {
    title,
    text,
    url,
    category: "Live Test Series",
  };
}

/**
 * Builds ShareData payload for Chapter / Practice Set
 */
export function buildChapterShareData(chapter: Chapter, subjectName?: string): ShareData {
  const url = getShareUrl("chapter", chapter.id);
  const title = chapter.title || "Chapter MCQs Practice";
  const text = `Practice bilingual multiple-choice questions for ${chapter.title} (${subjectName || "Disha PYQ"}) with instant explanations.`;
  return {
    title,
    text,
    url,
    category: "Chapter Practice",
  };
}

/**
 * Builds ShareData payload for News Article
 */
export function buildNewsShareData(article: NewsArticle): ShareData {
  const url = getShareUrl("news", article.slug || article.id);
  const title = article.title;
  const text = article.excerpt || "Read verified exam notifications and study strategies on Disha PYQ.";
  return {
    title,
    text,
    url,
    category: "Exam News & Strategy",
  };
}

/**
 * Builds ShareData payload for Topic Practice
 */
export function buildTopicShareData(topic: Topic, subjectName?: string): ShareData {
  const url = getShareUrl("topic", topic.id);
  const title = topic.title || "Topic MCQs Practice";
  const text = `Attempt specialized practice quiz on ${topic.title} (${subjectName || "Disha PYQ"}) with conceptual notes and instant result analysis.`;
  return {
    title,
    text,
    url,
    category: "Topic Quiz",
  };
}

/**
 * Builds ShareData payload for Custom Test
 */
export function buildCustomTestShareData(testTitle: string, testId: string): ShareData {
  const url = getShareUrl("test", testId);
  return {
    title: testTitle || "Practice MCQ Test",
    text: `Take this timed practice test "${testTitle}" on Disha PYQ.`,
    url,
    category: "Mock Test",
  };
}

/**
 * Attempts to fetch content if not present in local state
 */
export async function fetchShareContentFromCloud(
  type: ShareContentType,
  id: string
): Promise<any | null> {
  try {
    if (type === "pyq") {
      const list = loadLocalPYQPapers();
      const match = list.find((p) => p.id === id);
      if (match) return match;
    }

    if (type === "livetest") {
      const list = loadLocalLiveTests();
      const match = list.find((t) => t.id === id);
      if (match) return match;
    }

    if (type === "news") {
      // Exam News & Guides moved to https://dishapyq.online/news (dishapyq-website repo)
      return null;
    }

    if (type === "question") {
      const { CORE_QUESTION_SELECT, STRUCTURED_QUESTION_SELECT, isMissingColumnError, mapSupabaseQuestionRow } = await import("./supabaseSyncService");
      let { data, error }: { data: any; error: any } = await supabase
        .from("questions")
        .select(STRUCTURED_QUESTION_SELECT)
        .eq("id", id)
        .maybeSingle();

      if (error && isMissingColumnError(error)) {
        const retry = await supabase
          .from("questions")
          .select(CORE_QUESTION_SELECT)
          .eq("id", id)
          .maybeSingle();
        data = retry.data;
        error = retry.error;
      }

      if (!error && data) {
        return mapSupabaseQuestionRow(data, {
          question: (data as any).question,
        }) as unknown as Question;
      }
    }

    if (type === "topic") {
      const { data: topicData } = await supabase.from("topics").select("id,name,hindi_name,chapter_id,subject_id,order_index").eq("id", id).maybeSingle();
      if (topicData) {
        const questions = await fetchQuestionsByTopic(id);
        return {
          id: topicData.id,
          name: topicData.name,
          hindiName: topicData.hindi_name,
          chapterId: topicData.chapter_id,
          questions,
        };
      }
    }
  } catch (err) {
    console.warn(`[ShareService] Fetch notice for ${type}:${id}`, err);
  }

  return null;
}
