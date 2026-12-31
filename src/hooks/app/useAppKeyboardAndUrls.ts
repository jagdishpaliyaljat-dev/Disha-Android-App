import * as React from "react";
import { ActiveTab, AppSettings, Chapter, MCQSession, Question, Subject, UserProfile } from "../../types";
import { buildCanonicalPath, safeDecodeURIComponent } from "../../utils/routeNavigation";
import { getCanonicalOrigin, updateSEOHead, buildQuestionQAPageSchemas } from "../../utils/seoHelper";
import { getSEOForRoute } from "../../utils/routeSeoConfig";
import { crossTabSync } from "../../utils/crossTabSync";
import { isValidNotificationModalTarget } from "../../utils/notificationDestinations";
import { loadUserProfile } from "../../utils/userProfileStorage";

export interface UseAppKeyboardAndUrlsParams {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  selectedArticleSlug: string | null;
  selectedSubjectId: string | null;
  selectedChapterId: string | null;
  selectedTopicId: string | null;
  selectedCoachingId: string | null;
  selectedExamId: string | null;
  selectedSeriesId: string | null;
  activeSession: MCQSession | null;
  seoLandingQuestion: Question | null;
  setSeoLandingQuestion: React.Dispatch<React.SetStateAction<Question | null>>;
  combinedSubjects: Subject[];
  combinedChapters: Chapter[];
  combinedQuestions: Question[];
  userProfile: UserProfile | null;
  setUserProfile: React.Dispatch<React.SetStateAction<UserProfile | null>>;
  setSettings: React.Dispatch<React.SetStateAction<AppSettings>>;
  isPopStateRef: React.MutableRefObject<boolean>;
  isInitialMountRef: React.MutableRefObject<boolean>;
  handleNotificationDestinationRef: React.MutableRefObject<(target?: string | null) => void>;
  setAiTutorContextQuestion: React.Dispatch<React.SetStateAction<Question | null>>;
  setBattleInitialRoomCode: React.Dispatch<React.SetStateAction<string>>;
  setIsLiveBattleOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setGlobalSearchInitialQuery: React.Dispatch<React.SetStateAction<string>>;
  setIsGlobalSearchOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsKeyboardShortcutsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsSettingsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsPDFOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsFullExamOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsCustomTestOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsExamAnalyzerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsAITutorOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsLeaderboardOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsPremiumModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsStudentDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsLoginOpen: React.Dispatch<React.SetStateAction<boolean>>;
  handleNotificationDestination: (rawTarget?: string | null) => void;
  addToast: (type: "success" | "error" | "info", title: string, message: string) => void;
}

