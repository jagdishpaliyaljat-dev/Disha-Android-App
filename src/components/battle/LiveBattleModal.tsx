import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  X,
  Swords,
  Users,
  Sparkles,
  ArrowRight,
  Shield,
  Zap,
  Bot,
  AlertCircle,
  Clock,
  ClipboardPaste,
  User,
  Copy,
  Check,
  Crown,
  BookOpen,
} from "lucide-react";
import { CustomQuestionPickerModal } from "./CustomQuestionPickerModal";
import type {
  BattlePlayer,
  BattleQuestion,
  BattleRoomConfig,
  BattlePhase,
  BattleCategory,
  QuestionSourceType,
  FloatingEmoji,
  BattleEventMessage,
} from "./types";
import {
  generateRoomCode,
  PLAYER_AVATARS,
  BOT_OPPONENTS,
  getBattleQuestions,
  calculateRoundScore,
  getUserCustomQuestionsList,
  getAvailableSubjectsList,
  getAvailableChaptersList,
  getAvailableTopicsList,
  RealtimeBattleManager,
} from "../../utils/realtimeBattleService";
import { loadUserProfile } from "../../utils/userProfileStorage";
import { ANIME_CHARACTERS, BattleAvatar } from "./BattleAvatar";
import { showAppToast } from "../../utils/adminToast";
import {
  playClickSound,
  playCorrectSound,
  playWrongSound,
  playTickSound,
  triggerHaptic,
} from "../../utils/audioFeedback";
import {
  trackBattleRoomCreated,
  trackBattleRoomStarted,
  trackBattleRoomHeartbeat,
  trackBattleRoomEnded,
  trackBattleRoomAbandoned,
} from "../../utils/battleTracker";
import {
  fetchScheduledBattles,
  fetchScheduledBattleByRoomCode,
  subscribeToScheduledBattles,
  computeScheduledBattlePosition,
  REVEAL_WINDOW_SEC,
  ScheduledBattle,
} from "../../utils/scheduledBattleService";
import { motion } from "motion/react";
import { fadeUp, popIn, pressSpring } from "../../utils/motionPresets";
import { BattleLobbyView } from "./BattleLobbyView";
import { BattleArenaView } from "./BattleArenaView";
import { BattlePodiumView } from "./BattlePodiumView";

interface LiveBattleModalProps {
  isOpen: boolean;
  initialRoomCode?: string;
  onClose: () => void;
}

