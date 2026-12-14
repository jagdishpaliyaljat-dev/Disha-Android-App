import React, { useState, useMemo } from "react";
import {
  Users,
  Copy,
  Check,
  Share2,
  Crown,
  Bot,
  Play,
  ArrowLeft,
  Sparkles,
  Clock,
  BookOpen,
  Edit3,
  Search,
  Globe,
  Sliders,
  Swords,
  Layers,
  FolderOpen,
  Hash,
} from "lucide-react";
import { motion } from "motion/react";
import { fadeUp, pressSpring } from "../../utils/motionPresets";
import type {
  BattlePlayer,
  BattleRoomConfig,
  BattleCategory,
  QuestionSourceType,
} from "./types";
import {
  getBattleShareInfo,
  getUserCustomQuestionsList,
  getAvailableSubjectsList,
  getAvailableChaptersList,
  getAvailableTopicsList,
} from "../../utils/realtimeBattleService";
import { triggerHaptic, playClickSound } from "../../utils/audioFeedback";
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

const CATEGORY_LABELS: Record<BattleCategory, { label: string; icon: string }> = {
  all: { label: "All Subjects (Mixed)", icon: "🎯" },
  history: { label: "Rajasthan History", icon: "🏰" },
  geography: { label: "Rajasthan Geography", icon: "🗺️" },
  culture: { label: "Art & Culture", icon: "🎭" },
  polity: { label: "Polity & Governance", icon: "🏛️" },
  economy: { label: "Economy & Schemes", icon: "📊" },
};