export function useAppKeyboardAndUrls(params: UseAppKeyboardAndUrlsParams) {
  const {
    activeTab,
    setActiveTab,
    selectedArticleSlug,
    selectedSubjectId,
    selectedChapterId,
    selectedTopicId,
    selectedCoachingId,
    selectedExamId,
    selectedSeriesId,
    activeSession,
    seoLandingQuestion,
    setSeoLandingQuestion,
    combinedSubjects,
    combinedChapters,
    combinedQuestions,
    setUserProfile,
    setSettings,
    isPopStateRef,
    isInitialMountRef,
    handleNotificationDestinationRef,
    setAiTutorContextQuestion,
    setIsAITutorOpen,
    setBattleInitialRoomCode,
    setIsLiveBattleOpen,
    setGlobalSearchInitialQuery,
    setIsGlobalSearchOpen,
    setIsKeyboardShortcutsOpen,
  } = params;

  // Sync URL with Tab, Subject, Chapter, Topic and Session changes
  React.useEffect(() => {
    if (typeof window === 'undefined') return;

    // Keep /question/:id clean permalink intact while viewing a question landing page
    if (seoLandingQuestion && /^\/question\/[^/]+\/?$/i.test(window.location.pathname)) {
      return;
    }

    // Preserve OAuth callback parameters (?code= / #access_token=) until Supabase finishes session exchange
    if (
      window.location.search.includes('code=') ||
      window.location.hash.includes('access_token=') ||
      window.location.search.includes('error_description=') ||
      window.location.hash.includes('error_description=')
    ) {
      return;
    }

    const targetPath = buildCanonicalPath(
      activeTab,
      selectedArticleSlug,
      selectedSubjectId,
      selectedChapterId,
      selectedTopicId,
      selectedCoachingId,
      selectedExamId,
      selectedSeriesId,
      Boolean(activeSession)
    );

    const currentPath = window.location.pathname + window.location.search;

    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      return;
    }

    if (isPopStateRef.current) {
      // Transition was caused by browser popstate (back/forward button)
      isPopStateRef.current = false;
      return;
    }

    if (currentPath !== targetPath) {
      window.history.pushState(
        {
          tab: activeTab,
          slug: selectedArticleSlug,
          subjectId: selectedSubjectId,
          chapterId: selectedChapterId,
          topicId: selectedTopicId,
          coachingId: selectedCoachingId,
          examId: selectedExamId,
          seriesId: selectedSeriesId,
          hasSession: Boolean(activeSession),
        },
        '',
        targetPath
      );
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- setters/refs passed from App.tsx are stable
  }, [activeTab, selectedArticleSlug, selectedSubjectId, selectedChapterId, selectedTopicId, selectedCoachingId, selectedExamId, selectedSeriesId, activeSession]);


  // Check for direct battle invite link (?battle=CODE or ?room=CODE)
  React.useEffect(() => {
    try {
      if (typeof window !== "undefined") {
        const urlParams = new URLSearchParams(window.location.search);
        let battleCode = urlParams.get("battle") || urlParams.get("room") || urlParams.get("quiz");

        if (!battleCode && window.location.hash) {
          const hashMatch = window.location.hash.match(/(?:battle|room)=([A-Za-z0-9]{4,8})/i);
          if (hashMatch) {
            battleCode = hashMatch[1];
          }
        }

        if (battleCode && battleCode.trim().length >= 4) {
          const cleanCode = battleCode.trim().toUpperCase();
          setBattleInitialRoomCode(cleanCode);
          setIsLiveBattleOpen(true);
        }
      }
    } catch (e) {
      console.error("[Battle Link] Error parsing URL query params:", e);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- setters/refs passed from App.tsx are stable
  }, []);
  React.useEffect(() => {
    const handleOpenAITutor = (e: any) => {
      import("../../utils/aiTutorService").then(({ setPendingAITutorPrompt, consumePendingAITutorPrompt }) => {
        if (e?.detail?.question) {
          consumePendingAITutorPrompt();
          setAiTutorContextQuestion(e.detail.question);
        } else if (typeof e?.detail?.initialPrompt === "string" && e.detail.initialPrompt.trim()) {
          setAiTutorContextQuestion(null);
          setPendingAITutorPrompt(e.detail.initialPrompt.trim());
        }
        setIsAITutorOpen(true);
      }).catch(() => {
        if (e?.detail?.question) {
          setAiTutorContextQuestion(e.detail.question);
        }
        setIsAITutorOpen(true);
      });
    };

    window.addEventListener("disha2020_open_ai_tutor", handleOpenAITutor);
    window.addEventListener("quizpro_open_ai_tutor", handleOpenAITutor);

    return () => {
      window.removeEventListener("disha2020_open_ai_tutor", handleOpenAITutor);
      window.removeEventListener("quizpro_open_ai_tutor", handleOpenAITutor);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- setters/refs passed from App.tsx are stable
  }, []);


  // Open modal overlay if Web Push SW navigated to /?open=<modalKey>
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const openParam = params.get('open');
    if (openParam && isValidNotificationModalTarget(openParam)) {
      params.delete('open');
      const nextQs = params.toString();
      const nextUrl = window.location.pathname + (nextQs ? `?${nextQs}` : '') + window.location.hash;
      window.history.replaceState({}, document.title, nextUrl);
      handleNotificationDestinationRef.current(openParam);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- setters/refs passed from App.tsx are stable
  }, []);

  // Global Desktop Keyboard Shortcuts Listener
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      const isInput =
        activeEl?.tagName === "INPUT" ||
        activeEl?.tagName === "TEXTAREA" ||
        (activeEl as HTMLElement)?.isContentEditable;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsGlobalSearchOpen((prev) => !prev);
      } else if (!isInput && (e.key === "?" || (e.shiftKey && e.key === "/"))) {
        e.preventDefault();
        setIsKeyboardShortcutsOpen((prev) => !prev);
      } else if (!isInput && e.altKey && e.key === "1") {
        e.preventDefault();
        setActiveTab("home");
      } else if (!isInput && e.altKey && e.key === "2") {
        e.preventDefault();
        setActiveTab("topics");
      } else if (!isInput && e.altKey && e.key === "3") {
        e.preventDefault();
        setActiveTab("live_tests");
      } else if (!isInput && e.altKey && e.key === "4") {
        e.preventDefault();
        setActiveTab("pyq_vault");
      } else if (!isInput && e.altKey && e.key === "5") {
        e.preventDefault();
        setActiveTab("wrong");
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- setters/refs passed from App.tsx are stable
  }, [setActiveTab]);

  // Cross-Tab Synchronization Listener (BroadcastChannel + storage event fallback)
  React.useEffect(() => {
    return crossTabSync.subscribe((event) => {
      if (event.type === "THEME_CHANGED") {
        setSettings((prev) => {
          if (prev.darkMode !== event.darkMode) {
            return { ...prev, darkMode: event.darkMode };
          }
          return prev;
        });
      } else if (event.type === "AUTH_STATE_CHANGED") {
        const fresh = loadUserProfile();
        setUserProfile(fresh);
      }
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps -- setters/refs passed from App.tsx are stable
  }, []);

  // Detect URL query parameter for Sitelinks Searchbox (e.g. ?q=ras or ?search=geography)
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const params = new URLSearchParams(window.location.search);
      const query = params.get('q') || params.get('search');
      if (query && query.trim()) {
        setGlobalSearchInitialQuery(query.trim());
        setIsGlobalSearchOpen(true);
      }
    } catch {
      // Ignore URL parsing errors
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- setters/refs passed from App.tsx are stable
  }, []);

  // Detect URL query parameter for Live Quiz Battle (e.g. ?battle=849201 via WhatsApp invite)
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const params = new URLSearchParams(window.location.search);
      const battleCode = params.get('battle');
      if (battleCode) {
        setBattleInitialRoomCode(battleCode.toUpperCase().trim());
        setIsLiveBattleOpen(true);
      }
    } catch {
      // Ignore URL parsing errors
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- setters/refs passed from App.tsx are stable
  }, []);

  // Show Play Store download popup in web app when a test/practice session closes

  const [examHubHasPapers, setExamHubHasPapers] = React.useState<boolean | undefined>(undefined);

  // Update dynamic SEO <head> tags on route/curriculum navigation
  React.useEffect(() => {
    const path = typeof window !== "undefined" ? window.location.pathname || "/" : "/";
    // Question permalink view manages its own <head>, canonical URL & Schema.org markup
    if (/^\/question\/[^/]+\/?$/i.test(path)) {
      return;
    }

    const selectedSub = selectedSubjectId
      ? combinedSubjects.find((s) => s.id === selectedSubjectId)?.name || null
      : null;
    const selectedChap = selectedChapterId
      ? combinedChapters.find((c) => c.id === selectedChapterId)?.title || null
      : null;

    // For individual articles, NewsPage sets rich NewsArticle/FAQPage JSON-LD & meta tags directly
    if (!(activeTab === 'news' && selectedArticleSlug)) {
      const cleanPath = path.length > 1 ? path.replace(/\/+$/, "") : "/";
      const topicMatch = cleanPath.match(/^\/topics\/([^/]+)$/i);
      const examMatch = cleanPath.match(/^\/exam\/(.+)$/i);

      const seoOptions = getSEOForRoute(activeTab, {
        subjectName: selectedSub,
        chapterTitle: selectedChap,
        articleSlug: selectedArticleSlug,
        topicSlug: activeTab === "topics" && topicMatch ? safeDecodeURIComponent(topicMatch[1]) : null,
        examSlug: activeTab === "pyq_vault" && examMatch ? safeDecodeURIComponent(examMatch[1]) : null,
        hasExamPapers: activeTab === "pyq_vault" && examMatch ? examHubHasPapers : undefined,
      });

      // Preserve deep /exam/:slug and /topics/:slug canonicals against localhost/production origin
      if (
        (topicMatch && activeTab === "topics") ||
        (examMatch && activeTab === "pyq_vault")
      ) {
        seoOptions.canonicalUrl = `${getCanonicalOrigin()}${cleanPath}`;
      }

      updateSEOHead(seoOptions);
    }
  }, [activeTab, selectedArticleSlug, selectedSubjectId, selectedChapterId, selectedExamId, examHubHasPapers, combinedSubjects, combinedChapters]);


  // Resolve /question/:id deep-link for Testbook-style Google Search landing
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const path = window.location.pathname || '';
    const hasQuestionPath = path.startsWith('/question/');
    const hasQuestionQuery = window.location.search.includes('question=');
    if (!hasQuestionPath && !hasQuestionQuery) return;
    const match = path.match(/^\/question\/([^/]+)\/?$/i);
    const paramQ = new URLSearchParams(window.location.search).get('question');
    const rawId = match?.[1] ? safeDecodeURIComponent(match[1]) : paramQ ? paramQ.trim() : '';
    if (!rawId) return;

    let cancelled = false;
    const localMatch = combinedQuestions.find((q) => q.id === rawId);
    if (localMatch) {
      setSeoLandingQuestion(localMatch);
      updateSEOHead({
        title: `${localMatch.text.slice(0, 44).trim()}… | DishaPYQ`,
        description: `${localMatch.text.slice(0, 105).trim()} — Official answer & Hindi explanation on DishaPYQ.`,
        canonicalUrl: `https://dishapyq.online/question/${encodeURIComponent(localMatch.id)}`,
        ogType: 'article',
        jsonLdSchemas: buildQuestionQAPageSchemas(localMatch, 'https://dishapyq.online'),
      });
      return;
    }

    (async () => {
      try {
        const { supabase } = await import('../../lib/supabase');
        const { CORE_QUESTION_SELECT, STRUCTURED_QUESTION_SELECT, isMissingColumnError, mapSupabaseQuestionRow } = await import('../../utils/supabaseSyncService');
        let { data, error }: { data: any[] | null; error: any } = await supabase
          .from('questions')
          .select(STRUCTURED_QUESTION_SELECT)
          .eq('id', rawId)
          .limit(1);
        if (error && isMissingColumnError(error)) {
          const retry = await supabase
            .from('questions')
            .select(CORE_QUESTION_SELECT)
            .eq('id', rawId)
            .limit(1);
          data = retry.data as any[] | null;
        }
        if (!cancelled && Array.isArray(data) && data.length > 0) {
          const mapped: Question = mapSupabaseQuestionRow(data[0]);
          setSeoLandingQuestion(mapped);
          updateSEOHead({
            title: `${mapped.text.slice(0, 44).trim()}… | DishaPYQ`,
            description: `${mapped.text.slice(0, 105).trim()} — Official answer & Hindi explanation on DishaPYQ.`,
            canonicalUrl: `https://dishapyq.online/question/${encodeURIComponent(mapped.id)}`,
            ogType: 'article',
            jsonLdSchemas: buildQuestionQAPageSchemas(mapped, 'https://dishapyq.online'),
          });
        }
      } catch (err) {
        console.warn('[SEO Question Landing] Failed to fetch question:', err);
      }
    })();

    return () => {
      cancelled = true;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- setters/refs passed from App.tsx are stable
  }, [combinedQuestions]);


  return {
    examHubHasPapers,
    setExamHubHasPapers,
  };
}
