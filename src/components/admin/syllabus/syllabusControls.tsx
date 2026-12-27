import * as React from "react";

export type SyllabusLevel = "subjects" | "chapters" | "topics" | "subtopics";
export type SyllabusCatalogTab = "tree" | "subjects" | "chapters" | "topics" | "subtopics";
export type CatalogView = "overview" | "manage" | "all";
export type ItemType = "subject" | "chapter" | "topic" | "subtopic";

export const LEVEL_LABEL: Record<SyllabusLevel, string> = {
  subjects: "Subjects",
  chapters: "Chapters",
  topics: "Topics",
  subtopics: "Sub-Topics",
};

export const LEVEL_SINGULAR: Record<SyllabusLevel, string> = {
  subjects: "Subject",
  chapters: "Chapter",
  topics: "Topic",
  subtopics: "Sub-Topic",
};

export const LEVEL_ORDER: SyllabusLevel[] = ["subjects", "chapters", "topics", "subtopics"];

export const ITEM_TYPE_FOR_LEVEL: Record<SyllabusLevel, ItemType> = {
  subjects: "subject",
  chapters: "chapter",
  topics: "topic",
  subtopics: "subtopic",
};

export const TAB_FOR_LEVEL: Record<SyllabusLevel, SyllabusCatalogTab> = {
  subjects: "subjects",
  chapters: "chapters",
  topics: "topics",
  subtopics: "subtopics",
};

export type SerialEditState = {
  key: string;
  type: ItemType;
  id: string;
  max: number;
  subjectId?: string;
  chapterId?: string;
  topicId?: string;
};

export const SerialChip: React.FC<{
  value: number;
  max: number;
  label: string;
  editing: boolean;
  onBegin: () => void;
  onCommit: (nextValue: number) => void;
  onCancel: () => void;
}> = ({ value, max, label, editing, onBegin, onCommit, onCancel }) => {
  const cancelRef = React.useRef(false);

  if (!editing) {
    return (
      <button
        type="button"
        title={`Change ${label} serial number`}
        onClick={(e) => {
          e.stopPropagation();
          onBegin();
        }}
        className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#111110] text-white text-xs font-semibold font-mono tabular-nums flex items-center justify-center shrink-0 shadow-2xs transition-transform cursor-pointer active:scale-95 hover:bg-[#111110]"
      >
        {String(value).padStart(2, "0")}
      </button>
    );
  }

  return (
    <input
      autoFocus
      type="number"
      inputMode="numeric"
      min={1}
      max={max}
      defaultValue={value}
      aria-label={`${label} serial number`}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.blur();
        } else if (e.key === "Escape") {
          e.preventDefault();
          cancelRef.current = true;
          e.currentTarget.blur();
        }
      }}
      onBlur={(e) => {
        if (cancelRef.current) {
          cancelRef.current = false;
          onCancel();
          return;
        }
        const parsed = Number.parseInt(e.target.value, 10);
        onCommit(Number.isFinite(parsed) ? parsed : value);
      }}
      className="w-14 h-9 sm:h-10 rounded-xl border-2 border-[#0E5A46] bg-white text-[#111110] text-xs font-semibold font-mono text-center shrink-0 focus:outline-none focus:ring-2 focus:ring-[#0E5A46]/30"
    />
  );
};

export const MenuButton: React.FC<{
  title: string;
  onClick: () => void;
  tone?: "default" | "danger";
  children: React.ReactNode;
}> = ({ title, onClick, tone = "default", children }) => (
  <button
    type="button"
    title={title}
    onClick={onClick}
    className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-[11px] font-medium transition-colors cursor-pointer ${
      tone === "danger"
        ? "text-[#B8422B] hover:bg-[#FCEEEB]"
        : "text-[#4A4A46] hover:bg-[#F1EFEA]"
    }`}
  >
    {children}
  </button>
);
