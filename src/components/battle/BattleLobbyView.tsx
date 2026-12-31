import React, { useState, useMemo, useEffect } from "react";
import {
  Users,
  Copy,
  Check,
  Crown,
  Play,
  ArrowLeft,
  Clock,
  Search,
} from "lucide-react";
import { AppIcon } from "../ui/AppIcon";
import { motion } from "motion/react";
import { fadeUp, pressSpring } from "../../utils/motionPresets";
import type {
  BattlePlayer,
  BattleRoomConfig,
  QuestionSourceType,
} from "./types";
import {
  getBattleShareInfo,
  getUserCustomQuestionsList,
} from "../../utils/realtimeBattleService";
import {
  loadBattleCurriculumCatalog,
  type BattleCurriculumCatalog,
} from "../../utils/battleQuestionLoader";
import { triggerHaptic, playClickSound } from "../../utils/audioFeedback";
import { showAppToast } from "../../utils/adminToast";
import { CustomQuestionPickerModal } from "./CustomQuestionPickerModal";
import { BattleAvatar } from "./BattleAvatar";

interface BattleLobbyViewProps {
  roomConfig: BattleRoomConfig;
  players: BattlePlayer[];
  myPlayerId: string;
  isHost: boolean;
  onToggleReady: () => void;
  onStartGame: () => void;
  onAddBot: () => void;
  onUpdateConfig: (config: Partial<BattleRoomConfig>) => void;
  onSendEmoji: (emoji: string) => void;
  onLeaveRoom: () => void;
}

const QUICK_EMOJIS = ["🔥", "🎯", "⚡", "💡", "👏", "🏆"];

const SOURCE_OPTIONS: Array<{
  value: QuestionSourceType;
  label: string;
  hint: string;
}> = [
  { value: "curated", label: "Curated GK", hint: "High-Yield" },
  { value: "subject", label: "By Subject", hint: "Select Sub" },
  { value: "chapter", label: "By Chapter", hint: "Select Chap" },
  { value: "topic", label: "By Topic", hint: "Specific Topic" },
  { value: "manual_pick", label: "Hand-Pick", hint: "Select" },
  { value: "custom_bank", label: "Custom Bank", hint: "My Questions" },
];

const selectClass =
  "w-full min-h-12 text-sm font-medium bg-slate-50 dark:bg-ink-700 border border-[var(--disha-border-subtle)] dark:border-ink-600 rounded-2xl px-3.5 text-slate-800 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-disha-purple/60";

function SectionLabel({ children, trailing }: { children: React.ReactNode; trailing?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 mb-2">
      <span className="text-xs font-bold text-slate-500 dark:text-slate-400">{children}</span>
      {trailing}
    </div>
  );
}

