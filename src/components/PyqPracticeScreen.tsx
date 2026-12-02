import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Grid2X2,
  Languages,
  MoreVertical,
  RotateCcw,
  Sparkles,
  X,
  XCircle,
} from "lucide-react";

export interface ExamSource {
  exam: string;
  year: number | string;
}

export interface PyqQuestionItem {
  id: string;
  questionHi: string;
  questionEn: string;
  /** Four primary options (A-D); Option E is appended automatically */
  optionsHi: [string, string, string, string];
  optionsEn: [string, string, string, string];
  /** 0 = A, 1 = B, 2 = C, 3 = D */
  correctIndex: 0 | 1 | 2 | 3;
  examSources: ExamSource[];
  explanation: {
    headingHi: string;
    headingEn: string;
    bulletsHi: { label: string; value: string }[];
    bulletsEn: { label: string; value: string }[];
    bookReference?: string;
  };
}

export interface PyqPracticeScreenProps {
  topicTitle?: string;
  subtitle?: string;
  questions?: PyqQuestionItem[];
  initialLanguage?: "hi" | "en";
  onBack?: () => void;
}

export const SAMPLE_PYQ_QUESTIONS: PyqQuestionItem[] = [
  {
    id: "pyq-luni-multi",
    questionHi: "पश्चिमी राजस्थान अथवा मरुस्थलीय क्षेत्र की सबसे लंबी नदी कौन-सी है?",
    questionEn: "Which is the longest river in Western Rajasthan or the desert region?",
    optionsHi: ["माही", "बनास", "चम्बल", "लूनी"],
    optionsEn: ["Mahi", "Banas", "Chambal", "Luni"],
    correctIndex: 3,
    examSources: [
      { exam: "RAS Pre", year: 2018 },
      { exam: "Patwar", year: 2021 },
      { exam: "CET (Graduation)", year: 2023 },
      { exam: "RSMSSB JE", year: 2024 },
      { exam: "REET Level-2", year: 2022 },
    ],
    explanation: {
      headingHi: "सही उत्तर: D) लूनी",
      headingEn: "Correct Answer: D) Luni",
      bulletsHi: [
        { label: "उद्गम", value: "नाग पहाड़ (अजमेर) से 'सागरमती' के नाम से निकलती है।" },
        { label: "कुल लंबाई", value: "लगभग 495 किमी (राजस्थान में ~330 किमी) — मरुस्थल की सबसे लंबी नदी।" },
        { label: "समापन", value: "कच्छ के रण (गुजरात) में विलुप्त होती है (अंतःप्रवाही/अरब सागरीय अपवाह)।" },
        { label: "उपनाम", value: "मरुगंगा, लवणवती; बालोतरा के बाद इसका जल खारा हो जाता है।" },
      ],
      bulletsEn: [
        { label: "Origin", value: "Originates from Nag Pahar (Ajmer) initially known as 'Sagarmati'." },
        { label: "Length", value: "Approx. 495 km total (~330 km in Rajasthan) — longest river of the Thar desert." },
        { label: "Endpoint", value: "Disappears into the Rann of Kutch (Gujarat)." },
        { label: "Nicknames", value: "Maruganga, Lavanavati; water turns saline after Balotra." },
      ],
      bookReference: "राजस्थान हिंदी ग्रंथ अकादमी — राजस्थान का भूगोल (हरिमोहन सक्सेना)",
    },
  },
  {
    id: "pyq-single-lab",
    questionHi: "राजस्थान में 'मावट' (शीतकालीन वर्षा) मुख्यतः किस कारण से होती है?",
    questionEn: "Winter rainfall ('Mawath') in Rajasthan is primarily caused by which phenomenon?",
    optionsHi: [
      "दक्षिण-पश्चिमी मानसून",
      "पश्चिमी विक्षोभ (भूमध्यसागरीय चक्रवात)",
      "बंगाल की खाड़ी का मानसून",
      "स्थानीय संवहनीय धाराएँ",
    ],
    optionsEn: [
      "South-West Monsoon",
      "Western Disturbances (Mediterranean Cyclones)",
      "Bay of Bengal Monsoon",
      "Local Convectional Currents",
    ],
    correctIndex: 1,
    examSources: [{ exam: "RSMSSB Lab Assistant", year: 2019 }],
    explanation: {
      headingHi: "सही उत्तर: B) पश्चिमी विक्षोभ (भूमध्यसागरीय चक्रवात)",
      headingEn: "Correct Answer: B) Western Disturbances (Mediterranean Cyclones)",
      bulletsHi: [
        { label: "स्रोत", value: "शीत ऋतु (दिसंबर–फरवरी) में भूमध्य सागर से उठने वाले शीतोष्ण कटिबंधीय चक्रवात।" },
        { label: "कृषि महत्व", value: "रबी की फसल (विशेषतः गेहूँ, चना, सरसों) के लिए अमृत समान — इसे 'गोल्डन ड्रॉप्स' कहते हैं।" },
        { label: "प्रभावित क्षेत्र", value: "उत्तरी एवं उत्तर-पश्चिमी राजस्थान (श्रीगंगानगर, हनुमानगढ़, बीकानेर) में सर्वाधिक।" },
      ],
      bulletsEn: [
        { label: "Source", value: "Temperate cyclones originating over the Mediterranean Sea during winter (Dec–Feb)." },
        { label: "Crop Impact", value: "Highly beneficial for Rabi crops (wheat, gram, mustard) — called 'Golden Drops'." },
        { label: "Region", value: "Most prominent in Northern and North-Western Rajasthan." },
      ],
      bookReference: "NCERT Class 11 — भारत: भौतिक पर्यावरण",
    },
  },
];