export const LiveBattleModal: React.FC<LiveBattleModalProps> = ({
  isOpen,
  initialRoomCode = "",
  onClose,
}) => {
  // Initial screen tab
  const [activeTab, setActiveTab] = useState<"create" | "join">(
    initialRoomCode ? "join" : "create"
  );

  // Player Profile State
  const [playerName, setPlayerName] = useState<string>(() => {
    try {
      const profile = loadUserProfile();
      return profile?.name || "Player";
    } catch {
      return "Player";
    }
  });
  const [selectedAvatar, setSelectedAvatar] = useState<string>(() => {
    return PLAYER_AVATARS[Math.floor(Math.random() * PLAYER_AVATARS.length)];
  });
  const [myPlayerId] = useState<string>(() => {
    return "player_" + Math.random().toString(36).substring(2, 9);
  });

  // Room config state
  const [inputRoomCode, setInputRoomCode] = useState<string>(initialRoomCode);
  const [selectedCategory, setSelectedCategory] = useState<BattleCategory>("all");
  const [questionCount, setQuestionCount] = useState<number>(30);
  const [isCustomCountMode, setIsCustomCountMode] = useState<boolean>(false);
  const [customCountInput, setCustomCountInput] = useState<string>("30");
  const [timePerQuestionSec, setTimePerQuestionSec] = useState<number>(10);
  const [questionSource, setQuestionSource] = useState<QuestionSourceType>("curated");
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>("");
  const [selectedSubjectTitle, setSelectedSubjectTitle] = useState<string>("");
  const [selectedChapterId, setSelectedChapterId] = useState<string>("");
  const [selectedChapterTitle, setSelectedChapterTitle] = useState<string>("");
  const [selectedTopicId, setSelectedTopicId] = useState<string>("");
  const [selectedTopicTitle, setSelectedTopicTitle] = useState<string>("");
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<string[]>([]);
  const [isQuestionPickerOpen, setIsQuestionPickerOpen] = useState(false);

  // Active Game State
  const [phase, setPhase] = useState<BattlePhase>("initial");
  const [roomConfig, setRoomConfig] = useState<BattleRoomConfig>({
    roomCode: "",
    hostId: "",
    questionCount: 30,
    timePerQuestionSec: 10,
    category: "all",
    questionSource: "curated",
    allowUnlimitedUsers: true,
    createdAt: Date.now(),
  });
  const [players, setPlayers] = useState<BattlePlayer[]>([]);
  const [questions, setQuestions] = useState<BattleQuestion[]>([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState<number>(0);
  const [timeRemainingSec, setTimeRemainingSec] = useState<number>(10);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [hasLockedAnswer, setHasLockedAnswer] = useState<boolean>(false);
  const [isRevealing, setIsRevealing] = useState<boolean>(false);
  const [countdownNum, setCountdownNum] = useState<number>(3);
  const [floatingEmojis, setFloatingEmojis] = useState<FloatingEmoji[]>([]);
  const [showExitConfirm, setShowExitConfirm] = useState<boolean>(false);
  const [showAvatarPicker, setShowAvatarPicker] = useState<boolean>(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (isQuestionPickerOpen) return;
      if (showExitConfirm) {
        setShowExitConfirm(false);
        return;
      }
      if (phase === "initial" || phase === "podium") {
        onClose();
      } else {
        setShowExitConfirm(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isQuestionPickerOpen, showExitConfirm, phase, onClose]);

  const managerRef = useRef<RealtimeBattleManager | null>(null);
  const roundTimerRef = useRef<NodeJS.Timeout | null>(null);
  const revealTimerRef = useRef<NodeJS.Timeout | null>(null);
  const botAnswerTimersRef = useRef<{ [botId: string]: NodeJS.Timeout }>({});
  const joinRetryTimerRef = useRef<NodeJS.Timeout | null>(null);
  const roundStartTimeRef = useRef<number>(Date.now());
  const playersRef = useRef<BattlePlayer[]>(players);
  playersRef.current = players;
  const roomConfigRef = useRef<BattleRoomConfig>(roomConfig);
  roomConfigRef.current = roomConfig;

  // Stable state refs to prevent re-triggering round timers on user option click
  const selectedOptionRef = useRef<number | null>(null);
  const hasLockedAnswerRef = useRef<boolean>(false);
  const isRevealingRef = useRef<boolean>(false);
  const currentQuestionIndexRef = useRef<number>(0);
  currentQuestionIndexRef.current = currentQuestionIndex;
  const questionsRef = useRef<BattleQuestion[]>(questions);
  questionsRef.current = questions;
  const phaseRef = useRef<BattlePhase>(phase);
  phaseRef.current = phase;
  const battleStartedAtRef = useRef<number>(0);
  const initialTimeRemainingSecRef = useRef<number | null>(null);
  const handleRoundTimeUpRef = useRef<() => void>(() => {});
  const handleIncomingEventRef = useRef<(event: BattleEventMessage) => void>(() => {});
  const handleJoinScheduledBattleRef = useRef<(battle: ScheduledBattle) => Promise<void>>(async () => {});

  // Scheduled & Live Battles state
  const [scheduledBattles, setScheduledBattles] = useState<ScheduledBattle[]>([]);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [waitingScheduledId, setWaitingScheduledId] = useState<string | null>(null);
  const joiningScheduledRef = useRef<boolean>(false);
  const lastScheduledFetchRetryRef = useRef<number>(0);

  const isHost = roomConfig.hostId === myPlayerId;

  // Handle incoming broadcast events
  const handleIncomingEvent = useCallback(
    (event: BattleEventMessage) => {
      if (!event || !event.type) return;

      switch (event.type) {
        case "JOIN": {
          const newPlayer = event.payload?.player as BattlePlayer;
          if (newPlayer) {
            setPlayers((prev) => {
              if (prev.some((p) => p.id === newPlayer.id)) return prev;
              return [...prev, newPlayer];
            });
            // If I am the host, broadcast ROOM_STATE_SYNC so new or late-joining players receive settings + live state
            if (managerRef.current && roomConfigRef.current.hostId === myPlayerId) {
              const currentList = playersRef.current.some((p) => p.id === newPlayer.id)
                ? playersRef.current
                : [...playersRef.current, newPlayer];
              const isInProgress =
                phaseRef.current === "countdown" ||
                phaseRef.current === "question_active" ||
                phaseRef.current === "round_reveal" ||
                phaseRef.current === "podium";
              managerRef.current.broadcastEvent("ROOM_STATE_SYNC", {
                config: roomConfigRef.current,
                players: currentList,
                ...(isInProgress
                  ? {
                      phase: phaseRef.current,
                      questions: questionsRef.current,
                      currentQuestionIndex: currentQuestionIndexRef.current,
                      roundStartedAt: roundStartTimeRef.current,
                      isRevealing: isRevealingRef.current,
                      battleStartedAt: battleStartedAtRef.current,
                    }
                  : {}),
              });
            }
          }
          break;
        }

        case "ROOM_STATE_SYNC": {
          const {
            config: syncedConfig,
            players: syncedPlayers,
            phase: syncedPhase,
            questions: syncedQuestions,
            currentQuestionIndex: syncedQIdx,
            roundStartedAt: syncedRoundStartedAt,
            isRevealing: syncedIsRevealing,
          } = event.payload || {};
          if (syncedConfig) {
            setRoomConfig(syncedConfig);
            roomConfigRef.current = syncedConfig;
            // Stop join retry interval once host responds
            if (joinRetryTimerRef.current) {
              clearInterval(joinRetryTimerRef.current);
              joinRetryTimerRef.current = null;
            }
          }
          if (Array.isArray(syncedPlayers)) {
            setPlayers((prev) => {
              const map = new Map<string, BattlePlayer>();
              syncedPlayers.forEach((p) => map.set(p.id, p));
              prev.forEach((p) => map.set(p.id, { ...(map.get(p.id) || {}), ...p }));
              return Array.from(map.values());
            });
          }
          // Late-join sync: if host is already mid-battle, drop guest straight into the active question
          if (
            Array.isArray(syncedQuestions) &&
            syncedQuestions.length > 0 &&
            (phaseRef.current === "lobby" || phaseRef.current === "initial") &&
            (syncedPhase === "question_active" || syncedPhase === "countdown" || syncedPhase === "round_reveal" || syncedPhase === "podium")
          ) {
            setQuestions(syncedQuestions);
            questionsRef.current = syncedQuestions;
            const targetIdx = Math.min(
              syncedQuestions.length - 1,
              Math.max(0, Number(syncedQIdx) || 0)
            );
            setCurrentQuestionIndex(targetIdx);
            currentQuestionIndexRef.current = targetIdx;
            if (syncedPhase === "podium") {
              setPhase("podium");
            } else if (syncedPhase === "countdown") {
              setCountdownNum(3);
              setPhase("countdown");
            } else {
              const tPerQ = Number(syncedConfig?.timePerQuestionSec || roomConfigRef.current.timePerQuestionSec || 10);
              const elapsedSec = syncedRoundStartedAt
                ? Math.max(0, Math.floor((Date.now() - Number(syncedRoundStartedAt)) / 1000))
                : 0;
              initialTimeRemainingSecRef.current = Math.max(2, tPerQ - elapsedSec);
              isRevealingRef.current = Boolean(syncedIsRevealing);
              setIsRevealing(Boolean(syncedIsRevealing));
              setPhase("question_active");
            }
          }
          break;
        }

        case "READY_TOGGLE": {
          const { playerId, isReady } = event.payload;
          setPlayers((prev) =>
            prev.map((p) => (p.id === playerId ? { ...p, isReady } : p))
          );
          break;
        }

        case "START_GAME": {
          const { questions: battleQuestions, config } = event.payload;
          if (Array.isArray(battleQuestions) && battleQuestions.length > 0) {
            setQuestions(battleQuestions);
            if (config) setRoomConfig(config);
            setCurrentQuestionIndex(0);
            selectedOptionRef.current = null;
            setSelectedOption(null);
            hasLockedAnswerRef.current = false;
            setHasLockedAnswer(false);
            isRevealingRef.current = false;
            setIsRevealing(false);
            setPlayers((prev) =>
              prev.map((p) => ({
                ...p,
                score: 0,
                streak: 0,
                correctCount: 0,
                wrongCount: 0,
                lastAnswer: null,
              }))
            );
            setPhase("countdown");
            setCountdownNum(3);
          }
          break;
        }

        case "ANSWER_SUBMIT": {
          const { playerId, optionIndex, pointsEarned, isCorrect, streak } =
            event.payload;
          setPlayers((prev) =>
            prev.map((p) =>
              p.id === playerId
                ? {
                    ...p,
                    score: p.score + pointsEarned,
                    streak,
                    correctCount: p.correctCount + (isCorrect ? 1 : 0),
                    wrongCount: p.wrongCount + (isCorrect ? 0 : 1),
                    lastAnswer: {
                      questionIndex: currentQuestionIndexRef.current,
                      selectedOption: optionIndex,
                      timeTakenMs: 0,
                      isCorrect,
                      pointsEarned,
                    },
                  }
                : p
            )
          );
          break;
        }

        case "ROUND_REVEAL": {
          if (!isRevealingRef.current && handleRoundTimeUpRef.current) {
            handleRoundTimeUpRef.current();
          }
          break;
        }

        case "NEXT_QUESTION": {
          const { questionIndex } = event.payload;
          if (typeof questionIndex === "number") {
            setCurrentQuestionIndex(questionIndex);
            selectedOptionRef.current = null;
            setSelectedOption(null);
            hasLockedAnswerRef.current = false;
            setHasLockedAnswer(false);
            isRevealingRef.current = false;
            setIsRevealing(false);
          }
          break;
        }

        case "REACTION": {
          const { emoji, fromPlayerName } = event.payload;
          const newEmoji: FloatingEmoji = {
            id: Math.random().toString(),
            emoji,
            fromPlayerName,
            timestamp: Date.now(),
            xPercent: 15 + Math.random() * 70,
          };
          setFloatingEmojis((prev) => [...prev, newEmoji]);
          setTimeout(() => {
            setFloatingEmojis((prev) => prev.filter((e) => e.id !== newEmoji.id));
          }, 2500);
          break;
        }

        case "REMATCH": {
          const { questions: newQuestions } = event.payload;
          setQuestions(newQuestions || []);
          setCurrentQuestionIndex(0);
          selectedOptionRef.current = null;
          setSelectedOption(null);
          hasLockedAnswerRef.current = false;
          setHasLockedAnswer(false);
          isRevealingRef.current = false;
          setIsRevealing(false);
          setPlayers((prev) =>
            prev.map((p) => ({
              ...p,
              score: 0,
              streak: 0,
              correctCount: 0,
              wrongCount: 0,
              lastAnswer: null,
            }))
          );
          setPhase("countdown");
          setCountdownNum(3);
          break;
        }

        case "PLAYER_LEAVE": {
          const { playerId } = event.payload;
          setPlayers((prev) => prev.filter((p) => p.id !== playerId));
          break;
        }

        default:
          break;
      }
    },
    [myPlayerId]
  );

  handleIncomingEventRef.current = handleIncomingEvent;

  // Sync presence callback
  const handlePresenceUpdate = useCallback(
    (presentPlayers: BattlePlayer[]) => {
      setPlayers((prev) => {
        const merged = [...prev];
        presentPlayers.forEach((p) => {
          const idx = merged.findIndex((m) => m.id === p.id);
          if (idx >= 0) {
            merged[idx] = { ...merged[idx], ...p };
          } else {
            merged.push(p);
          }
        });
        return merged;
      });
    },
    []
  );

  // Cleanup on unmount or close
  useEffect(() => {
    return () => {
      if (managerRef.current) {
        managerRef.current.disconnect();
        managerRef.current = null;
      }
      if (roundTimerRef.current) clearInterval(roundTimerRef.current);
      if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
      if (joinRetryTimerRef.current) {
        clearInterval(joinRetryTimerRef.current);
        joinRetryTimerRef.current = null;
      }
      Object.values(botAnswerTimersRef.current).forEach((t) => clearTimeout(t));
      botAnswerTimersRef.current = {};
    };
  }, []);

  // Auto direct join when room code is present in initialRoomCode or URL query
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const urlCode = params.get("battle") || params.get("room") || params.get("quiz");
      const targetCode = (initialRoomCode || urlCode || "").trim().toUpperCase();
      if (targetCode && targetCode.length >= 4) {
        setInputRoomCode(targetCode);
        setActiveTab("join");
        if (phase === "initial") {
          handleJoinRoom(targetCode);
        }
      }
    } catch {
      // Ignore
    }
  }, [initialRoomCode]);

  // Hardware back button support for Battle Arena
  useEffect(() => {
    const handleBattleHardwareBack = () => {
      if (showExitConfirm) {
        setShowExitConfirm(false);
        return;
      }
      if (isQuestionPickerOpen) {
        setIsQuestionPickerOpen(false);
        return;
      }
      if (phase === "initial" || phase === "podium") {
        onClose();
        return;
      }
      // In active game, waiting room, or countdown: prompt confirmation
      setShowExitConfirm(true);
    };

    window.addEventListener("disha:battleHardwareBack", handleBattleHardwareBack);
    return () => {
      window.removeEventListener("disha:battleHardwareBack", handleBattleHardwareBack);
    };
  }, [showExitConfirm, isQuestionPickerOpen, phase, onClose]);

  // Handle Create Room
  const handleCreateRoom = () => {
    if (questionSource === "subject" && !selectedSubjectId) {
      showAppToast("Please select a subject first.", "error");
      return;
    }
    if (questionSource === "chapter" && !selectedChapterId) {
      showAppToast("Please select a chapter first.", "error");
      return;
    }
    if (questionSource === "topic" && !selectedTopicId) {
      showAppToast("Please select a topic first.", "error");
      return;
    }
    if (questionSource === "manual_pick" && selectedQuestionIds.length === 0) {
      showAppToast("Please pick at least one question.", "error");
      return;
    }
    if (questionSource === "custom_bank" && customQuestions.length === 0) {
      showAppToast("Your custom bank has no questions yet.", "error");
      return;
    }

    triggerHaptic("medium");
    playClickSound();

    const code = generateRoomCode();
    const config: BattleRoomConfig = {
      roomCode: code,
      hostId: myPlayerId,
      questionCount,
      timePerQuestionSec: timePerQuestionSec || 10,
      category: selectedCategory,
      questionSource,
      selectedSubjectId,
      selectedSubjectTitle,
      selectedChapterId,
      selectedChapterTitle,
      selectedTopicId,
      selectedTopicTitle,
      selectedQuestionIds,
      allowUnlimitedUsers: true,
      createdAt: Date.now(),
    };

    const hostPlayer: BattlePlayer = {
      id: myPlayerId,
      name: playerName.trim() || "Host",
      avatar: selectedAvatar,
      isHost: true,
      isReady: true,
      score: 0,
      streak: 0,
      correctCount: 0,
      wrongCount: 0,
      avgResponseTimeMs: 0,
    };

    setRoomConfig(config);
    setPlayers([hostPlayer]);

    // Connect to Realtime
    const manager = new RealtimeBattleManager(
      code,
      hostPlayer,
      (ev) => handleIncomingEventRef.current(ev),
      handlePresenceUpdate
    );
    manager.connect();
    managerRef.current = manager;

    // Track active room creation in battle telemetry
    try {
      trackBattleRoomCreated({
        roomCode: code,
        config,
        hostPlayer,
      });
    } catch (e) {
      console.warn("Battle room tracking error:", e);
    }

    setPhase("lobby");
  };

  // Handle Join Room with Code (Supports both P2P rooms and Scheduled Battles)
  const handleJoinRoom = async (targetCode?: string) => {
    const code = (targetCode || inputRoomCode).toUpperCase().trim();
    if (!code || code.length < 4) {
      showAppToast("Please enter a valid 6-digit room code.", "error");
      return;
    }

    // Check if code matches an active or upcoming scheduled battle first
    const localMatch = scheduledBattles.find(
      (b) => b.roomCode === code && (b.status === "scheduled" || b.status === "live")
    );
    if (localMatch) {
      await handleJoinScheduledBattleRef.current(localMatch);
      return;
    }
    try {
      const remoteMatch = await fetchScheduledBattleByRoomCode(code);
      if (remoteMatch) {
        await handleJoinScheduledBattleRef.current(remoteMatch);
        return;
      }
    } catch {
      // Proceed to P2P room join if scheduled lookup fails
    }

    triggerHaptic("medium");
    playClickSound();

    const joinerPlayer: BattlePlayer = {
      id: myPlayerId,
      name: playerName.trim() || "Player",
      avatar: selectedAvatar,
      isHost: false,
      isReady: false,
      score: 0,
      streak: 0,
      correctCount: 0,
      wrongCount: 0,
      avgResponseTimeMs: 0,
    };

    const initialConfig: BattleRoomConfig = {
      roomCode: code,
      hostId: "",
      questionCount: 30,
      timePerQuestionSec: 10,
      category: "all",
      questionSource: "curated",
      allowUnlimitedUsers: true,
      createdAt: Date.now(),
    };

    setRoomConfig(initialConfig);
    setPlayers([joinerPlayer]);

    // Connect to Realtime & announce self
    const manager = new RealtimeBattleManager(
      code,
      joinerPlayer,
      (ev) => handleIncomingEventRef.current(ev),
      handlePresenceUpdate
    );
    manager.connect();
    managerRef.current = manager;

    // Broadcast JOIN event immediately (queued if subscription in progress)
    manager.broadcastEvent("JOIN", { player: joinerPlayer });

    // Retry JOIN every 1200ms up to 5 times until roomConfig hostId is synced
    setJoinError(null);
    if (joinRetryTimerRef.current) clearInterval(joinRetryTimerRef.current);
    let attempts = 0;
    joinRetryTimerRef.current = setInterval(() => {
      attempts++;
      if (roomConfigRef.current && roomConfigRef.current.hostId) {
        setJoinError(null);
        if (joinRetryTimerRef.current) {
          clearInterval(joinRetryTimerRef.current);
          joinRetryTimerRef.current = null;
        }
        return;
      }
      if (attempts >= 6) {
        if (joinRetryTimerRef.current) {
          clearInterval(joinRetryTimerRef.current);
          joinRetryTimerRef.current = null;
        }
        setJoinError("Room not found or host disconnected. Please check the 6-digit code.");
        return;
      }
      if (managerRef.current) {
        managerRef.current.broadcastEvent("JOIN", { player: joinerPlayer });
      }
    }, 1200);

    setPhase("lobby");
  };

  // Quick Paste Code from Clipboard
  const handlePasteCode = async () => {
    try {
      if (navigator?.clipboard?.readText) {
        const text = await navigator.clipboard.readText();
        if (text) {
          const match = text.match(/[A-Za-z0-9]{4,6}/);
          if (match) {
            setInputRoomCode(match[0].toUpperCase());
            triggerHaptic("light");
            playClickSound();
          }
        }
      }
    } catch {
      // Clipboard read blocked
    }
  };

  // Add simulated AI Bot Opponent (for immediate solo testing)
  const handleAddBot = () => {
    triggerHaptic("light");
    playClickSound();

    const randomBot =
      BOT_OPPONENTS[Math.floor(Math.random() * BOT_OPPONENTS.length)];
    const botPlayer: BattlePlayer = {
      ...randomBot,
      id: "bot_" + Math.random().toString(36).substring(2, 7),
    };

    setPlayers((prev) => [...prev, botPlayer]);
  };

  // Toggle Ready State for non-host
  const handleToggleReady = () => {
    triggerHaptic("light");
    playClickSound();

    const myPlayer = players.find((p) => p.id === myPlayerId);
    const newReady = !myPlayer?.isReady;

    setPlayers((prev) =>
      prev.map((p) => (p.id === myPlayerId ? { ...p, isReady: newReady } : p))
    );

    if (managerRef.current) {
      managerRef.current.broadcastEvent("READY_TOGGLE", {
        playerId: myPlayerId,
        isReady: newReady,
      });
    }
  };

  // Update room settings (host only)
  const handleUpdateConfig = (newConfig: Partial<BattleRoomConfig>) => {
    setRoomConfig((prev) => ({ ...prev, ...newConfig }));
  };

  // Host starts game
  const handleStartGame = () => {
    triggerHaptic("medium");
    playClickSound();

    const sampledQuestions = getBattleQuestions({
      category: roomConfig.category,
      count: roomConfig.questionCount,
      questionSource: roomConfig.questionSource,
      selectedSubjectId: roomConfig.selectedSubjectId,
      selectedChapterId: roomConfig.selectedChapterId,
      selectedTopicId: roomConfig.selectedTopicId,
      selectedQuestionIds: roomConfig.selectedQuestionIds,
    });

    setQuestions(sampledQuestions);
    setCurrentQuestionIndex(0);
    setPlayers((prev) =>
      prev.map((p) => ({
        ...p,
        score: 0,
        streak: 0,
        correctCount: 0,
        wrongCount: 0,
        lastAnswer: null,
      }))
    );

    if (managerRef.current) {
      managerRef.current.broadcastEvent("START_GAME", {
        questions: sampledQuestions,
        config: roomConfig,
      });
    }

    battleStartedAtRef.current = Date.now();
    try {
      trackBattleRoomStarted(roomConfig.roomCode, playersRef.current);
    } catch {}

    setPhase("countdown");
    setCountdownNum(3);
  };

  // Countdown timer effect
  useEffect(() => {
    if (phase !== "countdown") return;

    playTickSound();
    triggerHaptic("light");

    if (countdownNum > 1) {
      const timer = setTimeout(() => {
        setCountdownNum((prev) => prev - 1);
      }, 1000);
      return () => clearTimeout(timer);
    } else {
      const timer = setTimeout(() => {
        setPhase("question_active");
        setCurrentQuestionIndex(0);
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [phase, countdownNum]);

  // Round time up handler
  const handleRoundTimeUp = useCallback(() => {
    if (isRevealingRef.current) return;
    isRevealingRef.current = true;
    setIsRevealing(true);
    triggerHaptic("warning");

    const currentIdx = currentQuestionIndexRef.current;
    const currentQ = questionsRef.current[currentIdx];
    const userSelected = selectedOptionRef.current;
    const correctIdx = Number(currentQ?.correctIndex ?? 0);

    if (userSelected !== null && Number(userSelected) === correctIdx) {
      playCorrectSound();
    } else {
      playWrongSound();
    }

    // Clear round timer interval
    if (roundTimerRef.current) {
      clearInterval(roundTimerRef.current);
      roundTimerRef.current = null;
    }

    // Clear all pending bot timers
    Object.values(botAnswerTimersRef.current).forEach((t) => clearTimeout(t));
    botAnswerTimersRef.current = {};

    // Force-resolve any bot that hasn't recorded an answer for this question yet
    const totalOpts = currentQ?.options?.length || 4;
    const timeLimitSec = roomConfigRef.current.timePerQuestionSec || 10;

    setPlayers((prev) =>
      prev.map((p) => {
        if (!p.isBot) return p;
        if (p.lastAnswer?.questionIndex === currentIdx) {
          return p; // Already answered
        }

        const botIsCorrect = Math.random() < 0.78;
        const botOption = botIsCorrect
          ? correctIdx
          : (correctIdx + 1 + Math.floor(Math.random() * Math.max(1, totalOpts - 1))) %
            totalOpts;

        const timeTakenMs = Math.floor(timeLimitSec * 1000 * 0.7);
        const { points, newStreak } = calculateRoundScore(
          botIsCorrect,
          timeTakenMs,
          timeLimitSec,
          p.streak
        );

        return {
          ...p,
          score: p.score + points,
          streak: newStreak,
          correctCount: p.correctCount + (botIsCorrect ? 1 : 0),
          wrongCount: p.wrongCount + (botIsCorrect ? 0 : 1),
          lastAnswer: {
            questionIndex: currentIdx,
            selectedOption: botOption,
            timeTakenMs,
            isCorrect: botIsCorrect,
            pointsEarned: points,
          },
        };
      })
    );

    // If host, broadcast ROUND_REVEAL so guests reveal in sync
    if (managerRef.current && (roomConfigRef.current.hostId === myPlayerId || isHost)) {
      managerRef.current.broadcastEvent("ROUND_REVEAL", {
        questionIndex: currentIdx,
        correctIndex: correctIdx,
      });
    }

    // Schedule next question or podium (4s reveal for scheduled battles to stay locked to server wall clock)
    const isScheduledMode = roomConfigRef.current.hostId === "admin_scheduled";
    const revealDelayMs = isScheduledMode ? REVEAL_WINDOW_SEC * 1000 : 3500;
    if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
    revealTimerRef.current = setTimeout(() => {
      const totalQ = questionsRef.current.length;
      if (currentIdx + 1 < totalQ) {
        const nextIdx = currentIdx + 1;
        setCurrentQuestionIndex(nextIdx);
        // If host, broadcast NEXT_QUESTION to all guests
        if (managerRef.current && (roomConfigRef.current.hostId === myPlayerId || isHost)) {
          managerRef.current.broadcastEvent("NEXT_QUESTION", {
            questionIndex: nextIdx,
          });
        }
      } else {
        const currentPlayers = playersRef.current;
        const sorted = [...currentPlayers].sort((a, b) => b.score - a.score);
        const winner = sorted[0] || currentPlayers[0];
        if (winner && roomConfigRef.current.roomCode) {
          try {
            trackBattleRoomEnded(roomConfigRef.current.roomCode, currentPlayers, winner, totalQ);
          } catch {}
        }
        setPhase("podium");
      }
    }, revealDelayMs);
  }, [myPlayerId, isHost]);

  // Keep ref up to date so incoming events can call it without re-renders
  handleRoundTimeUpRef.current = handleRoundTimeUp;

  // Round progression and timer effect
  useEffect(() => {
    if (phase !== "question_active") return;

    // Reset round state cleanly
    selectedOptionRef.current = null;
    setSelectedOption(null);
    hasLockedAnswerRef.current = false;
    setHasLockedAnswer(false);
    isRevealingRef.current = false;
    setIsRevealing(false);
    const initialSec =
      initialTimeRemainingSecRef.current !== null
        ? initialTimeRemainingSecRef.current
        : roomConfig.timePerQuestionSec || 10;
    initialTimeRemainingSecRef.current = null;
    setTimeRemainingSec(initialSec);
    roundStartTimeRef.current = Date.now() - ((roomConfig.timePerQuestionSec || 10) - initialSec) * 1000;

    // Send heartbeat to live battle monitor
    try {
      trackBattleRoomHeartbeat(roomConfig.roomCode, playersRef.current);
    } catch {}

    // Start round countdown clock
    if (roundTimerRef.current) clearInterval(roundTimerRef.current);

    roundTimerRef.current = setInterval(() => {
      setTimeRemainingSec((prev) => {
        if (prev <= 4 && prev > 1) {
          playTickSound();
          triggerHaptic("light");
        }
        if (prev <= 1) {
          if (roundTimerRef.current) {
            clearInterval(roundTimerRef.current);
            roundTimerRef.current = null;
          }
          handleRoundTimeUpRef.current();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    // Clear any previous bot timers
    Object.values(botAnswerTimersRef.current).forEach((t) => clearTimeout(t));
    botAnswerTimersRef.current = {};

    // Simulate AI Bot answers for all bot players in match
    const currentIdx = currentQuestionIndex;
    const currentQ = questions[currentIdx];
    const correctIdx = Number(currentQ?.correctIndex ?? 0);
    const totalOpts = currentQ?.options?.length || 4;
    const timeLimitSec = roomConfig.timePerQuestionSec || 10;

    const botPlayers = playersRef.current.filter((p) => p.isBot);

    botPlayers.forEach((botPlayer, botIdx) => {
      const minDelay = Math.max(900, Math.floor(timeLimitSec * 1000 * 0.20));
      const maxDelay = Math.min(
        timeLimitSec * 1000 - 1200,
        Math.floor(timeLimitSec * 1000 * 0.65)
      );
      const span = Math.max(600, maxDelay - minDelay);
      const botDelay = Math.min(
        maxDelay,
        minDelay + Math.floor(Math.random() * span) + (botIdx * 300) % 700
      );

      const botIsCorrect = Math.random() < 0.78;
      const botOption = botIsCorrect
        ? correctIdx
        : (correctIdx + 1 + Math.floor(Math.random() * Math.max(1, totalOpts - 1))) %
          totalOpts;

      botAnswerTimersRef.current[botPlayer.id] = setTimeout(() => {
        const { points, newStreak } = calculateRoundScore(
          botIsCorrect,
          botDelay,
          timeLimitSec,
          botPlayer.streak
        );

        setPlayers((prev) =>
          prev.map((p) =>
            p.id === botPlayer.id
              ? {
                  ...p,
                  score: p.score + points,
                  streak: newStreak,
                  correctCount: p.correctCount + (botIsCorrect ? 1 : 0),
                  wrongCount: p.wrongCount + (botIsCorrect ? 0 : 1),
                  lastAnswer: {
                    questionIndex: currentIdx,
                    selectedOption: botOption,
                    timeTakenMs: botDelay,
                    isCorrect: botIsCorrect,
                    pointsEarned: points,
                  },
                }
              : p
          )
        );
      }, botDelay);
    });

    return () => {
      if (roundTimerRef.current) {
        clearInterval(roundTimerRef.current);
        roundTimerRef.current = null;
      }
      Object.values(botAnswerTimersRef.current).forEach((t) => clearTimeout(t));
      botAnswerTimersRef.current = {};
    };
  }, [phase, currentQuestionIndex, roomConfig.timePerQuestionSec]);

  // Pure effect: conclude round early when all players have answered (disabled in scheduled mode to preserve wall-clock sync)
  useEffect(() => {
    if (
      phase !== "question_active" ||
      isRevealingRef.current ||
      roomConfigRef.current.hostId === "admin_scheduled"
    ) {
      return;
    }
    if (players.length <= 1) return;
    const allAnswered = players.every((p) => p.lastAnswer?.questionIndex === currentQuestionIndex);
    if (!allAnswered) return;

    if (roundTimerRef.current) {
      clearInterval(roundTimerRef.current);
      roundTimerRef.current = null;
    }
    const timer = setTimeout(() => handleRoundTimeUpRef.current(), 500);
    return () => clearTimeout(timer);
  }, [players, phase, currentQuestionIndex]);

  // Safety guard: if question index goes out of bounds during active phase, move to podium
  useEffect(() => {
    if (phase === "question_active" && questions.length > 0 && currentQuestionIndex >= questions.length) {
      setPhase("podium");
    }
  }, [phase, currentQuestionIndex, questions.length]);

  // Option selection by local player
  const handleSelectOption = (idx: number) => {
    if (hasLockedAnswerRef.current || isRevealingRef.current) return;

    hasLockedAnswerRef.current = true;
    setHasLockedAnswer(true);
    selectedOptionRef.current = idx;
    setSelectedOption(idx);

    const timeTakenMs = Date.now() - roundStartTimeRef.current;
    const currentIdx = currentQuestionIndexRef.current;
    const currentQ = questionsRef.current[currentIdx];
    const correctIdx = Number(currentQ?.correctIndex ?? 0);
    const isCorrect = Number(idx) === correctIdx;

    const myPlayer = playersRef.current.find((p) => p.id === myPlayerId);
    const { points, newStreak } = calculateRoundScore(
      isCorrect,
      timeTakenMs,
      roomConfigRef.current.timePerQuestionSec || 10,
      myPlayer?.streak || 0
    );

    if (isCorrect) {
      triggerHaptic("success");
      playClickSound();
    } else {
      triggerHaptic("light");
      playClickSound();
    }

    // Update self score locally (early round completion handled by pure useEffect)
    setPlayers((prev) =>
      prev.map((p) =>
        p.id === myPlayerId
          ? {
              ...p,
              score: p.score + points,
              streak: newStreak,
              correctCount: p.correctCount + (isCorrect ? 1 : 0),
              wrongCount: p.wrongCount + (isCorrect ? 0 : 1),
              lastAnswer: {
                questionIndex: currentIdx,
                selectedOption: idx,
                timeTakenMs,
                isCorrect,
                pointsEarned: points,
              },
            }
          : p
      )
    );

    // Broadcast answer to room
    if (managerRef.current) {
      managerRef.current.broadcastEvent("ANSWER_SUBMIT", {
        playerId: myPlayerId,
        optionIndex: idx,
        pointsEarned: points,
        isCorrect,
        streak: newStreak,
      });
    }
  };

  // Send Floating Emoji reaction
  const handleSendEmoji = (emoji: string) => {
    const newEmoji: FloatingEmoji = {
      id: Math.random().toString(),
      emoji,
      fromPlayerName: playerName,
      timestamp: Date.now(),
      xPercent: 15 + Math.random() * 70,
    };
    setFloatingEmojis((prev) => [...prev, newEmoji]);
    setTimeout(() => {
      setFloatingEmojis((prev) => prev.filter((e) => e.id !== newEmoji.id));
    }, 2500);

    if (managerRef.current) {
      managerRef.current.broadcastEvent("REACTION", {
        emoji,
        fromPlayerName: playerName,
      });
    }
  };

  // Rematch action from Podium
  const handleRematch = () => {
    triggerHaptic("medium");
    playClickSound();

    const newQuestions = getBattleQuestions({
      category: roomConfig.category,
      count: roomConfig.questionCount,
      questionSource: roomConfig.questionSource,
      selectedSubjectId: roomConfig.selectedSubjectId,
      selectedChapterId: roomConfig.selectedChapterId,
      selectedTopicId: roomConfig.selectedTopicId,
      selectedQuestionIds: roomConfig.selectedQuestionIds,
    });

    setQuestions(newQuestions);
    setCurrentQuestionIndex(0);
    selectedOptionRef.current = null;
    setSelectedOption(null);
    hasLockedAnswerRef.current = false;
    setHasLockedAnswer(false);
    isRevealingRef.current = false;
    setIsRevealing(false);
    setPlayers((prev) =>
      prev.map((p) => ({
        ...p,
        score: 0,
        streak: 0,
        correctCount: 0,
        wrongCount: 0,
        lastAnswer: null,
      }))
    );

    if (managerRef.current) {
      managerRef.current.broadcastEvent("REMATCH", {
        questions: newQuestions,
      });
    }

    setPhase("countdown");
    setCountdownNum(3);
  };

  // Join a Scheduled / Admin Live Battle (supports auto-start, authoritative question sync & late join!)
  const handleJoinScheduledBattle = useCallback(
    async (battle: ScheduledBattle) => {
      const initialPos = computeScheduledBattlePosition(battle, Date.now());
      if (initialPos.phase === "ended") {
        setWaitingScheduledId(null);
        showAppToast("This scheduled battle has already ended.", "info");
        return;
      }
      if (initialPos.phase === "upcoming") {
        setWaitingScheduledId(battle.id);
        showAppToast(`Auto-join armed! Battle will start in ${initialPos.startsInSec}s.`, "success");
        return;
      }
      if (!battle.allowLateJoin && initialPos.elapsedSec > 15) {
        setWaitingScheduledId(null);
        showAppToast("Late join is disabled for this battle.", "error");
        return;
      }

      if (joiningScheduledRef.current) return;
      joiningScheduledRef.current = true;

      try {
        let resolvedBattle = battle;

        // If questions were masked before start time, fetch authoritative server questions now
        if (!Array.isArray(resolvedBattle.questions) || resolvedBattle.questions.length === 0) {
          if (Date.now() - lastScheduledFetchRetryRef.current < 1500) {
            return;
          }
          lastScheduledFetchRetryRef.current = Date.now();
          const freshList = await fetchScheduledBattles();
          setScheduledBattles(freshList.filter((b) => b.status === "scheduled" || b.status === "live"));
          const freshMatch = freshList.find((b) => b.id === battle.id);
          if (freshMatch) {
            resolvedBattle = freshMatch;
          }
        }

        const pos = computeScheduledBattlePosition(resolvedBattle, Date.now());
        if (pos.phase === "ended") {
          setWaitingScheduledId(null);
          showAppToast("This scheduled battle has already ended.", "info");
          return;
        }
        if (pos.phase === "upcoming") {
          return;
        }
        if (!resolvedBattle.allowLateJoin && pos.elapsedSec > 15) {
          setWaitingScheduledId(null);
          showAppToast("Late join is disabled for this battle.", "error");
          return;
        }

        const hasAuthoritativeQuestions =
          Array.isArray(resolvedBattle.questions) && resolvedBattle.questions.length > 0;
        if (!hasAuthoritativeQuestions && !resolvedBattle.id.startsWith("sb_")) {
          if (waitingScheduledId !== resolvedBattle.id) {
            setWaitingScheduledId(resolvedBattle.id);
            showAppToast("Syncing official battle questions, starting shortly...", "info");
          }
          return;
        }

        triggerHaptic("medium");
        playClickSound();
        setWaitingScheduledId(null);

        const battleQuestions = hasAuthoritativeQuestions
          ? resolvedBattle.questions
          : getBattleQuestions({
              category: resolvedBattle.category,
              count: resolvedBattle.questionCount,
              questionSource: resolvedBattle.questionSource,
              selectedSubjectId: resolvedBattle.subjectId,
              selectedChapterId: resolvedBattle.chapterId,
              selectedTopicId: resolvedBattle.topicId,
            });

        const config: BattleRoomConfig = {
          roomCode: resolvedBattle.roomCode,
          hostId: "admin_scheduled",
          questionCount: battleQuestions.length,
          timePerQuestionSec: resolvedBattle.timePerQuestionSec || 10,
          category: resolvedBattle.category,
          questionSource: resolvedBattle.questionSource,
          selectedSubjectId: resolvedBattle.subjectId,
          selectedChapterId: resolvedBattle.chapterId,
          selectedTopicId: resolvedBattle.topicId,
          allowUnlimitedUsers: true,
          createdAt: Date.parse(resolvedBattle.scheduledAt) || Date.now(),
        };

        const mePlayer: BattlePlayer = {
          id: myPlayerId,
          name: playerName.trim() || "Player",
          avatar: selectedAvatar,
          isHost: false,
          isReady: true,
          score: 0,
          streak: 0,
          correctCount: 0,
          wrongCount: 0,
          avgResponseTimeMs: 0,
        };

        setRoomConfig(config);
        roomConfigRef.current = config;
        setQuestions(battleQuestions);
        questionsRef.current = battleQuestions;
        setPlayers([mePlayer]);

        if (managerRef.current) {
          managerRef.current.disconnect();
        }
        const manager = new RealtimeBattleManager(
          resolvedBattle.roomCode,
          mePlayer,
          (ev) => handleIncomingEventRef.current(ev),
          handlePresenceUpdate
        );
        manager.connect();
        managerRef.current = manager;
        manager.broadcastEvent("JOIN", { player: mePlayer });

        const targetIdx = Math.min(battleQuestions.length - 1, Math.max(0, pos.currentQuestionIndex));
        setCurrentQuestionIndex(targetIdx);
        currentQuestionIndexRef.current = targetIdx;
        initialTimeRemainingSecRef.current = pos.isInRevealWindow
          ? 1
          : Math.max(2, pos.timeRemainingSec);
        battleStartedAtRef.current =
          Date.parse(resolvedBattle.startedAt || resolvedBattle.scheduledAt) || Date.now();
        setPhase("question_active");
      } finally {
        joiningScheduledRef.current = false;
      }
    },
    [myPlayerId, playerName, selectedAvatar, waitingScheduledId, handlePresenceUpdate]
  );

  handleJoinScheduledBattleRef.current = handleJoinScheduledBattle;

  // Load scheduled battles + subscribe to Realtime + 1s countdown & auto-start
  useEffect(() => {
    if (!isOpen || phase !== "initial") return;
    let mounted = true;
    const refresh = () => {
      fetchScheduledBattles()
        .then((list) => {
          if (mounted) setScheduledBattles(list.filter((b) => b.status === "scheduled" || b.status === "live"));
        })
        .catch(() => {});
    };
    refresh();
    const unsub = subscribeToScheduledBattles(refresh);
    const tickTimer = setInterval(() => setNowTick(Date.now()), 1000);
    const pollTimer = setInterval(refresh, 15000);
    return () => {
      mounted = false;
      unsub();
      clearInterval(tickTimer);
      clearInterval(pollTimer);
    };
  }, [isOpen, phase]);

  // Auto-start when an armed upcoming scheduled battle reaches scheduledAt
  useEffect(() => {
    if (!waitingScheduledId || phase !== "initial") return;
    const target = scheduledBattles.find((b) => b.id === waitingScheduledId);
    if (!target) return;
    const pos = computeScheduledBattlePosition(target, nowTick);
    if (pos.phase === "live") {
      handleJoinScheduledBattle(target);
    }
  }, [waitingScheduledId, scheduledBattles, nowTick, phase, handleJoinScheduledBattle]);

  // Leave room safely
  const handleLeaveRoom = () => {
    if (managerRef.current) {
      managerRef.current.broadcastEvent("PLAYER_LEAVE", {
        playerId: myPlayerId,
      });
      managerRef.current.disconnect();
      managerRef.current = null;
    }
    setPhase("initial");
    setShowExitConfirm(false);
  };

  const customQuestions = useMemo(() => getUserCustomQuestionsList(), []);
  const availableSubjects = useMemo(() => getAvailableSubjectsList(), []);
  const availableChapters = useMemo(
    () => getAvailableChaptersList(selectedSubjectId),
    [selectedSubjectId]
  );
  const availableTopics = useMemo(
    () => getAvailableTopicsList(selectedChapterId),
    [selectedChapterId]
  );

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4">
      {/* Floating Emojis Canvas Overlay */}
      <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
        {floatingEmojis.map((e) => (
          <div
            key={e.id}
            className="absolute bottom-16 flex items-center gap-1.5 text-3xl drop-shadow-lg"
            style={{
              left: `${e.xPercent ?? 50}%`,
              transform: "translateX(-50%)",
              animation: "floatUp 2.4s ease-out forwards",
            }}
          >
            <span>{e.emoji}</span>
            <span className="text-xs font-bold text-white bg-black/60 px-2 py-0.5 rounded-full">
              {e.fromPlayerName}
            </span>
          </div>
        ))}
      </div>

      <style>{`
        @keyframes floatUp {
          0% { transform: translate(-50%, 0) scale(0.8); opacity: 1; }
          100% { transform: translate(-50%, -350px) scale(1.3); opacity: 0; }
        }
      `}</style>

      {/* Main Container */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Live Quiz Battle"
        className="relative w-full max-w-lg h-full sm:h-[90vh] sm:max-h-[760px] bg-[var(--disha-bg-surface)] sm:rounded-[20px] shadow-pop flex flex-col overflow-hidden border border-slate-200/70 dark:border-ink-600"
      >
        {/* Phase: Initial Screen (Create or Join) */}
        {phase === "initial" && (
          <div className="flex flex-col h-full overflow-y-auto">
            {/* Minimal Header */}
            <div className="bg-[var(--disha-bg-surface)] p-5 sm:p-6 pt-[max(1.5rem,env(safe-area-inset-top))] text-center relative border-b border-slate-200/70 dark:border-ink-600">
              <motion.button
                type="button"
                whileTap={{ scale: 0.92 }}
                transition={pressSpring}
                onClick={onClose}
                className="absolute top-[max(1rem,env(safe-area-inset-top))] right-4 z-10 w-11 h-11 flex items-center justify-center rounded-full text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-ink-700 transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple/50"
                title="Close"
                aria-label="Close live battle"
              >
                <X className="w-5 h-5" />
              </motion.button>

              <motion.div
                variants={popIn}
                initial="hidden"
                animate="show"
                className="inline-flex items-center justify-center p-3 rounded-2xl bg-disha-purple/10 dark:bg-disha-purple/25 text-disha-purple dark:text-disha-purple-light mb-3"
              >
                <Swords className="w-6 h-6" aria-hidden="true" />
              </motion.div>

              <div className="flex flex-wrap items-center justify-center gap-1.5">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-disha-purple-deep text-white text-xs font-bold tracking-wide">
                  Live Arena
                </span>
              </div>

              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 mt-3">
                Live Quiz Battle
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 max-w-xs mx-auto mt-1 leading-relaxed">
                Fast-paced real-time competition • Speed + accuracy scoring
              </p>
            </div>

            {/* Profile Avatar & Name Card (Avatar picker collapsed by default) */}
            <motion.div
              variants={fadeUp}
              initial="hidden"
              animate="show"
              className="p-4 bg-[var(--disha-bg-surface)] border-b border-slate-200 dark:border-ink-600 space-y-3"
            >
              <div className="flex items-center gap-3">
                <BattleAvatar
                  avatar={selectedAvatar}
                  name={playerName}
                  size="lg"
                  showBadge
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="battle-player-name" className="text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1">
                      <User className="w-3.5 h-3.5 text-disha-purple dark:text-disha-purple-light" aria-hidden="true" />
                      <span>Player Name</span>
                    </label>
                    <span className="text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                      {playerName.length}/20
                    </span>
                  </div>
                  <input
                    id="battle-player-name"
                    type="text"
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    maxLength={20}
                    placeholder="Enter your name..."
                    className="w-full text-sm font-bold text-slate-800 dark:text-slate-50 bg-slate-50 dark:bg-ink-700 border border-slate-200 dark:border-ink-600 rounded-xl px-3.5 py-2 focus:outline-none focus:ring-2 focus:ring-disha-purple transition-ui"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Battle Avatar
                </span>
                <button
                  type="button"
                  aria-expanded={showAvatarPicker}
                  onClick={() => {
                    triggerHaptic("light");
                    setShowAvatarPicker((prev) => !prev);
                  }}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-100 dark:bg-ink-700 hover:bg-disha-purple/10 text-xs font-bold text-disha-purple dark:text-disha-purple-light transition-ui cursor-pointer"
                >
                  {showAvatarPicker ? "Hide Avatars" : "Change Avatar"}
                </button>
              </div>

              {/* Collapsible Anime Character Selector Strip */}
              {showAvatarPicker && (
                <div>
                  <div className="text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5 flex items-center justify-between">
                    <span>Choose Avatar:</span>
                    <span className="text-xs text-disha-purple dark:text-disha-purple-light font-bold">16 Characters</span>
                  </div>
                  <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                    {ANIME_CHARACTERS.map((char) => {
                      const isSelected = selectedAvatar === char.avatarUrl;
                      return (
                        <button
                          key={char.id}
                          type="button"
                          onClick={() => {
                            triggerHaptic("light");
                            setSelectedAvatar(char.avatarUrl);
                          }}
                          className={`flex-shrink-0 flex flex-col items-center p-2 min-w-[68px] min-h-[44px] rounded-2xl border transition-ui cursor-pointer ${
                            isSelected
                              ? "bg-disha-purple/10 dark:bg-disha-purple/25 border-disha-purple dark:border-disha-purple-light ring-2 ring-disha-purple/20"
                              : "bg-slate-50 dark:bg-ink-700 hover:bg-slate-100 dark:hover:bg-ink-600 border-slate-200 dark:border-ink-600"
                          }`}
                        >
                          <BattleAvatar
                            avatar={char.avatarUrl}
                            name={char.name}
                            size="md"
                          />
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-200 mt-1 max-w-[60px] truncate text-center">
                            {char.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </motion.div>

            {/* Mode Switch: Host Room vs Join Room */}
            <div className="p-4 flex-1 space-y-4">
              {/* Scheduled & Live Admin Battles (Auto-start + Mid-battle Late Join) */}
              {scheduledBattles.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-xs font-semibold uppercase tracking-wider text-disha-purple dark:text-disha-purple-light flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Scheduled &amp; Live Battles</span>
                    </span>
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-400">Late Join Supported</span>
                  </div>
                  <div className="space-y-2">
                    {scheduledBattles.map((sb, sbIdx) => {
                      const pos = computeScheduledBattlePosition(sb, nowTick);
                      if (pos.phase === "ended") return null;
                      const isLiveNow = pos.phase === "live";
                      const isArmed = waitingScheduledId === sb.id;
                      const mins = Math.floor(pos.startsInSec / 60);
                      const secs = pos.startsInSec % 60;
                      const countdownLabel = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;

                      return (
                        <motion.div
                          key={sb.id}
                          initial={{ opacity: 0, y: 12 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.28, delay: Math.min(sbIdx, 6) * 0.05, ease: [0.22, 1, 0.36, 1] }}
                          className={`p-3.5 rounded-[20px] border shadow-xs flex items-center justify-between gap-3 ${
                            isLiveNow
                              ? "bg-emerald-50/90 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-700/60"
                              : "bg-[var(--disha-bg-surface)] border-slate-200 dark:border-ink-600"
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {isLiveNow ? (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-700 text-white text-xs font-semibold uppercase flex items-center gap-1">
                                  <span className="w-1.5 h-1.5 rounded-full bg-white" aria-hidden="true" />
                                  LIVE • Q{pos.currentQuestionIndex + 1}/{sb.questionCount}
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 text-xs font-semibold font-mono">
                                  Starts in {countdownLabel}
                                </span>
                              )}
                              <span className="text-xs font-mono text-slate-600 dark:text-slate-400">#{sb.roomCode}</span>
                            </div>
                            <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate mt-1">
                              {sb.title}
                            </p>
                            <p className="text-xs text-slate-600 dark:text-slate-400">
                              {sb.questionCount} Qs • {sb.timePerQuestionSec}s/Q
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleJoinScheduledBattle(sb)}
                            className={`min-h-11 px-4 py-2 rounded-xl text-xs font-semibold shrink-0 cursor-pointer transition-ui active:scale-95 ${
                              isLiveNow
                                ? "bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
                                : isArmed
                                  ? "bg-amber-500 text-slate-950"
                                  : "bg-disha-purple hover:bg-[#5E35C5] text-white"
                            }`}
                          >
                            {isLiveNow ? "Join Now" : isArmed ? "Auto-Join ON" : "Auto-Join"}
                          </button>
                        </motion.div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex bg-slate-100 dark:bg-ink-700 p-1.5 rounded-[22px] border border-slate-200 dark:border-ink-600 shadow-inner" role="tablist" aria-label="Battle mode">
                <motion.button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "create"}
                  whileTap={{ scale: 0.97 }}
                  transition={pressSpring}
                  onClick={() => {
                    triggerHaptic("light");
                    setActiveTab("create");
                  }}
                  className={`flex-1 min-h-12 py-2.5 rounded-2xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple/50 ${
                    activeTab === "create"
                      ? "bg-disha-purple text-white"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <Swords className={`w-4 h-4 ${activeTab === "create" ? "text-amber-300" : "text-disha-purple dark:text-disha-purple-light"}`} />
                  <span>Host Room</span>
                </motion.button>
                <motion.button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "join"}
                  whileTap={{ scale: 0.97 }}
                  transition={pressSpring}
                  onClick={() => {
                    triggerHaptic("light");
                    setActiveTab("join");
                  }}
                  className={`flex-1 min-h-12 py-2.5 rounded-2xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple/50 ${
                    activeTab === "join"
                      ? "bg-disha-purple text-white"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <Users className={`w-4 h-4 ${activeTab === "join" ? "text-amber-300" : "text-disha-purple dark:text-disha-purple-light"}`} />
                  <span>Join Room</span>
                </motion.button>
              </div>

              {activeTab === "create" ? (
                <motion.div
                  key="create-tab"
                  variants={fadeUp}
                  initial="hidden"
                  animate="show"
                  className="space-y-4"
                >
                  {/* Question Source Selection */}
                  <div>
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-200 mb-2 flex items-center justify-between">
                      <span>Question Source</span>
                      <span className="text-xs text-slate-600 dark:text-slate-400 font-semibold">
                        {questionSource === "curated" && "Curated GK Pool"}
                        {questionSource === "subject" && "Subject-Wise"}
                        {questionSource === "chapter" && "Chapter-Wise"}
                        {questionSource === "topic" && "Topic-Wise"}
                        {questionSource === "manual_pick" && "Hand-Picked"}
                        {questionSource === "custom_bank" && "Custom Bank"}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => setQuestionSource("curated")}
                        className={`min-h-[44px] p-2.5 rounded-xl text-left border transition-ui text-xs cursor-pointer ${
                          questionSource === "curated"
                            ? "bg-disha-purple/10 dark:bg-disha-purple/25 border-disha-purple dark:border-disha-purple-light text-disha-purple dark:text-disha-purple-light font-bold shadow-xs"
                            : "bg-white dark:bg-ink-800 border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-ink-700"
                        }`}
                      >
                        <span className="block font-bold">Curated GK</span>
                        <span className="text-xs text-slate-600 dark:text-slate-400 block truncate">High-Yield</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setQuestionSource("subject")}
                        className={`min-h-[44px] p-2.5 rounded-xl text-left border transition-ui text-xs cursor-pointer ${
                          questionSource === "subject"
                            ? "bg-disha-purple/10 dark:bg-disha-purple/25 border-disha-purple dark:border-disha-purple-light text-disha-purple dark:text-disha-purple-light font-bold shadow-xs"
                            : "bg-white dark:bg-ink-800 border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-ink-700"
                        }`}
                      >
                        <span className="block font-bold">By Subject</span>
                        <span className="text-xs text-slate-600 dark:text-slate-400 block truncate">Subject</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setQuestionSource("chapter")}
                        className={`min-h-[44px] p-2.5 rounded-xl text-left border transition-ui text-xs cursor-pointer ${
                          questionSource === "chapter"
                            ? "bg-disha-purple/10 dark:bg-disha-purple/25 border-disha-purple dark:border-disha-purple-light text-disha-purple dark:text-disha-purple-light font-bold shadow-xs"
                            : "bg-white dark:bg-ink-800 border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-ink-700"
                        }`}
                      >
                        <span className="block font-bold">By Chapter</span>
                        <span className="text-xs text-slate-600 dark:text-slate-400 block truncate">Chapter</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setQuestionSource("topic")}
                        className={`min-h-[44px] p-2.5 rounded-xl text-left border transition-ui text-xs cursor-pointer ${
                          questionSource === "topic"
                            ? "bg-disha-purple/10 dark:bg-disha-purple/25 border-disha-purple dark:border-disha-purple-light text-disha-purple dark:text-disha-purple-light font-bold shadow-xs"
                            : "bg-white dark:bg-ink-800 border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-ink-700"
                        }`}
                      >
                        <span className="block font-bold">By Topic</span>
                        <span className="text-xs text-slate-600 dark:text-slate-400 block truncate">Topic</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setQuestionSource("manual_pick");
                          setIsQuestionPickerOpen(true);
                        }}
                        className={`min-h-[44px] p-2.5 rounded-xl text-left border transition-ui text-xs cursor-pointer ${
                          questionSource === "manual_pick"
                            ? "bg-disha-purple/10 dark:bg-disha-purple/25 border-disha-purple dark:border-disha-purple-light text-disha-purple dark:text-disha-purple-light font-bold shadow-xs"
                            : "bg-white dark:bg-ink-800 border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-ink-700"
                        }`}
                      >
                        <span className="block font-bold">Hand-Pick</span>
                        <span className="text-xs text-slate-600 dark:text-slate-400 block truncate">
                          {selectedQuestionIds.length > 0 ? `${selectedQuestionIds.length} Picked` : "Select"}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setQuestionSource("custom_bank")}
                        className={`min-h-[44px] p-2.5 rounded-xl text-left border transition-ui text-xs cursor-pointer ${
                          questionSource === "custom_bank"
                            ? "bg-disha-purple/10 dark:bg-disha-purple/25 border-disha-purple dark:border-disha-purple-light text-disha-purple dark:text-disha-purple-light font-bold shadow-xs"
                            : "bg-white dark:bg-ink-800 border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-ink-700"
                        }`}
                      >
                        <span className="block font-bold">Custom Bank</span>
                        <span className="text-xs text-slate-600 dark:text-slate-400 block truncate">
                          {customQuestions.length} Qs
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Sub-selector for Subject */}
                  {questionSource === "subject" && (
                    <div className="bg-[var(--disha-bg-subtle)] p-3 rounded-xl">
                      <label htmlFor="battle-subject-select" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Select Subject
                      </label>
                      <select
                        id="battle-subject-select"
                        value={selectedSubjectId}
                        onChange={(e) => {
                          const s = availableSubjects.find((x) => x.id === e.target.value);
                          setSelectedSubjectId(e.target.value);
                          setSelectedSubjectTitle(s?.title || "");
                        }}
                        className="w-full text-xs font-semibold bg-white dark:bg-ink-700 border border-slate-200 dark:border-ink-600 rounded-xl p-2.5 text-slate-800 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-disha-purple"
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

                  {/* Sub-selector for Chapter */}
                  {questionSource === "chapter" && (
                    <div className="bg-[var(--disha-bg-subtle)] p-3 rounded-xl">
                      <label htmlFor="battle-chapter-select" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Select Chapter
                      </label>
                      <select
                        id="battle-chapter-select"
                        value={selectedChapterId}
                        onChange={(e) => {
                          const ch = availableChapters.find((c) => c.id === e.target.value);
                          setSelectedChapterId(e.target.value);
                          setSelectedChapterTitle(ch?.title || "");
                        }}
                        className="w-full text-xs font-semibold bg-white dark:bg-ink-700 border border-slate-200 dark:border-ink-600 rounded-xl p-2.5 text-slate-800 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-disha-purple"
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

                  {/* Sub-selector for Topic */}
                  {questionSource === "topic" && (
                    <div className="bg-[var(--disha-bg-subtle)] p-3 rounded-xl space-y-2.5">
                      <div>
                        <label htmlFor="battle-topic-chapter-select" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                          1. Filter by Chapter
                        </label>
                        <select
                          id="battle-topic-chapter-select"
                          value={selectedChapterId}
                          onChange={(e) => {
                            const ch = availableChapters.find((c) => c.id === e.target.value);
                            setSelectedChapterId(e.target.value);
                            setSelectedChapterTitle(ch?.title || "");
                            setSelectedTopicId("");
                            setSelectedTopicTitle("");
                          }}
                          className="w-full text-xs font-semibold bg-white dark:bg-ink-700 border border-slate-200 dark:border-ink-600 rounded-xl p-2 text-slate-800 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-disha-purple"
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
                        <label htmlFor="battle-topic-select" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                          2. Select Topic
                        </label>
                        <select
                          id="battle-topic-select"
                          value={selectedTopicId}
                          onChange={(e) => {
                            const top = availableTopics.find((t) => t.id === e.target.value);
                            setSelectedTopicId(e.target.value);
                            setSelectedTopicTitle(top?.title || "");
                          }}
                          className="w-full text-xs font-semibold bg-white dark:bg-ink-700 border border-slate-200 dark:border-ink-600 rounded-xl p-2 text-slate-800 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-disha-purple"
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

                  {/* Category Selector if curated */}
                  {questionSource === "curated" && (
                    <div className="bg-[var(--disha-bg-subtle)] p-3 rounded-xl">
                      <label htmlFor="battle-category-select" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                        Category
                      </label>
                      <select
                        id="battle-category-select"
                        value={selectedCategory}
                        onChange={(e) =>
                          setSelectedCategory(e.target.value as BattleCategory)
                        }
                        className="w-full text-sm font-semibold bg-white dark:bg-ink-700 border border-slate-200 dark:border-ink-600 rounded-xl px-3 py-2 text-slate-800 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-disha-purple"
                      >
                        <option value="all">All Subjects (Mixed GK)</option>
                        <option value="history">Rajasthan History</option>
                        <option value="geography">Rajasthan Geography</option>
                        <option value="culture">Art & Culture</option>
                        <option value="polity">Polity & Administration</option>
                        <option value="economy">Economy & Schemes</option>
                      </select>
                    </div>
                  )}

                  {/* Time per Question: 5s, 10s, 15s */}
                  <div className="bg-[var(--disha-bg-subtle)] p-3 rounded-xl">
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5 flex items-center justify-between">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-disha-purple dark:text-disha-purple-light" aria-hidden="true" />
                        <span>Time per Question</span>
                      </span>
                      <span className="text-xs text-slate-600 dark:text-slate-400 font-bold">
                        {timePerQuestionSec} seconds
                      </span>
                    </div>
                    <div className="flex gap-2">
                      {[5, 10, 15].map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => {
                            triggerHaptic("light");
                            setTimePerQuestionSec(sec);
                          }}
                          className={`flex-1 min-h-11 py-2 text-xs font-bold rounded-xl border transition-ui cursor-pointer ${
                            timePerQuestionSec === sec
                              ? "bg-disha-purple text-white border-disha-purple shadow-xs"
                              : "bg-white dark:bg-ink-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-ink-600 hover:bg-slate-100 dark:hover:bg-ink-600"
                          }`}
                        >
                          {sec}s {sec === 10 && "⚡"}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Total Questions: 30, 50, 60, or Customize */}
                  <div className="bg-[var(--disha-bg-subtle)] p-3 rounded-xl">
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5 flex items-center justify-between">
                      <span>Total Questions</span>
                      <span className="text-xs font-bold text-disha-purple dark:text-disha-purple-light">
                        {questionCount} Questions
                      </span>
                    </div>
                    <div className="space-y-2">
                      <div className="grid grid-cols-4 gap-2">
                        {[30, 50, 60].map((cnt) => (
                          <button
                            key={cnt}
                            type="button"
                            onClick={() => {
                              triggerHaptic("light");
                              setIsCustomCountMode(false);
                              setQuestionCount(cnt);
                            }}
                            className={`min-h-11 py-2 text-xs font-bold rounded-xl border transition-ui cursor-pointer ${
                              !isCustomCountMode && questionCount === cnt
                                ? "bg-disha-purple text-white border-disha-purple shadow-xs"
                                : "bg-white dark:bg-ink-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-ink-600 hover:bg-slate-100 dark:hover:bg-ink-600"
                            }`}
                          >
                            {cnt}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic("light");
                            setIsCustomCountMode(true);
                          }}
                          className={`min-h-11 py-2 text-xs font-bold rounded-xl border transition-ui cursor-pointer ${
                            isCustomCountMode
                              ? "bg-disha-purple text-white border-disha-purple shadow-xs"
                              : "bg-white dark:bg-ink-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-ink-600 hover:bg-slate-100 dark:hover:bg-ink-600"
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
                            aria-label="Custom question count"
                            value={customCountInput}
                            onChange={(e) => {
                              const val = e.target.value;
                              setCustomCountInput(val);
                              const num = parseInt(val, 10);
                              if (!isNaN(num) && num >= 5 && num <= 100) {
                                setQuestionCount(num);
                              }
                            }}
                            placeholder="e.g. 40"
                            className="flex-1 px-3 py-2 text-xs font-bold bg-white dark:bg-ink-700 border border-slate-300 dark:border-ink-600 rounded-xl text-slate-800 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-disha-purple"
                          />
                          <span className="text-xs text-slate-600 dark:text-slate-400 font-medium">questions</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Create Room CTA Button */}
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    transition={pressSpring}
                    onClick={handleCreateRoom}
                    className="w-full min-h-[56px] mt-2 flex items-center justify-center gap-2 px-6 rounded-[20px] bg-disha-purple hover:bg-disha-purple-deep text-white font-semibold text-base cursor-pointer transition-ui focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-disha-purple/40"
                  >
                    <span>Create Room & Get Code</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </motion.button>
                </motion.div>
              ) : (
                <motion.div
                  key="join-tab"
                  variants={fadeUp}
                  initial="hidden"
                  animate="show"
                  className="space-y-4"
                >
                  {/* Join Room Code Input Card */}
                  <div className="bg-[var(--disha-bg-subtle)] p-5 rounded-[20px] space-y-3">
                    <label htmlFor="battle-room-code-input" className="block text-xs font-bold text-slate-700 dark:text-slate-200 text-center">
                      Enter 6-Digit Room Code
                    </label>

                    <div className="relative">
                      <input
                        id="battle-room-code-input"
                        type="text"
                        value={inputRoomCode}
                        onChange={(e) =>
                          setInputRoomCode(e.target.value.toUpperCase())
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && inputRoomCode.trim().length >= 4) {
                            e.preventDefault();
                            handleJoinRoom();
                          }
                        }}
                        placeholder="e.g. 849201"
                        maxLength={6}
                        className="w-full text-center text-3xl font-mono font-bold tracking-widest text-disha-purple dark:text-disha-purple-light bg-white dark:bg-ink-700 border-2 border-slate-300 dark:border-ink-600 rounded-[14px] py-3.5 px-4 focus:outline-none focus:ring-2 focus:ring-disha-purple shadow-inner"
                      />

                      <button
                        type="button"
                        onClick={handlePasteCode}
                        className="mt-2.5 min-h-[44px] w-full flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-white dark:bg-ink-700 hover:bg-slate-100 dark:hover:bg-ink-600 text-slate-700 dark:text-slate-200 text-xs font-bold transition-ui border border-slate-200 dark:border-ink-600 active:scale-95 cursor-pointer"
                      >
                        <ClipboardPaste className="w-4 h-4 text-disha-purple dark:text-disha-purple-light" aria-hidden="true" />
                        <span>Paste from Clipboard</span>
                      </button>
                    </div>

                    <div className="p-3 bg-disha-purple/10 dark:bg-disha-purple/20 rounded-xl text-center">
                      <p className="text-xs text-disha-purple-deep dark:text-disha-purple-light font-medium">
                        Friends can also join directly by tapping the shared WhatsApp link!
                      </p>
                    </div>
                  </div>

                  <motion.button
                    type="button"
                    whileTap={
                      inputRoomCode && inputRoomCode.length >= 4 ? { scale: 0.97 } : undefined
                    }
                    transition={pressSpring}
                    onClick={() => handleJoinRoom()}
                    disabled={!inputRoomCode || inputRoomCode.length < 4}
                    className={`w-full min-h-[56px] flex items-center justify-center gap-2 px-6 rounded-[20px] font-semibold text-base transition-ui focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-disha-purple/40 ${
                      inputRoomCode && inputRoomCode.length >= 4
                        ? "bg-disha-purple hover:bg-disha-purple-deep text-white cursor-pointer"
                        : "bg-slate-200 dark:bg-ink-700 text-slate-500 dark:text-slate-400 cursor-not-allowed"
                    }`}
                  >
                    <span>Join Battle</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </motion.button>
                </motion.div>
              )}
            </div>
          </div>
        )}

        {/* Phase: Lobby */}
        {phase === "lobby" && (
          <div className="flex flex-col h-full overflow-hidden">
            {joinError && (
              <div
                role="alert"
                className="mx-4 mt-3 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 flex items-center justify-between gap-2 text-xs font-semibold text-rose-700 dark:text-rose-300"
              >
                <span>{joinError}</span>
                <button
                  type="button"
                  onClick={handleLeaveRoom}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shrink-0 cursor-pointer transition-ui"
                >
                  Back to Setup
                </button>
              </div>
            )}
            <BattleLobbyView
              roomConfig={roomConfig}
              players={players}
              myPlayerId={myPlayerId}
              isHost={isHost}
              onToggleReady={handleToggleReady}
              onStartGame={handleStartGame}
              onAddBot={handleAddBot}
              onUpdateConfig={handleUpdateConfig}
              onSendEmoji={handleSendEmoji}
              onLeaveRoom={() => setShowExitConfirm(true)}
            />
          </div>
        )}

        {/* Phase: 3-2-1 Countdown (Minimal Royal Violet Brand Theme) */}
        {phase === "countdown" && (
          <div className="relative flex-1 flex flex-col items-center justify-center bg-ink-900 text-white p-6 text-center select-none">
            <button
              type="button"
              onClick={() => setShowExitConfirm(true)}
              aria-label="Cancel battle"
              className="absolute top-[max(1rem,env(safe-area-inset-top))] left-4 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Top Pill */}
            <div className="mb-6 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 text-white/90 text-xs font-bold uppercase tracking-widest">
              <Zap className="w-3.5 h-3.5 text-amber-300 fill-current" aria-hidden="true" />
              <span>Preparing Arena</span>
            </div>

            {/* Flat countdown circle */}
            <div className="w-36 h-36 sm:w-40 sm:h-40 rounded-full bg-white/5 border border-white/15 flex items-center justify-center my-2">
              <motion.span
                key={countdownNum}
                initial={{ scale: 0.7, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 320, damping: 22 }}
                className="text-7xl sm:text-8xl font-bold font-mono tabular-nums text-white"
                aria-label={`Starting in ${countdownNum}`}
              >
                {countdownNum}
              </motion.span>
            </div>

            <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-white mt-5">
              Get Ready!
            </h3>
            <p className="text-xs sm:text-sm text-white/75 mt-1.5 max-w-xs leading-relaxed">
              {roomConfig.timePerQuestionSec}s per question • Faster &amp; accurate answers earn bonus points
            </p>

            {/* Match Info Pill */}
            <div className="mt-5 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 text-xs font-semibold text-white/85 tabular-nums">
              <span>{roomConfig.questionCount} Questions</span>
              <span className="opacity-40">•</span>
              <span>{players.length} Players</span>
            </div>
          </div>
        )}

        {/* Phase: Question Arena */}
        {phase === "question_active" && (
          questions[currentQuestionIndex] ? (
            <BattleArenaView
              question={questions[currentQuestionIndex]}
              questionIndex={currentQuestionIndex}
              totalQuestions={questions.length}
              timeRemainingSec={timeRemainingSec}
              maxTimeSec={roomConfig.timePerQuestionSec}
              players={players}
              myPlayerId={myPlayerId}
              selectedOption={selectedOption}
              hasLockedAnswer={hasLockedAnswer}
              isRevealing={isRevealing}
              onSelectOption={handleSelectOption}
              onSendEmoji={handleSendEmoji}
              onLeaveRoom={() => setShowExitConfirm(true)}
            />
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-3">
              <AlertCircle className="w-10 h-10 text-rose-600 dark:text-rose-400" aria-hidden="true" />
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
                No Questions Available
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 max-w-xs">
                Could not load questions for this round. Return to setup and pick another source.
              </p>
              <button
                type="button"
                onClick={handleLeaveRoom}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-disha-purple hover:bg-disha-purple-deep text-white text-xs font-bold transition-ui cursor-pointer"
              >
                Back to Setup
              </button>
            </div>
          )
        )}

        {/* Phase: Podium */}
        {phase === "podium" && (
          <BattlePodiumView
            players={players}
            myPlayerId={myPlayerId}
            totalQuestions={questions.length}
            onRematch={handleRematch}
            onExit={onClose}
          />
        )}

        {/* Safety Exit Confirmation Modal */}
        {showExitConfirm && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Leave battle confirmation"
              variants={popIn}
              initial="hidden"
              animate="show"
              className="bg-[var(--disha-bg-surface)] rounded-[20px] p-5 max-w-xs w-full text-center shadow-pop border border-slate-200 dark:border-ink-600"
            >
              <AlertCircle className="w-10 h-10 text-red-500 mx-auto mb-2" aria-hidden="true" />
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
                Do you want to leave the battle?
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 mb-4">
                Leaving the room will forfeit your score and progress.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowExitConfirm(false)}
                  className="flex-1 min-h-[44px] py-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-ink-700 hover:bg-slate-200 dark:hover:bg-ink-600 rounded-xl transition-ui cursor-pointer"
                >
                  No, Stay
                </button>
                <button
                  type="button"
                  onClick={handleLeaveRoom}
                  className="flex-1 min-h-[44px] py-2.5 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-xl transition-ui cursor-pointer"
                >
                  Yes, Leave
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {/* Custom Questions Selection Modal for Host */}
        {isQuestionPickerOpen && (
          <CustomQuestionPickerModal
            isOpen={isQuestionPickerOpen}
            selectedIds={selectedQuestionIds}
            targetCount={questionCount}
            onSave={(ids) => {
              setSelectedQuestionIds(ids);
            }}
            onClose={() => setIsQuestionPickerOpen(false)}
          />
        )}
      </div>
    </div>
  );
};