export const BattleLobbyView: React.FC<BattleLobbyViewProps> = ({
  roomConfig,
  players,
  myPlayerId,
  isHost,
  onToggleReady,
  onStartGame,
  onAddBot,
  onUpdateConfig,
  onSendEmoji,
  onLeaveRoom,
}) => {
  const [copied, setCopied] = useState(false);
  const [playerSearch, setPlayerSearch] = useState("");
  const [isQuestionPickerOpen, setIsQuestionPickerOpen] = useState(false);

  // Custom question count state
  const isPresetCount = [30, 50, 60].includes(roomConfig.questionCount);
  const [isCustomCountMode, setIsCustomCountMode] = useState(!isPresetCount);
  const [customCountInput, setCustomCountInput] = useState(String(roomConfig.questionCount || 30));

  const myPlayer = players.find((p) => p.id === myPlayerId);
  const shareInfo = getBattleShareInfo(roomConfig.roomCode, roomConfig.timePerQuestionSec || 10);

  const [catalog, setCatalog] = useState<BattleCurriculumCatalog | null>(null);

  useEffect(() => {
    let active = true;
    loadBattleCurriculumCatalog({ preferDirectCloud: false })
      .then((data) => {
        if (active) setCatalog(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const customQuestions = useMemo(
    () => (roomConfig.questionSource === "custom_bank" ? getUserCustomQuestionsList() : []),
    [roomConfig.questionSource]
  );
  const availableSubjects = useMemo(
    () => (roomConfig.questionSource === "subject" ? catalog?.subjects || [] : []),
    [roomConfig.questionSource, catalog]
  );
  const availableChapters = useMemo(() => {
    if (roomConfig.questionSource !== "chapter" && roomConfig.questionSource !== "topic") return [];
    const list = catalog?.chapters || [];
    return roomConfig.selectedSubjectId
      ? list.filter((c) => !c.subjectId || c.subjectId === roomConfig.selectedSubjectId)
      : list;
  }, [roomConfig.questionSource, roomConfig.selectedSubjectId, catalog]);
  const availableTopics = useMemo(() => {
    if (roomConfig.questionSource !== "topic") return [];
    const list = catalog?.topics || [];
    return roomConfig.selectedChapterId
      ? list.filter((t) => t.chapterId === roomConfig.selectedChapterId)
      : list;
  }, [roomConfig.questionSource, roomConfig.selectedChapterId, catalog]);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(roomConfig.roomCode);
      setCopied(true);
      triggerHaptic("light");
      playClickSound();
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showAppToast("Could not copy room code automatically — please select and copy.", "info");
    }
  };

  const handleWhatsAppShare = () => {
    triggerHaptic("medium");
    playClickSound();
    window.open(shareInfo.whatsappUrl, "_blank", "noopener,noreferrer");
  };

  // Host can start whenever at least 2 players are present (or with bot)
  const canStart = isHost && players.length >= 2;

  // Filter players list if search is used
  const filteredPlayers = useMemo(() => {
    if (!playerSearch.trim()) return players;
    return players.filter((p) =>
      p.name.toLowerCase().includes(playerSearch.toLowerCase())
    );
  }, [players, playerSearch]);

  const readyCount = players.filter((p) => p.isHost || p.isReady || p.isBot).length;

  const sourceCurrentLabel =
    roomConfig.questionSource === "curated" && "Curated Pool" ||
    roomConfig.questionSource === "subject" && "Subject-Wise" ||
    roomConfig.questionSource === "chapter" && "Chapter-Wise" ||
    roomConfig.questionSource === "topic" && "Topic-Wise" ||
    roomConfig.questionSource === "manual_pick" && "Hand-Picked" ||
    roomConfig.questionSource === "custom_bank" && "Custom Bank";

  return (
    <div className="flex flex-col h-full bg-white dark:bg-ink-900 text-slate-900 dark:text-slate-50 select-none overflow-hidden">
      {/* Flat header */}
      <header className="shrink-0 flex items-center gap-1 px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 border-b border-[var(--disha-border-subtle)] dark:border-ink-600">
        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          transition={pressSpring}
          onClick={onLeaveRoom}
          className="flex items-center gap-1 min-h-11 -ml-1.5 px-2.5 rounded-full text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-ink-700 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple/50"
          aria-label="Leave battle lobby"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Leave</span>
        </motion.button>

        <h2 className="flex-1 text-center text-base font-bold tracking-tight">Battle Lobby</h2>

        <span className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-slate-100 dark:bg-ink-700 text-slate-600 dark:text-slate-300 text-xs font-semibold shrink-0">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
          {players.length} Live
        </span>
      </header>

      <div className="flex-1 overflow-y-auto">
        {/* Room code — one flat panel, code is the hero */}
        <motion.section
          variants={fadeUp}
          initial="hidden"
          animate="show"
          className="px-5 pt-6 pb-5 text-center border-b border-slate-100 dark:border-ink-600/60"
          aria-label="Room code and invite"
        >
          <p className="text-xs font-bold text-[var(--disha-text-muted)] dark:text-slate-500">
            Room Code
          </p>
          <div className="flex items-center justify-center gap-2 mt-1.5">
            <span className="text-4xl font-bold tracking-[0.18em]  tabular-nums">
              {roomConfig.roomCode}
            </span>
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              transition={pressSpring}
              onClick={handleCopyCode}
              title="Copy Code"
              aria-label={copied ? "Room code copied" : "Copy room code"}
              className="w-11 h-11 shrink-0 rounded-full bg-disha-purple/10 dark:bg-disha-purple/25 text-disha-purple dark:text-disha-purple-light flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple/50"
            >
              {copied ? <Check className="w-5 h-5" /> : <Copy className="w-5 h-5" />}
            </motion.button>
          </div>
          <p className="text-xs text-[var(--disha-text-muted)] dark:text-slate-500 mt-1.5" role="status">
            {copied ? "Room code copied to clipboard!" : "Share this code — anyone with the link can join directly."}
          </p>

          <motion.button
            type="button"
            whileTap={{ scale: 0.98 }}
            transition={pressSpring}
            onClick={handleWhatsAppShare}
            className="w-full min-h-[52px] mt-4 flex items-center justify-center gap-2 px-4 rounded-2xl bg-emerald-600 text-white font-bold text-sm hover:bg-emerald-700 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60"
          >
            <AppIcon name="whatsapp" size={20} />
            <span>Share Direct Join Link</span>
          </motion.button>
        </motion.section>

        {/* Settings — flat sections, no nested boxes */}
        <section className="px-5 py-5 border-b border-slate-100 dark:border-ink-600/60" aria-label="Battle settings">
          <SectionLabel
            trailing={
              !isHost ? (
                <span className="text-xs font-semibold text-[var(--disha-text-muted)] normal-case tracking-normal">Host configured</span>
              ) : undefined
            }
          >
            Battle Settings
          </SectionLabel>

          {/* Question source */}
          <div>
            <SectionLabel trailing={<span className="text-xs font-medium text-[var(--disha-text-muted)] normal-case tracking-normal">{sourceCurrentLabel}</span>}>
              Question Source
            </SectionLabel>
            {isHost ? (
              <div className="grid grid-cols-3 gap-2">
                {SOURCE_OPTIONS.map((opt) => {
                  const active = roomConfig.questionSource === opt.value;
                  const hint =
                    opt.value === "manual_pick"
                      ? roomConfig.selectedQuestionIds?.length
                        ? `${roomConfig.selectedQuestionIds.length} Picked`
                        : "Select"
                      : opt.value === "custom_bank"
                        ? `${customQuestions.length} Questions`
                        : opt.hint;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        const patch: Partial<BattleRoomConfig> = { questionSource: opt.value };
                        if (opt.value === "subject") {
                          patch.selectedChapterId = "";
                          patch.selectedChapterTitle = "";
                          patch.selectedTopicId = "";
                          patch.selectedTopicTitle = "";
                        } else if (opt.value === "chapter") {
                          patch.selectedSubjectId = "";
                          patch.selectedSubjectTitle = "";
                          patch.selectedTopicId = "";
                          patch.selectedTopicTitle = "";
                        } else if (opt.value === "topic") {
                          patch.selectedSubjectId = "";
                          patch.selectedSubjectTitle = "";
                        } else {
                          patch.selectedSubjectId = "";
                          patch.selectedSubjectTitle = "";
                          patch.selectedChapterId = "";
                          patch.selectedChapterTitle = "";
                          patch.selectedTopicId = "";
                          patch.selectedTopicTitle = "";
                        }
                        onUpdateConfig(patch);
                        if (opt.value === "manual_pick") setIsQuestionPickerOpen(true);
                      }}
                      className={`min-h-11 p-2.5 rounded-2xl text-left border transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple/50 ${
                        active
                          ? "border-disha-purple bg-disha-purple/5 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light font-bold"
                          : "border-[var(--disha-border-subtle)] dark:border-ink-600 text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-ink-600"
                      }`}
                    >
                      <span className="block text-xs font-bold">{opt.label}</span>
                      <span className="text-xs text-[var(--disha-text-muted)] block truncate">{hint}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                {roomConfig.questionSource === "subject" &&
                  `Subject: ${roomConfig.selectedSubjectTitle || "Selected Subject"}`}
                {roomConfig.questionSource === "chapter" &&
                  `Chapter: ${roomConfig.selectedChapterTitle || "Selected Chapter"}`}
                {roomConfig.questionSource === "topic" &&
                  `Topic: ${roomConfig.selectedTopicTitle || "Selected Topic"}`}
                {roomConfig.questionSource === "manual_pick" &&
                  `${roomConfig.selectedQuestionIds?.length || 0} Questions hand-picked by host`}
                {roomConfig.questionSource === "custom_bank" && "User Custom Questions Bank"}
                {roomConfig.questionSource === "curated" && "Curated Rajasthan GK Bank"}
              </p>
            )}
          </div>

          {/* Sub-selectors */}
          {isHost && roomConfig.questionSource === "subject" && (
            <div className="mt-4">
              <SectionLabel>Select Subject</SectionLabel>
              <select
                value={roomConfig.selectedSubjectId || ""}
                onChange={(e) => {
                  const s = availableSubjects.find((x) => x.id === e.target.value);
                  onUpdateConfig({
                    selectedSubjectId: e.target.value,
                    selectedSubjectTitle: s?.title || "",
                  });
                }}
                className={selectClass}
              >
                <option value="">-- Choose Subject --</option>
                {availableSubjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.title} ({sub.count} Questions)
                  </option>
                ))}
              </select>
            </div>
          )}

          {isHost && roomConfig.questionSource === "chapter" && (
            <div className="mt-4">
              <SectionLabel>Select Chapter</SectionLabel>
              <select
                value={roomConfig.selectedChapterId || ""}
                onChange={(e) => {
                  const ch = availableChapters.find((c) => c.id === e.target.value);
                  onUpdateConfig({
                    selectedChapterId: e.target.value,
                    selectedChapterTitle: ch?.title || "",
                  });
                }}
                className={selectClass}
              >
                <option value="">-- Choose Chapter --</option>
                {availableChapters.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.title} ({ch.count} Questions)
                  </option>
                ))}
              </select>
            </div>
          )}

          {isHost && roomConfig.questionSource === "topic" && (
            <div className="mt-4 space-y-3">
              <div>
                <SectionLabel>1. Filter by Chapter</SectionLabel>
                <select
                  value={roomConfig.selectedChapterId || ""}
                  onChange={(e) => {
                    const ch = availableChapters.find((c) => c.id === e.target.value);
                    onUpdateConfig({
                      selectedChapterId: e.target.value,
                      selectedChapterTitle: ch?.title || "",
                      selectedTopicId: "",
                      selectedTopicTitle: "",
                    });
                  }}
                  className={selectClass}
                >
                  <option value="">-- All Chapters --</option>
                  {availableChapters.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      {ch.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <SectionLabel>2. Select Topic</SectionLabel>
                <select
                  value={roomConfig.selectedTopicId || ""}
                  onChange={(e) => {
                    const top = availableTopics.find((t) => t.id === e.target.value);
                    onUpdateConfig({
                      selectedTopicId: e.target.value,
                      selectedTopicTitle: top?.title || "",
                    });
                  }}
                  className={selectClass}
                >
                  <option value="">-- Choose Topic --</option>
                  {availableTopics.map((top) => (
                    <option key={top.id} value={top.id}>
                      {top.title} ({top.count} Questions)
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {isHost && roomConfig.questionSource === "manual_pick" && (
            <div className="mt-4 flex items-center justify-between gap-3">
              <p className="text-sm">
                <span className="font-bold">{roomConfig.selectedQuestionIds?.length || 0} questions selected</span>
                <span className="block text-xs text-[var(--disha-text-muted)]">Hand-picked by host</span>
              </p>
              <button
                type="button"
                onClick={() => setIsQuestionPickerOpen(true)}
                className="min-h-11 px-4 rounded-full bg-disha-purple text-white text-xs font-bold active:scale-95 transition cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple/50"
              >
                Modify Questions
              </button>
            </div>
          )}

          {/* Time per question — segmented track */}
          <div className="mt-5">
            <SectionLabel
              trailing={
                <span className="flex items-center gap-1 text-xs font-medium text-[var(--disha-text-muted)] normal-case tracking-normal">
                  <Clock className="w-3.5 h-3.5" />
                  {roomConfig.timePerQuestionSec || 10} seconds
                </span>
              }
            >
              Time per Question
            </SectionLabel>
            {isHost ? (
              <div className="flex bg-slate-100 dark:bg-ink-700 p-1 rounded-full" role="group" aria-label="Time per question">
                {[5, 10, 15].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    aria-pressed={(roomConfig.timePerQuestionSec || 10) === sec}
                    onClick={() => onUpdateConfig({ timePerQuestionSec: sec })}
                    className={`flex-1 min-h-11 py-2 text-sm font-bold rounded-full transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple/50 ${
                      (roomConfig.timePerQuestionSec || 10) === sec
                        ? "bg-white dark:bg-ink-800 text-disha-purple dark:text-disha-purple-light shadow-xs"
                        : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100"
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                {roomConfig.timePerQuestionSec || 10} seconds per question
              </p>
            )}
          </div>

          {/* Total questions — segmented track */}
          <div className="mt-5">
            <SectionLabel
              trailing={<span className="text-xs font-medium text-[var(--disha-text-muted)] normal-case tracking-normal">{roomConfig.questionCount} Questions</span>}
            >
              Total Questions
            </SectionLabel>
            {isHost ? (
              <div>
                <div className="flex bg-slate-100 dark:bg-ink-700 p-1 rounded-full" role="group" aria-label="Total questions">
                  {[30, 50, 60].map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      aria-pressed={!isCustomCountMode && roomConfig.questionCount === cnt}
                      onClick={() => {
                        setIsCustomCountMode(false);
                        onUpdateConfig({ questionCount: cnt });
                      }}
                      className={`flex-1 min-h-11 py-2 text-sm font-bold rounded-full transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple/50 ${
                        !isCustomCountMode && roomConfig.questionCount === cnt
                          ? "bg-white dark:bg-ink-800 text-disha-purple dark:text-disha-purple-light shadow-xs"
                          : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100"
                      }`}
                    >
                      {cnt}
                    </button>
                  ))}
                  <button
                    type="button"
                    aria-pressed={isCustomCountMode}
                    onClick={() => setIsCustomCountMode(true)}
                    className={`flex-1 min-h-11 py-2 text-sm font-bold rounded-full transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple/50 ${
                      isCustomCountMode
                        ? "bg-white dark:bg-ink-800 text-disha-purple dark:text-disha-purple-light shadow-xs"
                        : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100"
                    }`}
                  >
                    Custom
                  </button>
                </div>

                {isCustomCountMode && (
                  <div className="flex items-center gap-2 pt-3 animate-in fade-in">
                    <input
                      type="number"
                      min={5}
                      max={100}
                      value={customCountInput}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCustomCountInput(val);
                        const num = parseInt(val, 10);
                        if (!isNaN(num) && num >= 5 && num <= 100) {
                          onUpdateConfig({ questionCount: num });
                        }
                      }}
                      placeholder="e.g. 40"
                      aria-label="Custom question count"
                      className="flex-1 min-h-11 px-3.5 text-sm font-medium bg-slate-50 dark:bg-ink-700 border border-[var(--disha-border-subtle)] dark:border-ink-600 rounded-2xl text-slate-800 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-disha-purple/60"
                    />
                    <span className="text-xs text-[var(--disha-text-muted)]">questions</span>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                {roomConfig.questionCount} Questions
              </p>
            )}
          </div>
        </section>

        {/* Players — flat divided rows */}
        <section className="px-5 py-5" aria-label="Joined players">
          <SectionLabel
            trailing={
              isHost ? (
                <button
                  type="button"
                  onClick={onAddBot}
                  className="flex items-center gap-1.5 min-h-11 px-3.5 rounded-full border border-slate-200 dark:border-ink-600 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-ink-700 active:scale-95 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple/50"
                >
                  <AppIcon name="disha-ai" size={16} />
                  <span>+ Add Bot</span>
                </button>
              ) : (
                <span className="text-xs font-medium text-[var(--disha-text-muted)] normal-case tracking-normal">
                  {players.length} Active
                </span>
              )
            }
          >
            <span className="flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" />
              Joined Players · {players.length}
            </span>
          </SectionLabel>

          {players.length > 5 && (
            <div className="relative mb-2">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--disha-text-muted)]" />
              <input
                type="text"
                value={playerSearch}
                onChange={(e) => setPlayerSearch(e.target.value)}
                placeholder="Search players..."
                aria-label="Search players"
                className="w-full min-h-11 pl-10 pr-3.5 text-sm bg-slate-50 dark:bg-ink-700 border border-[var(--disha-border-subtle)] dark:border-ink-600 rounded-full text-slate-800 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-disha-purple/60"
              />
            </div>
          )}

          <ul className="divide-y divide-slate-100 dark:divide-ink-600/60">
            {filteredPlayers.map((player, idx) => {
              const isMe = player.id === myPlayerId;
              return (
                <motion.li
                  key={player.id}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: Math.min(idx, 8) * 0.03, ease: [0.22, 1, 0.36, 1] }}
                  className="relative flex items-center gap-3 py-3"
                >
                  {isMe && <span aria-hidden="true" className="absolute inset-y-2.5 left-[-16px] w-[3px] rounded-full bg-disha-purple" />}
                  <span className="relative shrink-0">
                    <BattleAvatar avatar={player.avatar} name={player.name} size="md" showBadge />
                    {player.isHost && (
                      <span className="absolute -top-1 -right-1 w-4 h-4 bg-amber-400 text-slate-900 rounded-full flex items-center justify-center" title="Host">
                        <Crown className="w-2.5 h-2.5 fill-current" />
                      </span>
                    )}
                  </span>
                  <span className="flex-1 min-w-0 flex items-center gap-1.5">
                    <span className="text-sm font-semibold truncate">{player.name}</span>
                    {isMe && (
                      <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-disha-purple/10 dark:bg-disha-purple/25 text-disha-purple dark:text-disha-purple-light shrink-0">
                        You
                      </span>
                    )}
                    {player.isBot && (
                      <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-ink-700 text-slate-500 dark:text-slate-300 shrink-0">
                        AI
                      </span>
                    )}
                  </span>
                  {player.isHost ? (
                    <span className="text-xs font-bold text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/50 px-2.5 py-1 rounded-full shrink-0">
                      Host
                    </span>
                  ) : player.isReady || player.isBot ? (
                    <span className="flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1 rounded-full shrink-0">
                      <Check className="w-3 h-3" />
                      <span>Ready</span>
                    </span>
                  ) : (
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-ink-700 px-2.5 py-1 rounded-full shrink-0">
                      Waiting
                    </span>
                  )}
                </motion.li>
              );
            })}
          </ul>

          {players.length === 1 && (
            <p className="mt-2 text-xs text-[var(--disha-text-muted)] dark:text-slate-500 leading-relaxed">
              Direct link is active. Friends can join with 1 click, or tap <span className="font-semibold text-slate-600 dark:text-slate-300">+ Add Bot</span> to start practicing immediately.
            </p>
          )}

          {/* Quick reactions — borderless */}
          <div className="flex items-center justify-between pt-4">
            <span className="text-xs font-semibold text-[var(--disha-text-muted)]">Reactions</span>
            <div className="flex items-center gap-1">
              {QUICK_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    triggerHaptic("light");
                    onSendEmoji(emoji);
                  }}
                  aria-label={`Send reaction ${emoji}`}
                  className="w-11 h-11 flex items-center justify-center text-lg rounded-full hover:bg-slate-100 dark:hover:bg-ink-700 active:scale-110 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple/50"
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Sticky flat action footer */}
      <footer className="shrink-0 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-white dark:bg-ink-800 border-t border-[var(--disha-border-subtle)] dark:border-ink-600">
        {isHost ? (
          <div>
            <motion.button
              type="button"
              whileTap={canStart ? { scale: 0.98 } : undefined}
              transition={pressSpring}
              onClick={onStartGame}
              disabled={!canStart}
              aria-label={`Start battle with ${players.length} players`}
              className={`w-full min-h-[56px] flex items-center justify-center gap-2 px-6 rounded-2xl font-bold text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple/60 ${
                canStart
                  ? "bg-disha-purple hover:bg-disha-purple-deep text-white cursor-pointer"
                  : "bg-slate-100 dark:bg-ink-700 text-[var(--disha-text-muted)] dark:text-slate-500 cursor-not-allowed"
              }`}
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Start Battle ({players.length} Players)</span>
            </motion.button>
            {!canStart ? (
              <div className="mt-2.5 flex flex-col items-center gap-2">
                <p className="text-center text-xs text-[var(--disha-text-muted)] dark:text-slate-500">
                  Waiting for a friend to join, or add an AI opponent to test immediately:
                </p>
                <button
                  type="button"
                  onClick={onAddBot}
                  className="min-h-11 px-4 rounded-full bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs flex items-center gap-1.5 active:scale-95 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60"
                >
                  <AppIcon name="disha-ai" size={16} />
                  <span>+ Add AI Opponent &amp; Play Now</span>
                </button>
              </div>
            ) : (
              <p className="text-center text-xs text-[var(--disha-text-muted)] dark:text-slate-500 mt-2 tabular-nums">
                {roomConfig.timePerQuestionSec || 10}s per question • {roomConfig.questionCount} questions • {readyCount}/{players.length} ready
              </p>
            )}
          </div>
        ) : (
          <motion.button
            type="button"
            whileTap={{ scale: 0.98 }}
            transition={pressSpring}
            onClick={onToggleReady}
            aria-pressed={Boolean(myPlayer?.isReady)}
            className={`w-full min-h-[56px] flex items-center justify-center gap-2 px-6 rounded-2xl font-bold text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple/60 cursor-pointer ${
              myPlayer?.isReady
                ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                : "bg-disha-purple hover:bg-disha-purple-deep text-white"
            }`}
          >
            {myPlayer?.isReady ? (
              <>
                <Check className="w-5 h-5" />
                <span>You are Ready</span>
              </>
            ) : (
              <span>Tap when Ready</span>
            )}
          </motion.button>
        )}
      </footer>

      {/* Question Picker Modal (if host chooses manual pick) */}
      {isQuestionPickerOpen && (
        <CustomQuestionPickerModal
          isOpen={isQuestionPickerOpen}
          selectedIds={roomConfig.selectedQuestionIds || []}
          targetCount={roomConfig.questionCount}
          onSave={(newIds) => {
            onUpdateConfig({ selectedQuestionIds: newIds });
            setIsQuestionPickerOpen(false);
          }}
          onClose={() => setIsQuestionPickerOpen(false)}
        />
      )}
    </div>
  );
};
