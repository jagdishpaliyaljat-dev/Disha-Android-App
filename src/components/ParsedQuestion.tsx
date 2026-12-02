import React, { useState } from "react";
import { Question } from "../types";
import { RichText } from "./RichText";
import { ImageBlock, MatchFollowingBlock } from "./MCQQuestionBlocks";
import { QuestionTable } from "./QuestionTable";
import { 
  Sparkles, 
  ChevronDown, 
  ChevronUp, 
  BookOpen,
  BadgeCheck,
  Landmark,
  Calendar,
  Flame,
  Award,
  Volume2,
  VolumeX,
} from "lucide-react";
import { 
  speakEnglishText, 
  stopPronunciation, 
  subscribePronunciation 
} from "../services/britishPronunciationService";

export interface ParsedQuestionData {
  type: string;
  intro: string;
  statements: any[];
  matchPairs: any[];
  conclusions: any[];
  assertion?: any;
  reason?: any;
  instruction?: string;
  sequenceItems?: any[];
  tableData?: any;
}

/**
 * Backwards compatibility helper for pdfGenerator or legacy references.
 */
export function parseQuestionContent(rawText: string): ParsedQuestionData {
  return {
    type: "direct",
    intro: rawText || "",
    statements: [],
    matchPairs: [],
    conclusions: [],
  };
}

interface ParsedQuestionProps {
  text: string;
  fontSizeClass?: string;
  question?: Question | any;
}

/**
 * ParsedQuestion component renders full question text exactly as stored,
 * keeping all lines in order with whitespace-pre-wrap, using RichText,
 * and renders any optional table or matchTable after the question text.
 */
import { detectQuestionExams } from "../lib/mcqImport/examDetector";
import { formatStructuredQuestion } from "../utils/questionFormatter";

