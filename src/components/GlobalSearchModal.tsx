import React, { useState, useEffect, useRef, useCallback } from "react";
import { AppIcon } from "./ui/AppIcon";
import {
  Search,
  X,
  FileText,
  BookOpen,
  HelpCircle,
  Zap,
  ArrowRight,
  Clock,
} from "lucide-react";
import { fastSearchEngine, SearchResultItem } from "../utils/ultraFastSearchEngine";
import { Question, Topic, PYQPaper } from "../types";
import { useBackHandler } from "../hooks/useBackHandler";

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectQuestion?: (q: Question) => void;
  onSelectTopic?: (t: Topic) => void;
  onSelectPaper?: (p: PYQPaper) => void;
  initialQuery?: string;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  isOpen,
  onClose,
  onSelectQuestion,
  onSelectTopic,
  onSelectPaper,
  initialQuery = "",
}) => {
  const [query, setQuery] = useState(initialQuery);
  const deferredQuery = React.useDeferredValue(query);
  const [activeFilter, setActiveFilter] = useState<"all" | "question" | "topic" | "paper">("all");
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [latency, setLatency] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // Initialize or re-index when modal opens
  useEffect(() => {
    if (isOpen) {
      if (initialQuery) {
        setQuery(initialQuery);
      }
      if (!fastSearchEngine.isReady()) {
        fastSearchEngine.buildIndex();
      }
      setTimeout(() => {
        inputRef.current?.focus();
      }, 100);
    } else {
      setQuery("");
      setResults([]);
    }
  }, [isOpen, initialQuery]);

  // Execute fast search on deferred query or filter change so typing stays <16ms INP
  useEffect(() => {
    if (!deferredQuery.trim()) {
      setResults([]);
      setLatency(0);
      return;
    }

    const { results: res, latencyMs } = fastSearchEngine.search(
      deferredQuery,
      activeFilter === "all" ? undefined : activeFilter,
      30
    );
    setResults(res);
    setLatency(latencyMs);
    setSelectedIndex(0);
  }, [deferredQuery, activeFilter]);

  useBackHandler(isOpen, onClose);

  const handleSelect = useCallback(
    (item: SearchResultItem) => {
      onClose();
      if (item.type === "question" && onSelectQuestion) {
        onSelectQuestion(item.rawItem);
      } else if (item.type === "topic" && onSelectTopic) {
        onSelectTopic(item.rawItem);
      } else if (item.type === "paper" && onSelectPaper) {
        onSelectPaper(item.rawItem);
      }
    },
    [onClose, onSelectQuestion, onSelectTopic, onSelectPaper]
  );

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((prev) => (results.length > 0 ? (prev + 1) % results.length : 0));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((prev) =>
          results.length > 0 ? (prev - 1 + results.length) % results.length : 0
        );
      } else if (e.key === "Enter" && results[selectedIndex]) {
        e.preventDefault();
        handleSelect(results[selectedIndex]);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, results, selectedIndex, handleSelect, onClose]);

  if (!isOpen) return null;

  const getItemIcon = (type: string) => {
    switch (type) {
      case "question":
        return <HelpCircle className="w-4 h-4 text-amber-600 dark:text-amber-400" />;
      case "topic":
        return <BookOpen className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />;
      case "paper":
        return <FileText className="w-4 h-4 text-disha-purple dark:text-disha-purple-light" />;
      default:
        return <HelpCircle className="w-4 h-4 text-slate-500" />;
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-white dark:bg-ink-800 flex flex-col w-full h-full pt-[env(safe-area-inset-top,0px)] animate-in fade-in duration-150">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Global Question & Topic Search"
        className="bg-white dark:bg-ink-800 w-full h-full flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input Bar */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200 dark:border-ink-600 bg-disha-bg-light dark:bg-ink-700">
          <Search className="w-5 h-5 text-disha-purple dark:text-disha-purple-light shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search: Questions, Topics, History, Geography, PYQs..."
            aria-label="Search questions, topics, exams, and PYQs"
            className="flex-1 bg-transparent border-none outline-none focus-visible:ring-2 focus-visible:ring-disha-purple rounded-lg px-1.5 py-1 text-sm sm:text-base font-semibold text-slate-900 dark:text-white placeholder-slate-400"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search query"
              className="w-10 h-10 rounded-lg text-[var(--disha-text-muted)] hover:text-slate-600 dark:hover:text-white flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search modal"
            className="min-h-[40px] px-3 py-1 text-xs font-bold rounded-lg bg-slate-200/80 dark:bg-ink-600 text-slate-900 dark:text-slate-50 hover:opacity-80 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple cursor-pointer"
          >
            Esc
          </button>
        </div>

        {/* Filter Pills & Metric Info */}
        <div className="flex items-center justify-between px-4 py-2 border-b border-[var(--disha-border-subtle)] dark:border-ink-600/70 bg-white/50 dark:bg-ink-800/50 text-xs">
          <div className="flex items-center gap-1.5 overflow-x-auto py-0.5">
            {[
              { id: "all", label: "All" },
              { id: "question", label: "Questions (MCQs)" },
              { id: "topic", label: "Topics" },
              { id: "paper", label: "Papers (PYQs)" },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setActiveFilter(f.id as any)}
                className={`min-h-[36px] px-3 py-1 rounded-full text-xs font-bold transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
                  activeFilter === f.id
                    ? "bg-disha-purple text-white shadow-sm"
                    : "bg-slate-100 dark:bg-ink-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-ink-600"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {query.trim() && (
            <div className="flex items-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400 shrink-0 pl-2">
              <Zap className="w-3.5 h-3.5 fill-current" />
              <span>
                {latency}ms • {results.length} Results
              </span>
            </div>
          )}
        </div>

        {/* Search Results List */}
        <div className="flex-1 overflow-y-auto p-2 sm:p-3 space-y-1.5 divide-y divide-slate-100 dark:divide-slate-800">
          {query.trim() && results.length === 0 ? (
            <div className="text-center py-12 px-4 text-[var(--disha-text-muted)] dark:text-slate-500">
              <Search className="w-8 h-8 mx-auto mb-2 opacity-40" />
              <p className="text-sm font-semibold">No Results Found</p>
              <p className="text-xs mt-1">Try searching with other keywords or check spelling</p>
            </div>
          ) : !query.trim() ? (
            <div className="py-8 px-4 text-center">
              <AppIcon name="search" size={32} className="mx-auto mb-2 opacity-70" />
              <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Ultra-Fast Search Engine (10,000+ MCQs & Topics)
              </p>
              <p className="text-xs text-[var(--disha-text-muted)] mt-1 max-w-sm mx-auto">
                Instantly search questions, topics, exams, syllabus chapters, and previous year papers.
              </p>
            </div>
          ) : (
            results.map((item, idx) => (
              <div
                key={item.id}
                onClick={() => handleSelect(item)}
                onMouseEnter={() => setSelectedIndex(idx)}
                className={`p-3 rounded-[14px] cursor-pointer transition-[background-color,box-shadow] flex items-start gap-3 select-none ${
                  selectedIndex === idx
                    ? "bg-disha-bg-light dark:bg-ink-700 border border-disha-purple/30 dark:border-disha-purple-light/30"
                    : "hover:bg-slate-50 dark:hover:bg-ink-700/60"
                }`}
              >
                <div className="p-2 rounded-xl bg-white dark:bg-ink-900 shadow-sm border border-[var(--disha-border-subtle)] dark:border-ink-600 shrink-0 mt-0.5">
                  {getItemIcon(item.type)}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-xs font-semibold uppercase px-1.5 py-0.5 rounded bg-slate-100 dark:bg-ink-800 text-slate-600 dark:text-slate-300">
                      {item.type}
                    </span>
                    {item.subtitle && (
                      <span className="text-xs text-[var(--disha-text-muted)] dark:text-slate-500 truncate">
                        {item.subtitle}
                      </span>
                    )}
                  </div>

                  <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white line-clamp-2">
                    {item.title}
                  </h4>

                  {item.snippet && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-1 font-normal">
                      {item.snippet}
                    </p>
                  )}
                </div>

                <ArrowRight className="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0 self-center" />
              </div>
            ))
          )}
        </div>

        {/* Footer shortcuts hint */}
        <div className="px-4 py-2 border-t border-[var(--disha-border-subtle)] dark:border-ink-600 bg-disha-bg-light dark:bg-ink-700 text-xs text-[var(--disha-text-muted)] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span>↑↓ Navigate</span>
            <span>↵ Select</span>
            <span>Esc Close</span>
          </div>
          <span className="font-semibold text-disha-purple dark:text-disha-purple-light">Disha PYQ FastSearch</span>
        </div>
      </div>
    </div>
  );
};