const OPTION_LETTERS = ["A", "B", "C", "D", "E"] as const;

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export const PyqPracticeScreen: React.FC<PyqPracticeScreenProps> = ({
  topicTitle = "अपवाह तंत्र एवं जलवायु",
  subtitle = "DISHA PYQ",
  questions = SAMPLE_PYQ_QUESTIONS,
  initialLanguage = "hi",
  onBack,
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [language, setLanguage] = useState<"hi" | "en">(initialLanguage);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [bookmarkedIds, setBookmarkedIds] = useState<Record<string, boolean>>({});
  const [expandedExamsIds, setExpandedExamsIds] = useState<Record<string, boolean>>({});
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const currentQuestion = questions[currentIndex] || questions[0];

  useEffect(() => {
    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const selectedOption = currentQuestion ? selectedAnswers[currentQuestion.id] : undefined;
  const isSolutionRevealed = currentQuestion ? Boolean(revealedIds[currentQuestion.id]) : false;
  const isBookmarked = currentQuestion ? Boolean(bookmarkedIds[currentQuestion.id]) : false;
  const isExamsExpanded = currentQuestion ? Boolean(expandedExamsIds[currentQuestion.id]) : false;

  const optionLabels = useMemo(() => {
    if (!currentQuestion) return [];
    const primary = language === "hi" ? currentQuestion.optionsHi : currentQuestion.optionsEn;
    const optionE =
      language === "hi"
        ? "अनुत्तरित प्रश्न (Option E)"
        : "Question not attempted (Option E)";
    return [...primary, optionE];
  }, [currentQuestion, language]);

  if (!currentQuestion) return null;

  const handleSelectOption = (idx: number) => {
    setSelectedAnswers((prev) => ({ ...prev, [currentQuestion.id]: idx }));
  };

  const handleToggleBookmark = () => {
    setBookmarkedIds((prev) => ({
      ...prev,
      [currentQuestion.id]: !prev[currentQuestion.id],
    }));
  };

  const handlePrimaryAction = () => {
    // 1. If solution is not yet visible, reveal it (submit/view solution)
    if (!isSolutionRevealed) {
      setRevealedIds((prev) => ({ ...prev, [currentQuestion.id]: true }));
      return;
    }
    // 2. Otherwise advance to next question (wrap or stay at end)
    if (currentIndex < questions.length - 1) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      setCurrentIndex(0);
    }
  };

  const handlePrevious = () => {
    if (currentIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
    }
  };

  const handleResetQuestion = () => {
    setSelectedAnswers((prev) => {
      const next = { ...prev };
      delete next[currentQuestion.id];
      return next;
    });
    setRevealedIds((prev) => {
      const next = { ...prev };
      delete next[currentQuestion.id];
      return next;
    });
    setIsMenuOpen(false);
  };

  const examCount = currentQuestion.examSources.length;
  const visibleExams =
    examCount > 3 && !isExamsExpanded
      ? currentQuestion.examSources.slice(0, 3)
      : currentQuestion.examSources;

  const primaryButtonLabel = !isSolutionRevealed
    ? selectedOption !== undefined
      ? language === "hi"
        ? "सबमिट करें और व्याख्या देखें"
        : "Submit & View Solution"
      : language === "hi"
        ? "व्याख्या देखें"
        : "View Solution"
    : currentIndex < questions.length - 1
      ? language === "hi"
        ? "अगला प्रश्न →"
        : "Next Question →"
      : language === "hi"
        ? "पहला प्रश्न देखें"
        : "Back to First";

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0D091F] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* 1. TOP HEADER BAR */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#130E26]/95 backdrop-blur-md border-b border-slate-200/80 dark:border-[#31275E] px-3 sm:px-5 py-2.5">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-2">
          {/* Left: Back + Title */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Go back"
              className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#1F183D] dark:hover:bg-[#2B2252] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5 text-slate-700 dark:text-slate-200" />
            </button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                {topicTitle}
              </h1>
              <p className="text-[11px] font-bold tracking-wider uppercase text-[#7045D8] dark:text-[#A78BFA] truncate">
                {subtitle} • Q{currentIndex + 1}/{questions.length}
              </p>
            </div>
          </div>

          {/* Right: Timer, Palette, Bookmark, More */}
          <div className="flex items-center gap-1.5 shrink-0 relative">
            <div
              aria-label="Question timer"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-purple-50 dark:bg-[#211942] border border-purple-200/80 dark:border-[#3A2E6E] text-xs font-mono font-bold text-[#7045D8] dark:text-[#C4B5FD]"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{formatTimer(elapsedSeconds)}</span>
            </div>

            <button
              type="button"
              onClick={() => setIsPaletteOpen(true)}
              aria-label="Question Palette"
              title="Question Palette"
              className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#1F183D] dark:hover:bg-[#2B2252] flex items-center justify-center transition-colors cursor-pointer"
            >
              <Grid2X2 className="w-4 h-4 text-slate-700 dark:text-slate-200" />
            </button>

            <button
              type="button"
              onClick={handleToggleBookmark}
              aria-label={isBookmarked ? "Remove Bookmark" : "Bookmark Question"}
              title={isBookmarked ? "Bookmarked" : "Bookmark"}
              className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                isBookmarked
                  ? "bg-amber-100 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400"
                  : "bg-slate-100 hover:bg-slate-200 dark:bg-[#1F183D] dark:hover:bg-[#2B2252] text-slate-600 dark:text-slate-300"
              }`}
            >
              <Bookmark className={`w-4 h-4 ${isBookmarked ? "fill-current" : ""}`} />
            </button>

            <button
              type="button"
              onClick={() => setIsMenuOpen((prev) => !prev)}
              aria-label="More options"
              className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#1F183D] dark:hover:bg-[#2B2252] flex items-center justify-center transition-colors cursor-pointer"
            >
              <MoreVertical className="w-4 h-4 text-slate-700 dark:text-slate-200" />
            </button>

            {isMenuOpen && (
              <div className="absolute right-0 top-11 w-48 rounded-2xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] shadow-xl p-1.5 z-40 space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setLanguage((prev) => (prev === "hi" ? "en" : "hi"));
                    setIsMenuOpen(false);
                  }}
                  className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold hover:bg-slate-100 dark:hover:bg-[#261E4A] flex items-center gap-2 cursor-pointer"
                >
                  <Languages className="w-4 h-4 text-[#7045D8] dark:text-[#A78BFA]" />
                  <span>{language === "hi" ? "Switch to English" : "हिन्दी में देखें"}</span>
                </button>
                <button
                  type="button"
                  onClick={handleResetQuestion}
                  className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold hover:bg-slate-100 dark:hover:bg-[#261E4A] flex items-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4 text-slate-500" />
                  <span>{language === "hi" ? "उत्तर रीसेट करें" : "Clear Response"}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* MAIN SCROLLABLE CONTENT */}
      <main className="flex-1 w-full max-w-3xl mx-auto px-3.5 sm:px-5 pt-4 pb-28 space-y-4">
        {/* 2. QUESTION & EXAM SOURCE CARD */}
        <section className="rounded-2xl bg-white dark:bg-[#171130] border border-slate-200/90 dark:border-[#2E2459] p-4 sm:p-5 shadow-xs space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-slate-100 dark:bg-[#241C47] text-xs font-extrabold text-slate-700 dark:text-slate-200">
              Q.{currentIndex + 1}
            </span>
            <button
              type="button"
              onClick={() => setLanguage((prev) => (prev === "hi" ? "en" : "hi"))}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-50 dark:bg-[#241C47] text-[11px] font-bold text-[#7045D8] dark:text-[#C4B5FD] hover:brightness-95 cursor-pointer"
            >
              <Languages className="w-3.5 h-3.5" />
              <span>{language === "hi" ? "HI / EN" : "EN / HI"}</span>
            </button>
          </div>

          <p className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-[1.75] tracking-normal">
            {language === "hi" ? currentQuestion.questionHi : currentQuestion.questionEn}
          </p>

          {/* Exam Source Tags: Repeated vs Single Exam */}
          {examCount > 1 ? (
            <div className="pt-1 flex flex-wrap items-center gap-1.5" data-testid="multi-exam-sources">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/15 dark:bg-amber-500/20 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-[11px] font-extrabold">
                <Sparkles className="w-3 h-3" />
                <span>{language === "hi" ? "Repeatedly Asked" : "Repeatedly Asked"}</span>
              </span>

              {visibleExams.map((src, idx) => (
                <span
                  key={`${src.exam}-${src.year}-${idx}`}
                  className="inline-flex items-center px-2.5 py-1 rounded-full bg-slate-100 dark:bg-[#231B45] border border-slate-200 dark:border-[#362B66] text-slate-700 dark:text-slate-200 text-[11px] font-semibold"
                >
                  {src.exam} {src.year}
                </span>
              ))}

              {examCount > 3 && (
                <button
                  type="button"
                  onClick={() =>
                    setExpandedExamsIds((prev) => ({
                      ...prev,
                      [currentQuestion.id]: !prev[currentQuestion.id],
                    }))
                  }
                  className="px-2.5 py-1 rounded-full bg-purple-50 dark:bg-[#281F50] text-[#7045D8] dark:text-[#C4B5FD] text-[11px] font-bold hover:underline cursor-pointer"
                >
                  {isExamsExpanded
                    ? language === "hi"
                      ? "कम देखें"
                      : "Show less"
                    : `+${examCount - 3} more`}
                </button>
              )}
            </div>
          ) : examCount === 1 ? (
            <div className="pt-1 flex flex-wrap items-center gap-1.5" data-testid="single-exam-source">
              <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-slate-100 dark:bg-[#231B45] border border-slate-200 dark:border-[#362B66] text-slate-700 dark:text-slate-200 text-[11px] font-semibold">
                {currentQuestion.examSources[0].exam} {currentQuestion.examSources[0].year}
              </span>
            </div>
          ) : null}
        </section>

        {/* 3. OPTIONS LIST (A, B, C, D, E) */}
        <section className="space-y-2.5" role="radiogroup" aria-label="Answer Options">
          {optionLabels.map((label, idx) => {
            const letter = OPTION_LETTERS[idx];
            const isSelected = selectedOption === idx;
            const isCorrect = idx === currentQuestion.correctIndex;
            const isOptionE = idx === 4;

            let cardClasses =
              "bg-white dark:bg-[#171130] border-slate-200/90 dark:border-[#2E2459] hover:border-[#7045D8]/50";
            let badgeClasses =
              "bg-slate-100 dark:bg-[#241C47] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-[#3A2E6E]";

            if (isSolutionRevealed) {
              if (isCorrect) {
                cardClasses =
                  "bg-emerald-50/90 dark:bg-emerald-950/35 border-emerald-500 ring-1 ring-emerald-500/35 shadow-[0_0_16px_rgba(16,185,129,0.14)]";
                badgeClasses = "bg-emerald-600 text-white border-emerald-600";
              } else if (isSelected && !isCorrect) {
                cardClasses =
                  "bg-rose-50/90 dark:bg-rose-950/35 border-rose-500 ring-1 ring-rose-500/35";
                badgeClasses = "bg-rose-600 text-white border-rose-600";
              }
            } else if (isSelected) {
              cardClasses =
                "bg-purple-50/80 dark:bg-[#231A4A] border-[#7045D8] dark:border-[#A78BFA] ring-1 ring-[#7045D8]/35 shadow-[0_0_14px_rgba(112,69,216,0.12)]";
              badgeClasses = "bg-[#7045D8] text-white border-[#7045D8]";
            }

            return (
              <button
                key={letter}
                type="button"
                role="radio"
                aria-checked={isSelected}
                data-testid={`pyq-option-${letter}`}
                onClick={() => handleSelectOption(idx)}
                className={`w-full min-h-[56px] px-3.5 py-3 rounded-2xl border text-left flex items-center justify-between gap-3 transition-all active:scale-[0.99] cursor-pointer ${cardClasses}`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-8 h-8 rounded-full border text-xs font-extrabold flex items-center justify-center shrink-0 transition-colors ${badgeClasses}`}
                  >
                    {letter}
                  </span>
                  <span
                    className={`text-sm sm:text-[15px] leading-[1.6] ${
                      isOptionE
                        ? "italic font-medium text-slate-600 dark:text-slate-300"
                        : "font-semibold text-slate-900 dark:text-slate-100"
                    }`}
                  >
                    {label}
                  </span>
                </div>

                {isSolutionRevealed && isCorrect && (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                )}
                {isSolutionRevealed && isSelected && !isCorrect && (
                  <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
                )}
              </button>
            );
          })}
        </section>

        {/* 4. BOOK-STYLE EXPLANATION CARD */}
        {isSolutionRevealed && (
          <section
            data-testid="book-explanation-card"
            className="rounded-2xl bg-amber-50/75 dark:bg-[#1B1530] border border-amber-300/80 dark:border-amber-500/35 p-4 sm:p-5 shadow-xs space-y-3"
          >
            <div className="flex items-center justify-between gap-2 border-b border-amber-200/80 dark:border-amber-500/20 pb-2.5">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center">
                  <BookOpen className="w-4 h-4" />
                </div>
                <span className="text-xs font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                  {language === "hi" ? "किताब जैसी व्याख्या" : "Book-Style Explanation"}
                </span>
              </div>
            </div>

            <h2 className="text-sm sm:text-base font-extrabold text-emerald-700 dark:text-emerald-400">
              {language === "hi"
                ? currentQuestion.explanation.headingHi
                : currentQuestion.explanation.headingEn}
            </h2>

            <ul className="space-y-2 text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-[1.7]">
              {(language === "hi"
                ? currentQuestion.explanation.bulletsHi
                : currentQuestion.explanation.bulletsEn
              ).map((pt, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="mt-2 w-1.5 h-1.5 rounded-full bg-amber-600 dark:bg-amber-400 shrink-0" />
                  <span>
                    <strong className="text-slate-950 dark:text-white">{pt.label}:</strong>{" "}
                    {pt.value}
                  </span>
                </li>
              ))}
            </ul>

            {currentQuestion.explanation.bookReference && (
              <p className="pt-2 border-t border-amber-200/70 dark:border-amber-500/20 text-[11px] font-semibold text-amber-900/80 dark:text-amber-200/80">
                📚 {currentQuestion.explanation.bookReference}
              </p>
            )}
          </section>
        )}
      </main>

      {/* 5. BOTTOM ACTION BAR */}
      <footer className="fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#130E26]/95 backdrop-blur-md border-t border-slate-200/80 dark:border-[#31275E] px-3.5 sm:px-5 py-3">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
          {/* Left: Previous & Bookmark */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrevious}
              disabled={currentIndex === 0}
              className="min-h-[44px] px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#1F183D] dark:hover:bg-[#2B2252] text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-bold flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>{language === "hi" ? "पिछला" : "Prev"}</span>
            </button>

            <button
              type="button"
              onClick={handleToggleBookmark}
              aria-label="Toggle bookmark"
              className={`min-h-[44px] w-11 rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                isBookmarked
                  ? "bg-amber-100 dark:bg-amber-500/20 border-amber-300 dark:border-amber-500/40 text-amber-600 dark:text-amber-400"
                  : "bg-slate-50 dark:bg-[#1B1536] border-slate-200 dark:border-[#31275E] text-slate-600 dark:text-slate-300"
              }`}
            >
              <Bookmark className={`w-4 h-4 ${isBookmarked ? "fill-current" : ""}`} />
            </button>
          </div>

          {/* Right: Primary Adaptive CTA */}
          <button
            type="button"
            data-testid="pyq-primary-cta"
            onClick={handlePrimaryAction}
            className="min-h-[46px] px-5 sm:px-6 rounded-xl bg-gradient-to-r from-[#7045D8] to-[#5B32BF] hover:brightness-110 active:scale-[0.98] text-white text-xs sm:text-sm font-extrabold shadow-md shadow-[#7045D8]/25 flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <span>{primaryButtonLabel}</span>
            {isSolutionRevealed && <ChevronRight className="w-4 h-4" />}
          </button>
        </div>
      </footer>

      {/* QUESTION PALETTE MODAL */}
      {isPaletteOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setIsPaletteOpen(false)}
        >
          <div
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#171130] border border-slate-200 dark:border-[#31275E] p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                {language === "hi" ? "प्रश्न पैलेट (Question Palette)" : "Question Palette"}
              </h3>
              <button
                type="button"
                onClick={() => setIsPaletteOpen(false)}
                aria-label="Close palette"
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-[#241C47] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-5 gap-2">
              {questions.map((q, idx) => {
                const isCurr = idx === currentIndex;
                const isAns = selectedAnswers[q.id] !== undefined;
                const isBm = Boolean(bookmarkedIds[q.id]);
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => {
                      setCurrentIndex(idx);
                      setIsPaletteOpen(false);
                    }}
                    className={`h-11 rounded-xl font-extrabold text-xs border relative transition-all cursor-pointer ${
                      isCurr
                        ? "bg-[#7045D8] text-white border-[#7045D8]"
                        : isAns
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40"
                          : "bg-slate-100 dark:bg-[#241C47] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-[#362B66]"
                    }`}
                  >
                    {idx + 1}
                    {isBm && (
                      <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-amber-500" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PyqPracticeScreen;