const QUICK_EMOJIS = ["🔥", "🎯", "⚡", "💡", "👏", "🏆"];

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

  const customQuestions = useMemo(() => getUserCustomQuestionsList(), []);
  const availableSubjects = useMemo(() => getAvailableSubjectsList(), []);
  const availableChapters = useMemo(
    () => getAvailableChaptersList(roomConfig.selectedSubjectId),
    [roomConfig.selectedSubjectId]
  );
  const availableTopics = useMemo(
    () => getAvailableTopicsList(roomConfig.selectedChapterId),
    [roomConfig.selectedChapterId]
  );

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(roomConfig.roomCode);
      setCopied(true);
      triggerHaptic("light");
      playClickSound();
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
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

  return (
    <div className="flex flex-col h-full bg-[#F8FAFC] dark:bg-ink-900 text-slate-900 dark:text-slate-50 select-none overflow-hidden">
      {/* Top Minimal Premium Header */}
      <div className="flex items-center justify-between gap-2 px-4 py-3 bg-gradient-to-r from-disha-purple-deep via-disha-purple to-[#8B5CF6] dark:from-[#2D1B54] dark:via-[#3B2A72] dark:to-ink-800 text-white shadow-lg shadow-disha-purple/25 border-b border-white/15 rounded-b-[26px]">
        <motion.button
          type="button"
          whileTap={{ scale: 0.94 }}
          transition={pressSpring}
          onClick={onLeaveRoom}
          className="flex items-center gap-1.5 min-h-11 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold border border-white/15 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          aria-label="Leave battle lobby"
        >
          <ArrowLeft className="w-4 h-4 text-amber-300" />
          <span>Leave</span>
        </motion.button>

        <div className="flex items-center gap-2">
          <div className="p-1 rounded-lg bg-amber-500/20 text-amber-400">
            <Swords className="w-4 h-4" />
          </div>
          <h2 className="text-sm sm:text-base font-bold tracking-tight">
            Battle Arena Lobby
          </h2>
        </div>

        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-semibold">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping inline-block" />
          <span>{players.length} Live</span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {/* Room Code & Direct Link Invite Card */}
        <motion.div
          variants={fadeUp}
          initial="hidden"
          animate="show"
          className="relative bg-gradient-to-b from-disha-purple/8 via-white to-white dark:from-disha-purple/20 dark:via-ink-800 dark:to-ink-800 rounded-[28px] p-4 sm:p-5 shadow-md shadow-disha-purple/5 border border-disha-purple/20 dark:border-ink-600 text-center overflow-hidden"
        >
          <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">
            <Globe className="w-3.5 h-3.5 text-disha-purple dark:text-amber-400" />
            <span>Open Link Battle • Anyone can join directly</span>
          </div>

          <div className="flex items-center justify-center gap-3 my-2">
            <div className="relative px-6 py-2.5 rounded-2xl bg-slate-50 dark:bg-ink-700 border border-slate-300 dark:border-ink-600 shadow-inner">
              <span className="text-3xl sm:text-4xl font-black tracking-widest font-mono text-disha-purple dark:text-amber-400">
                {roomConfig.roomCode}
              </span>
            </div>

            <motion.button
              type="button"
              whileTap={{ scale: 0.88 }}
              transition={pressSpring}
              onClick={handleCopyCode}
              title="Copy Code"
              aria-label={copied ? "Room code copied" : "Copy room code"}
              className="w-12 h-12 shrink-0 rounded-2xl bg-disha-purple hover:bg-disha-purple-deep text-white border border-disha-purple-light/60 shadow-md shadow-disha-purple/30 flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-disha-purple/40"
            >
              {copied ? (
                <Check className="w-5 h-5" />
              ) : (
                <Copy className="w-5 h-5" />
              )}
            </motion.button>
          </div>

          {copied ? (
            <p className="text-center text-xs font-bold text-emerald-700 dark:text-emerald-400 animate-in fade-in my-1">
              Room code copied to clipboard!
            </p>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400 my-1">
              Share this code or tap below to send the direct invite link.
            </p>
          )}

          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            transition={pressSpring}
            onClick={handleWhatsAppShare}
            className="w-full min-h-[52px] mt-2.5 flex items-center justify-center gap-2 px-4 rounded-2xl bg-gradient-to-r from-emerald-500 to-emerald-700 text-white font-bold text-sm shadow-md shadow-emerald-600/25 hover:brightness-105 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/40"
          >
            <Share2 className="w-4 h-4" />
            <span>Share Direct Join Link</span>
          </motion.button>
        </motion.div>

        {/* Room Settings Card (Host Configurable) */}
        <div className="bg-white dark:bg-ink-800 rounded-3xl p-4 shadow-sm border border-slate-200 dark:border-ink-600 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-ink-600 pb-2.5">
            <h3 className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 uppercase tracking-wider">
              <Sliders className="w-3.5 h-3.5 text-disha-purple dark:text-amber-400" />
              <span>Battle Settings</span>
            </h3>
            {!isHost && (
              <span className="text-[11px] font-bold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 px-2.5 py-0.5 rounded-full border border-amber-200 dark:border-amber-800/50">
                Host Configured
              </span>
            )}
          </div>

          {/* Question Source Selection */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-2 flex items-center justify-between">
              <span>Question Source</span>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {roomConfig.questionSource === "curated" && "Curated Pool"}
                {roomConfig.questionSource === "subject" && "Subject-Wise"}
                {roomConfig.questionSource === "chapter" && "Chapter-Wise"}
                {roomConfig.questionSource === "topic" && "Topic-Wise"}
                {roomConfig.questionSource === "manual_pick" && "Hand-Picked"}
                {roomConfig.questionSource === "custom_bank" && "Custom Bank"}
              </span>
            </label>

            {isHost ? (
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => onUpdateConfig({ questionSource: "curated" })}
                  className={`p-2.5 rounded-2xl text-left border transition text-xs ${
                    roomConfig.questionSource === "curated"
                      ? "bg-disha-purple/10 dark:bg-disha-purple/25 border-disha-purple dark:border-disha-purple-light text-disha-purple dark:text-disha-purple-light font-bold shadow-xs"
                      : "bg-slate-50 dark:bg-ink-700 border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-ink-600"
                  }`}
                >
                  <span className="block font-bold">Curated GK</span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block truncate">High-Yield</span>
                </button>

                <button
                  type="button"
                  onClick={() => onUpdateConfig({ questionSource: "subject" })}
                  className={`p-2.5 rounded-2xl text-left border transition text-xs ${
                    roomConfig.questionSource === "subject"
                      ? "bg-disha-purple/10 dark:bg-disha-purple/25 border-disha-purple dark:border-disha-purple-light text-disha-purple dark:text-disha-purple-light font-bold shadow-xs"
                      : "bg-slate-50 dark:bg-ink-700 border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-ink-600"
                  }`}
                >
                  <span className="block font-bold">By Subject</span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block truncate">Select Sub</span>
                </button>

                <button
                  type="button"
                  onClick={() => onUpdateConfig({ questionSource: "chapter" })}
                  className={`p-2.5 rounded-2xl text-left border transition text-xs ${
                    roomConfig.questionSource === "chapter"
                      ? "bg-disha-purple/10 dark:bg-disha-purple/25 border-disha-purple dark:border-disha-purple-light text-disha-purple dark:text-disha-purple-light font-bold shadow-xs"
                      : "bg-slate-50 dark:bg-ink-700 border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-ink-600"
                  }`}
                >
                  <span className="block font-bold">By Chapter</span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block truncate">Select Chap</span>
                </button>

                <button
                  type="button"
                  onClick={() => onUpdateConfig({ questionSource: "topic" })}
                  className={`p-2.5 rounded-2xl text-left border transition text-xs ${
                    roomConfig.questionSource === "topic"
                      ? "bg-disha-purple/10 dark:bg-disha-purple/25 border-disha-purple dark:border-disha-purple-light text-disha-purple dark:text-disha-purple-light font-bold shadow-xs"
                      : "bg-slate-50 dark:bg-ink-700 border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-ink-600"
                  }`}
                >
                  <span className="block font-bold">By Topic</span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block truncate">Specific Topic</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onUpdateConfig({ questionSource: "manual_pick" });
                    setIsQuestionPickerOpen(true);
                  }}
                  className={`p-2.5 rounded-2xl text-left border transition text-xs ${
                    roomConfig.questionSource === "manual_pick"
                      ? "bg-disha-purple/10 dark:bg-disha-purple/25 border-disha-purple dark:border-disha-purple-light text-disha-purple dark:text-disha-purple-light font-bold shadow-xs"
                      : "bg-slate-50 dark:bg-ink-700 border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-ink-600"
                  }`}
                >
                  <span className="block font-bold">Hand-Pick</span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block truncate">
                    {roomConfig.selectedQuestionIds?.length || 0} Picked
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onUpdateConfig({ questionSource: "custom_bank" })}
                  className={`p-2.5 rounded-2xl text-left border transition text-xs ${
                    roomConfig.questionSource === "custom_bank"
                      ? "bg-disha-purple/10 dark:bg-disha-purple/25 border-disha-purple dark:border-disha-purple-light text-disha-purple dark:text-disha-purple-light font-bold shadow-xs"
                      : "bg-slate-50 dark:bg-ink-700 border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-ink-600"
                  }`}
                >
                  <span className="block font-bold">Custom Bank</span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block truncate">My Questions</span>
                </button>
              </div>
            ) : (
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-50 bg-slate-50 dark:bg-ink-700 p-3 rounded-2xl border border-slate-200 dark:border-ink-600">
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
              </div>
            )}
          </div>

          {/* Sub-selectors for Subject / Chapter / Topic */}
          {isHost && roomConfig.questionSource === "subject" && (
            <div className="bg-disha-purple/5 dark:bg-disha-purple/15 p-3 rounded-2xl border border-disha-purple/25 dark:border-disha-purple/40">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Select Subject
              </label>
              <select
                value={roomConfig.selectedSubjectId || ""}
                onChange={(e) => {
                  const s = availableSubjects.find((x) => x.id === e.target.value);
                  onUpdateConfig({
                    selectedSubjectId: e.target.value,
                    selectedSubjectTitle: s?.title || "",
                  });
                }}
                className="w-full text-xs font-semibold bg-white dark:bg-ink-700 border border-amber-300 dark:border-amber-500/50 rounded-xl p-2.5 text-slate-800 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-disha-purple dark:focus:ring-amber-400"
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
            <div className="bg-disha-purple/5 dark:bg-disha-purple/15 p-3 rounded-2xl border border-disha-purple/25 dark:border-disha-purple/40">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Select Chapter
              </label>
              <select
                value={roomConfig.selectedChapterId || ""}
                onChange={(e) => {
                  const ch = availableChapters.find((c) => c.id === e.target.value);
                  onUpdateConfig({
                    selectedChapterId: e.target.value,
                    selectedChapterTitle: ch?.title || "",
                  });
                }}
                className="w-full text-xs font-semibold bg-white dark:bg-ink-700 border border-amber-300 dark:border-amber-500/50 rounded-xl p-2.5 text-slate-800 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-disha-purple dark:focus:ring-amber-400"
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
            <div className="bg-disha-purple/5 dark:bg-disha-purple/15 p-3 rounded-2xl border border-disha-purple/25 dark:border-disha-purple/40 space-y-2.5">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  1. Filter by Chapter
                </label>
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
                  className="w-full text-xs font-semibold bg-white dark:bg-ink-700 border border-amber-300 dark:border-amber-500/50 rounded-xl p-2 text-slate-800 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-disha-purple dark:focus:ring-amber-400"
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
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  2. Select Topic
                </label>
                <select
                  value={roomConfig.selectedTopicId || ""}
                  onChange={(e) => {
                    const top = availableTopics.find((t) => t.id === e.target.value);
                    onUpdateConfig({
                      selectedTopicId: e.target.value,
                      selectedTopicTitle: top?.title || "",
                    });
                  }}
                  className="w-full text-xs font-semibold bg-white dark:bg-ink-700 border border-amber-300 dark:border-amber-500/50 rounded-xl p-2 text-slate-800 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-disha-purple dark:focus:ring-amber-400"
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
            <div className="bg-disha-purple/5 dark:bg-disha-purple/15 p-3 rounded-2xl border border-disha-purple/25 dark:border-disha-purple/40 flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-slate-800 dark:text-slate-50">
                  {roomConfig.selectedQuestionIds?.length || 0} questions selected
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Hand-picked by host</p>
              </div>
              <button
                type="button"
                onClick={() => setIsQuestionPickerOpen(true)}
                className="px-3 py-1.5 rounded-xl bg-disha-purple text-white text-xs font-bold shadow-xs active:scale-95 transition"
              >
                Modify Questions
              </button>
            </div>
          )}

          {/* Time Per Question (5s, 10s, 15s) */}
          <div className="bg-slate-50 dark:bg-ink-700 p-3 rounded-2xl border border-slate-200 dark:border-ink-600">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-disha-purple dark:text-amber-400" />
                <span>Time per Question</span>
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {roomConfig.timePerQuestionSec || 10} seconds
              </span>
            </label>
            {isHost ? (
              <div className="flex gap-2">
                {[5, 10, 15].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => onUpdateConfig({ timePerQuestionSec: sec })}
                    className={`flex-1 min-h-11 py-2 text-xs font-bold rounded-xl border transition cursor-pointer ${
                      (roomConfig.timePerQuestionSec || 10) === sec
                        ? "bg-disha-purple text-white border-disha-purple shadow-xs"
                        : "bg-white dark:bg-ink-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-ink-600 hover:bg-slate-100 dark:hover:bg-ink-600"
                    }`}
                  >
                    {sec}s {sec === 10 && "⚡"}
                  </button>
                ))}
              </div>
            ) : (
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-50 bg-white dark:bg-ink-800 px-3 py-2 rounded-xl border border-slate-200 dark:border-ink-600">
                {roomConfig.timePerQuestionSec || 10} seconds per question
              </div>
            )}
          </div>

          {/* Total Questions: 30, 50, 60, or Customize */}
          <div className="bg-slate-50 dark:bg-ink-700 p-3 rounded-2xl border border-slate-200 dark:border-ink-600">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-2 flex items-center justify-between">
              <span>Total Questions</span>
              <span className="text-[11px] font-bold text-disha-purple dark:text-amber-400">
                {roomConfig.questionCount} Questions
              </span>
            </label>
            {isHost ? (
              <div className="space-y-2">
                <div className="grid grid-cols-4 gap-2">
                  {[30, 50, 60].map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => {
                        setIsCustomCountMode(false);
                        onUpdateConfig({ questionCount: cnt });
                      }}
                      className={`min-h-11 py-2 text-xs font-bold rounded-xl border transition cursor-pointer ${
                        !isCustomCountMode && roomConfig.questionCount === cnt
                          ? "bg-disha-purple text-white border-disha-purple shadow-xs"
                          : "bg-white dark:bg-ink-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-ink-600 hover:bg-slate-100 dark:hover:bg-ink-600"
                      }`}
                    >
                      {cnt}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setIsCustomCountMode(true)}
                    className={`min-h-11 py-2 text-xs font-bold rounded-xl border transition cursor-pointer ${
                      isCustomCountMode
                        ? "bg-disha-purple text-white border-disha-purple shadow-xs"
                        : "bg-white dark:bg-ink-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-ink-600 hover:bg-slate-100 dark:hover:bg-ink-600"
                    }`}
                  >
                    Custom
                  </button>
                </div>

                {isCustomCountMode && (
                  <div className="flex items-center gap-2 pt-1 animate-in fade-in">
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
                      className="flex-1 px-3 py-2 text-xs font-bold bg-white dark:bg-ink-800 border border-slate-300 dark:border-ink-600 rounded-xl text-slate-800 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-disha-purple dark:focus:ring-amber-400"
                    />
                    <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">questions</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-50 bg-white dark:bg-ink-800 px-3 py-2 rounded-xl border border-slate-200 dark:border-ink-600">
                {roomConfig.questionCount} Questions
              </div>
            )}
          </div>
        </div>

        {/* Players List Card with Anime Avatars */}
        <motion.div
          variants={fadeUp}
          initial="hidden"
          animate="show"
          className="bg-white dark:bg-ink-800 rounded-[28px] p-4 shadow-sm border border-slate-200 dark:border-ink-600"
        >
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-bold text-slate-800 dark:text-slate-50 flex items-center gap-1.5 uppercase tracking-wider">
              <Users className="w-3.5 h-3.5 text-disha-purple dark:text-amber-400" />
              <span>Joined Players</span>
              <span className="text-[11px] font-bold text-disha-purple dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 px-2 py-0.5 rounded-full border border-amber-200 dark:border-amber-800/50">
                {players.length} Active
              </span>
            </h3>

            {isHost && (
              <button
                onClick={onAddBot}
                className="flex items-center gap-1 text-xs font-semibold px-3 py-1 rounded-xl bg-slate-100 dark:bg-ink-700 hover:bg-slate-200 dark:hover:bg-ink-600 text-slate-800 dark:text-slate-50 active:scale-95 transition border border-slate-200 dark:border-ink-600"
              >
                <Bot className="w-3.5 h-3.5 text-disha-purple dark:text-amber-400" />
                <span>+ Add Bot</span>
              </button>
            )}
          </div>

          {/* Search bar if many users joined */}
          {players.length > 5 && (
            <div className="relative mb-2.5">
              <Search className="absolute left-2.5 top-1/2 transform -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
              <input
                type="text"
                value={playerSearch}
                onChange={(e) => setPlayerSearch(e.target.value)}
                placeholder="Search players..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-ink-700 border border-slate-200 dark:border-ink-600 rounded-xl text-slate-800 dark:text-slate-50 focus:outline-none focus:ring-1 focus:ring-disha-purple dark:focus:ring-amber-400"
              />
            </div>
          )}

          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {filteredPlayers.map((player, idx) => {
              const isMe = player.id === myPlayerId;
              const isReadyLike = Boolean(player.isHost || player.isReady || player.isBot);
              return (
                <motion.div
                  key={player.id}
                  layout
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: Math.min(idx, 8) * 0.04, ease: [0.22, 1, 0.36, 1] }}
                  className={`flex items-center justify-between p-2.5 rounded-2xl border ${
                    isMe
                      ? "bg-disha-purple/10 dark:bg-disha-purple/20 border-disha-purple/60 dark:border-disha-purple-light/60 ring-1 ring-disha-purple/35"
                      : "bg-slate-50 dark:bg-ink-700 border-slate-200 dark:border-ink-600"
                  } ${isReadyLike && !isMe ? "ring-1 ring-emerald-400/40 border-emerald-300/60 dark:border-emerald-500/40" : ""}`}
                >
                  <div className="flex items-center gap-2.5">
                    <div className="relative">
                      <BattleAvatar
                        avatar={player.avatar}
                        name={player.name}
                        size="md"
                        showBadge
                      />
                      {player.isHost && (
                        <div
                          className="absolute -top-1 -right-1 bg-amber-400 text-slate-900 rounded-full p-0.5 shadow-xs"
                          title="Host"
                        >
                          <Crown className="w-2.5 h-2.5" />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-xs sm:text-sm text-slate-800 dark:text-slate-50 truncate">
                          {player.name}
                        </span>
                        {isMe && (
                          <span className="text-[11px] font-bold px-1.5 py-0.2 rounded-full bg-disha-purple text-white">
                            You
                          </span>
                        )}
                        {player.isBot && (
                          <span className="text-[11px] font-bold px-1.5 py-0.2 rounded-full bg-violet-100 dark:bg-violet-950/60 text-disha-purple dark:text-disha-purple-light border border-violet-200 dark:border-violet-800/60">
                            AI
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div>
                    {player.isHost ? (
                      <span className="text-[11px] font-bold text-amber-900 dark:text-amber-200 bg-amber-100/80 dark:bg-amber-950/60 px-2.5 py-0.5 rounded-full border border-amber-200 dark:border-amber-800/60">
                        Host
                      </span>
                    ) : player.isReady || player.isBot ? (
                      <span className="flex items-center gap-1 text-[11px] font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-100/80 dark:bg-emerald-950/60 px-2.5 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800/60">
                        <Check className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
                        <span>Ready</span>
                      </span>
                    ) : (
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-300 bg-slate-200 dark:bg-ink-700 px-2.5 py-0.5 rounded-full">
                        Waiting
                      </span>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>

          {players.length === 1 && (
            <div className="mt-3 p-3 bg-amber-50/70 dark:bg-amber-950/40 rounded-2xl border border-amber-200 dark:border-amber-800/40 text-center">
              <p className="text-xs text-amber-900 dark:text-amber-200 font-medium">
                Direct link is active. Friends can join with 1 click, or tap <b>+ Add Bot</b> to start practicing immediately.
              </p>
            </div>
          )}
        </motion.div>

        {/* Quick Reactions Bar */}
        <div className="bg-white dark:bg-ink-800 rounded-2xl p-2.5 shadow-sm border border-slate-200 dark:border-ink-600 flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <span>Reactions:</span>
          </span>
          <div className="flex items-center gap-1.5">
            {QUICK_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                onClick={() => {
                  triggerHaptic("light");
                  onSendEmoji(emoji);
                }}
                className="w-10 h-10 flex items-center justify-center text-lg rounded-xl bg-slate-50 dark:bg-ink-700 hover:bg-disha-purple/10 dark:hover:bg-ink-600 active:scale-125 transition border border-slate-200 dark:border-ink-600 cursor-pointer"
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Sticky Action Footer */}
      <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] bg-white dark:bg-ink-800 border-t border-slate-200 dark:border-ink-600 shadow-[0_-8px_30px_rgba(15,23,42,0.08)]">
        {isHost ? (
          <div>
            <motion.button
              type="button"
              whileTap={canStart ? { scale: 0.97 } : undefined}
              transition={pressSpring}
              onClick={onStartGame}
              disabled={!canStart}
              aria-label={`Start battle with ${players.length} players`}
              className={`w-full min-h-[56px] flex items-center justify-center gap-2 px-6 rounded-2xl font-bold text-base focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-disha-purple/40 ${
                canStart
                  ? "bg-gradient-to-r from-disha-purple to-disha-purple-deep hover:brightness-110 text-white shadow-lg shadow-disha-purple/35 cursor-pointer"
                  : "bg-slate-200 dark:bg-ink-700 text-slate-400 dark:text-slate-500 cursor-not-allowed"
              }`}
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Start Battle ({players.length} Players)</span>
            </motion.button>
            {!canStart ? (
              <div className="mt-2.5 flex flex-col items-center gap-1.5">
                <p className="text-center text-xs text-slate-500 dark:text-slate-400">
                  Waiting for a friend to join, or add an AI opponent to test immediately:
                </p>
                <button
                  type="button"
                  onClick={onAddBot}
                  className="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs flex items-center gap-1.5 shadow-2xs transition active:scale-95 cursor-pointer"
                >
                  <Bot className="w-3.5 h-3.5" />
                  <span>+ Add AI Opponent & Play Now</span>
                </button>
              </div>
            ) : (
              <p className="text-center text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                {roomConfig.timePerQuestionSec || 10}s per question • {roomConfig.questionCount} questions • {readyCount}/{players.length} ready
              </p>
            )}
          </div>
        ) : (
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            transition={pressSpring}
            onClick={onToggleReady}
            aria-pressed={Boolean(myPlayer?.isReady)}
            className={`w-full min-h-[56px] flex items-center justify-center gap-2 px-6 rounded-2xl font-bold text-base shadow-md focus-visible:outline-none focus-visible:ring-4 cursor-pointer ${
              myPlayer?.isReady
                ? "bg-gradient-to-r from-emerald-500 to-emerald-700 text-white shadow-emerald-600/25 focus-visible:ring-emerald-500/40"
                : "bg-gradient-to-r from-disha-purple to-disha-purple-deep text-white shadow-disha-purple/30 focus-visible:ring-disha-purple/40"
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
      </div>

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
