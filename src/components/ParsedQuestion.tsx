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
} from "lucide-react";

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
import { isTableSameAsMatchTable, resolveMatchTable } from "../utils/tableUtils";

export const ParsedQuestion: React.FC<ParsedQuestionProps> = React.memo(({ 
  text, 
  fontSizeClass = "text-lg",
  question 
}) => {
  const [isExpandedExams, setIsExpandedExams] = useState(false);
  const rawText = (question?.text || question?.question || text || "").trim();

  // Dynamically extract all verified exam history or legacy exam/year from question metadata or text
  const detection = React.useMemo(
    () => detectQuestionExams(question ? { ...question, text: rawText } : { text: rawText }),
    [question, rawText]
  );
  const historyList = detection.examHistory || [];
  const verifiedHistory = historyList.filter((entry: any) => entry.verified !== false);
  const isPYQ = Boolean(
    verifiedHistory.length > 0 ||
    question?.isPYQ ||
    question?.questionClassification === "pyq" ||
    question?.questionClassification === "pyq_practice"
  );
  const fullText = detection.cleanText || rawText;

  const tableData = question?.table || question?.tableData;
  const resolvedMatchTable = React.useMemo(
    () => (question ? resolveMatchTable({ ...question, text: fullText }) : null),
    [question, fullText]
  );
  const structuredParts = React.useMemo(() => {
    try {
      return formatStructuredQuestion(fullText);
    } catch {
      return null;
    }
  }, [fullText]);
  const showGenericTable = Boolean(tableData && !isTableSameAsMatchTable(tableData, resolvedMatchTable));
  const rawSvg = question?.image?.svg || question?.image?.content || question?.svgContent;
  const altText = question?.image?.alt || question?.image?.description || "Diagram";

  const visibleExams = isExpandedExams ? verifiedHistory : verifiedHistory.slice(0, 3);
  const hiddenCount = verifiedHistory.length - 3;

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
          {(() => {
            if (!structuredParts) {
              return (
                <div className={`font-hindi text-slate-900 dark:text-slate-100 font-semibold select-none leading-relaxed whitespace-pre-wrap ${fontSizeClass}`}>
                  {fullText}
                </div>
              );
            }
            if (!structuredParts.isStructured) {
              return (
                <RichText
                  text={fullText}
                  enablePronunciation={true}
                  className={`font-hindi text-slate-900 dark:text-slate-100 font-semibold select-none leading-relaxed ${fontSizeClass}`}
                />
              );
            }
            if (structuredParts.matchTable && structuredParts.matchTable.rows.length > 0) {
              return (
                <div className="space-y-2.5 text-left font-hindi">
                  {structuredParts.intro && (
                    <RichText
                      text={structuredParts.intro}
                      enablePronunciation={true}
                      className={`font-hindi text-slate-900 dark:text-slate-100 font-semibold select-none leading-relaxed ${fontSizeClass}`}
                    />
                  )}
                  {!resolvedMatchTable && (
                    <MatchFollowingBlock
                      leftTitle={structuredParts.matchTable.leftTitle}
                      rightTitle={structuredParts.matchTable.rightTitle}
                      rows={structuredParts.matchTable.rows}
                    />
                  )}
                  {structuredParts.outro && (
                    <RichText
                      text={structuredParts.outro}
                      enablePronunciation={true}
                      className="text-base sm:text-lg font-semibold text-disha-purple dark:text-disha-purple-light pt-0.5 select-none"
                    />
                  )}
                </div>
              );
            }
            return (
              <div className="space-y-2.5 text-left font-hindi">
                {structuredParts.intro && (
                  <RichText
                    text={structuredParts.intro}
                    enablePronunciation={true}
                    className={`font-hindi text-slate-900 dark:text-slate-100 font-semibold select-none leading-relaxed ${fontSizeClass}`}
                  />
                )}
                <div className="space-y-1.5">
                  {structuredParts.items.map((item, sIdx) => (
                    <div
                      key={sIdx}
                      className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-ink-700/70 border border-slate-200/80 dark:border-ink-600"
                    >
                      <span className="text-xs font-semibold text-disha-purple dark:text-disha-purple-light bg-disha-purple/10 dark:bg-disha-purple/25 px-2 py-0.5 rounded-md shrink-0 mt-0.5">
                        {item.label}
                      </span>
                      <RichText
                        text={item.text}
                        enablePronunciation={true}
                        className="text-base sm:text-lg font-medium text-slate-800 dark:text-slate-100 leading-relaxed select-none"
                      />
                    </div>
                  ))}
                </div>
                {structuredParts.outro && (
                  <RichText
                    text={structuredParts.outro}
                    enablePronunciation={true}
                    className="text-base sm:text-lg font-semibold text-disha-purple dark:text-disha-purple-light pt-0.5 select-none"
                  />
                )}
              </div>
            );
          })()}

          {/* Highlighted Disha-Themed PYQ Exam & Year Provenance */}
          {verifiedHistory.length > 0 ? (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              {visibleExams.map((entry: any, idx: number) => (
                <span
                  key={`${entry.examName}-${entry.year ?? ""}-${entry.shift ?? ""}-${idx}`}
                  data-testid="exam-provenance-chip"
                  className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-1 max-w-full px-2.5 py-1 rounded-xl bg-gradient-to-r from-disha-purple/12 via-disha-purple-light/15 to-disha-purple/10 dark:from-ink-700 dark:via-[#2D235C] dark:to-ink-700 border border-disha-purple/30 dark:border-disha-purple-light/35 text-xs sm:text-[13px] font-semibold text-[#4C28A8] dark:text-[#E9D5FF] leading-relaxed shadow-2xs"
                >
                  <span className="min-w-0 break-words">{entry.examName}</span>
                  {entry.year && (
                    <span className="inline-flex items-center shrink-0 px-1.5 py-0.5 rounded-md bg-disha-purple dark:bg-[#E5B869] text-white dark:text-[#1A1417] text-[12px] font-semibold leading-none tracking-tight tabular-nums shadow-2xs">
                      {entry.year}
                    </span>
                  )}
                  {entry.shift && (
                    <span className="shrink-0 text-[12px] font-semibold text-disha-purple dark:text-[#C4B5FD]">
                      ({entry.shift})
                    </span>
                  )}
                </span>
              ))}
              {verifiedHistory.length > 3 && (
                <button
                  type="button"
                  onClick={() => setIsExpandedExams(!isExpandedExams)}
                  className="px-2.5 py-1 rounded-full bg-disha-purple/15 hover:bg-disha-purple/25 dark:bg-[#E5B869]/15 dark:hover:bg-[#E5B869]/25 text-[12px] font-semibold text-disha-purple dark:text-[#E5B869] cursor-pointer transition-colors"
                >
                  {isExpandedExams ? "कम देखें" : `+${hiddenCount} more`}
                </button>
              )}
            </div>
          ) : isPYQ ? (
            <div className="mt-2.5">
              <span
                data-testid="exam-provenance-fallback"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-gradient-to-r from-disha-purple/12 to-disha-purple-light/15 dark:from-ink-700 dark:to-[#2D235C] border border-disha-purple/30 dark:border-disha-purple-light/35 text-xs sm:text-[13px] font-semibold text-[#4C28A8] dark:text-[#E5B869] leading-relaxed"
              >
                Official PYQ
              </span>
            </div>
          ) : null}
        </div>
      </div>
      {resolvedMatchTable && resolvedMatchTable.rows.length > 0 && (
        <MatchFollowingBlock
          leftTitle={resolvedMatchTable.leftTitle}
          rightTitle={resolvedMatchTable.rightTitle}
          rows={resolvedMatchTable.rows}
        />
      )}
      {showGenericTable && <QuestionTable table={tableData} />}
    </div>
  );
});

export default ParsedQuestion;