export const ParsedQuestion: React.FC<ParsedQuestionProps> = ({ 
  text, 
  fontSizeClass = "text-lg",
  question 
}) => {
  const [isExpandedExams, setIsExpandedExams] = useState(false);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const rawText = (question?.text || question?.question || text || "").trim();

  // Dynamically extract all verified exam history or legacy exam/year from question metadata or text
  const detection = detectQuestionExams(question ? { ...question, text: rawText } : { text: rawText });
  const historyList = detection.examHistory || [];
  const verifiedHistory = historyList.filter((entry: any) => entry.verified !== false);
  const isPYQ = Boolean(
    verifiedHistory.length > 0 ||
    question?.isPYQ ||
    question?.questionClassification === "pyq" ||
    question?.questionClassification === "pyq_practice"
  );
  const fullText = detection.cleanText || rawText;
  const hasEnglishWords = /[a-zA-Z]{2,}/.test(fullText);

  React.useEffect(() => {
    return subscribePronunciation((current) => {
      setIsPlayingAudio(current === '__full_question_speech__');
    });
  }, []);

  const tableData = question?.table || question?.tableData;
  const matchTable = question?.matchTable || question?.matchData;
  const rawSvg = question?.image?.svg || question?.image?.content || question?.svgContent;
  const altText = question?.image?.alt || question?.image?.description || "Diagram";

  const visibleExams = isExpandedExams ? verifiedHistory : verifiedHistory.slice(0, 3);
  const hiddenCount = verifiedHistory.length - 3;

  const formatExamEntry = (entry: any) => {
    const parts = [entry.examName];
    if (entry.year) parts.push(String(entry.year));
    if (entry.shift) parts.push(`(${entry.shift})`);
    return parts.filter(Boolean).join(" ");
  };

  return (
    <div className="space-y-3 sm:space-y-4 font-hindi w-full select-none break-words [overflow-wrap:anywhere] text-left">

      <div className="flex flex-col sm:flex-row gap-4 sm:gap-6 items-start">
        {(question?.imageUrl || rawSvg) && (
          <div className="w-full sm:w-1/2 lg:w-2/5 shrink-0">
            <ImageBlock 
              url={question?.imageUrl} 
              svgContent={rawSvg}
              caption={altText}
            />
          </div>
        )}
        <div className="flex-1 min-w-0">
          {hasEnglishWords && (
            <div className="flex justify-end mb-1.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (isPlayingAudio) {
                    stopPronunciation();
                  } else {
                    speakEnglishText(fullText);
                  }
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold transition-all shadow-2xs ${
                  isPlayingAudio
                    ? "bg-[#7045D8] text-white shadow-md animate-pulse"
                    : "bg-[#7045D8]/10 hover:bg-[#7045D8]/20 dark:bg-[#7045D8]/20 dark:hover:bg-[#7045D8]/30 text-[#7045D8] dark:text-[#A78BFA] border border-[#7045D8]/20 dark:border-[#A78BFA]/30"
                }`}
                title={isPlayingAudio ? "Stop pronunciation" : "Listen question in English"}
              >
                {isPlayingAudio ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                <span>{isPlayingAudio ? "Stop Audio" : "Listen (English)"}</span>
              </button>
            </div>
          )}
          {(() => {
            try {
              const structured = formatStructuredQuestion(fullText);
              if (!structured.isStructured) {
                return (
                  <RichText
                    text={fullText}
                    enablePronunciation={true}
                    className={`font-hindi text-slate-900 dark:text-slate-100 font-bold select-none leading-relaxed ${fontSizeClass}`}
                  />
                );
              }
              return (
                <div className="space-y-2.5 text-left font-hindi">
                  {structured.intro && (
                    <RichText
                      text={structured.intro}
                      enablePronunciation={true}
                      className={`font-hindi text-slate-900 dark:text-slate-100 font-bold select-none leading-relaxed ${fontSizeClass}`}
                    />
                  )}
                  <div className="space-y-1.5">
                    {structured.items.map((item, sIdx) => (
                      <div
                        key={sIdx}
                        className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-[#241D48]/70 border border-slate-200/80 dark:border-[#31275E]"
                      >
                        <span className="text-xs font-black text-[#7045D8] dark:text-[#A78BFA] bg-[#7045D8]/10 dark:bg-[#7045D8]/25 px-2 py-0.5 rounded-md shrink-0 mt-0.5">
                          {item.label}
                        </span>
                        <RichText
                          text={item.text}
                          enablePronunciation={true}
                          className="text-sm sm:text-base font-semibold text-slate-800 dark:text-slate-100 leading-relaxed select-none"
                        />
                      </div>
                    ))}
                  </div>
                  {structured.outro && (
                    <RichText
                      text={structured.outro}
                      enablePronunciation={true}
                      className="text-sm sm:text-base font-extrabold text-[#7045D8] dark:text-[#A78BFA] pt-0.5 select-none"
                    />
                  )}
                </div>
              );
            } catch (err) {
              return (
                <div className={`font-hindi text-slate-900 dark:text-slate-100 font-bold select-none leading-relaxed whitespace-pre-wrap ${fontSizeClass}`}>
                  {fullText}
                </div>
              );
            }
          })()}

          {/* Highlighted Disha-Themed PYQ Exam & Year Provenance */}
          {verifiedHistory.length > 0 ? (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <div className="inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-[#7045D8]/12 via-[#A78BFA]/15 to-[#7045D8]/10 dark:from-[#241D48] dark:via-[#2D235C] dark:to-[#241D48] border border-[#7045D8]/30 dark:border-[#A78BFA]/35 shadow-2xs">
                <Award className="w-3.5 h-3.5 text-[#7045D8] dark:text-[#E5B869] shrink-0" />
                <span className="text-xs sm:text-[13px] font-bold text-[#4C28A8] dark:text-[#E9D5FF] leading-snug flex flex-wrap items-center gap-x-1.5 gap-y-1">
                  <span>(</span>
                  {visibleExams.map((entry: any, idx: number) => (
                    <span key={`${entry.examName}-${entry.year || idx}`} className="inline-flex items-center gap-1">
                      <span>{entry.examName}</span>
                      {entry.year && (
                        <span className="inline-flex items-center px-1.5 py-0.2 rounded-md bg-[#7045D8] dark:bg-[#E5B869] text-white dark:text-[#1A1417] text-[11px] font-black tracking-tight shadow-2xs">
                          {entry.year}
                        </span>
                      )}
                      {entry.shift && (
                        <span className="text-[11px] font-semibold text-[#7045D8] dark:text-[#C4B5FD]">
                          ({entry.shift})
                        </span>
                      )}
                      {(idx < visibleExams.length - 1 || (verifiedHistory.length > 3 && !isExpandedExams)) && (
                        <span>,</span>
                      )}
                    </span>
                  ))}
                  {verifiedHistory.length > 3 && !isExpandedExams && <span>...</span>}
                  <span>)</span>
                </span>
                {verifiedHistory.length > 3 && (
                  <button
                    type="button"
                    onClick={() => setIsExpandedExams(!isExpandedExams)}
                    className="ml-0.5 px-2 py-0.5 rounded-full bg-[#7045D8]/15 hover:bg-[#7045D8]/25 dark:bg-[#E5B869]/15 dark:hover:bg-[#E5B869]/25 text-[11px] font-black text-[#7045D8] dark:text-[#E5B869] cursor-pointer transition-colors"
                  >
                    {isExpandedExams ? "कम देखें" : `+${hiddenCount} more`}
                  </button>
                )}
              </div>
            </div>
          ) : isPYQ ? (
            <div className="mt-2.5">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-gradient-to-r from-[#7045D8]/12 to-[#A78BFA]/15 dark:from-[#241D48] dark:to-[#2D235C] border border-[#7045D8]/30 dark:border-[#A78BFA]/35 text-xs sm:text-[13px] font-bold text-[#4C28A8] dark:text-[#E5B869]">
                <Award className="w-3.5 h-3.5 text-[#7045D8] dark:text-[#E5B869] shrink-0" />
                <span>(Official PYQ)</span>
              </span>
            </div>
          ) : null}
        </div>
      </div>
      {matchTable && Array.isArray(matchTable.rows) && matchTable.rows.length > 0 && (
        <MatchFollowingBlock
          leftTitle={matchTable.leftTitle}
          rightTitle={matchTable.rightTitle}
          rows={matchTable.rows}
        />
      )}
      {tableData && <QuestionTable table={tableData} />}
    </div>
  );
};

export default ParsedQuestion;
