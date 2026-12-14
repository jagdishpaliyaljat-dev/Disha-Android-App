// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { BattleArenaView } from "../src/components/battle/BattleArenaView";
import { BattleLobbyView } from "../src/components/battle/BattleLobbyView";
import { BattlePodiumView } from "../src/components/battle/BattlePodiumView";
import type {
  BattlePlayer,
  BattleQuestion,
  BattleRoomConfig,
} from "../src/components/battle/types";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("../src/utils/audioFeedback", () => ({
  triggerHaptic: vi.fn(),
  playClickSound: vi.fn(),
  playVictoryFanfare: vi.fn(),
  playCorrectSound: vi.fn(),
  playWrongSound: vi.fn(),
  playTickSound: vi.fn(),
}));

vi.mock("canvas-confetti", () => ({ default: vi.fn() }));

const ROOT = path.resolve(import.meta.dirname, "..");

function makePlayer(overrides: Partial<BattlePlayer> = {}): BattlePlayer {
  return {
    id: "p1",
    name: "Aarav",
    avatar: "⚔️",
    isHost: false,
    isReady: false,
    score: 0,
    streak: 0,
    correctCount: 0,
    wrongCount: 0,
    avgResponseTimeMs: 3200,
    lastAnswer: null,
    ...overrides,
  };
}

const QUESTION: BattleQuestion = {
  id: "q1",
  text: "राजस्थान की राजधानी कौन सी है?",
  options: ["जयपुर", "जोधपुर", "उदयपुर", "कोटा"],
  correctIndex: 0,
  explanation: "जयपुर राजस्थान की राजधानी है।",
  category: "geography",
};

const ROOM: BattleRoomConfig = {
  roomCode: "849201",
  hostId: "p1",
  questionCount: 30,
  timePerQuestionSec: 10,
  category: "all",
  questionSource: "curated",
  createdAt: 1700000000000,
};

function findButtonByText(container: HTMLElement, text: string): HTMLButtonElement | undefined {
  return Array.from(container.querySelectorAll("button")).find((b) =>
    (b.textContent || "").includes(text)
  ) as HTMLButtonElement | undefined;
}

describe("Live Quiz Battle — Premium UI Redesign", () => {
  let container: HTMLDivElement;
  let root: ReactDOM.Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  describe("BattleArenaView", () => {
    const baseProps = {
      question: QUESTION,
      questionIndex: 0,
      totalQuestions: 10,
      timeRemainingSec: 8,
      maxTimeSec: 10,
      players: [
        makePlayer({ id: "me", name: "Meera", score: 300, streak: 3 }),
        makePlayer({ id: "opp", name: "Rohan", score: 150 }),
      ],
      myPlayerId: "me",
      selectedOption: null,
      hasLockedAnswer: false,
      isRevealing: false,
      onSelectOption: vi.fn(),
      onSendEmoji: vi.fn(),
      onLeaveRoom: vi.fn(),
    };

    it("renders question, 4 tappable options and timer", async () => {
      await act(async () => {
        root.render(<BattleArenaView {...baseProps} />);
      });
      expect(container.textContent).toContain("राजस्थान की राजधानी");
      const options = container.querySelectorAll("[data-option-state]");
      expect(options.length).toBe(4);
      expect(options[0].getAttribute("data-option-state")).toBe("default");
      expect(container.textContent).toContain("Q 1 / 10");
    });

    it("calls onSelectOption with the tapped option index", async () => {
      const onSelectOption = vi.fn();
      await act(async () => {
        root.render(<BattleArenaView {...baseProps} onSelectOption={onSelectOption} />);
      });
      const btn = findButtonByText(container, "जोधपुर");
      expect(btn).toBeDefined();
      await act(async () => {
        btn!.click();
      });
      expect(onSelectOption).toHaveBeenCalledWith(1);
    });

    it("marks selected option and shows Locked state after answering", async () => {
      await act(async () => {
        root.render(
          <BattleArenaView
            {...baseProps}
            selectedOption={1}
            hasLockedAnswer={true}
            players={[
              makePlayer({
                id: "me",
                name: "Meera",
                score: 300,
                lastAnswer: {
                  questionIndex: 0,
                  selectedOption: 1,
                  timeTakenMs: 2100,
                  isCorrect: false,
                  pointsEarned: 0,
                },
              }),
              makePlayer({ id: "opp", name: "Rohan", score: 150 }),
            ]}
          />
        );
      });
      const states = Array.from(container.querySelectorAll("[data-option-state]")).map((n) =>
        n.getAttribute("data-option-state")
      );
      expect(states).toEqual(["default", "selected", "default", "default"]);
      expect(container.textContent).toContain("Locked ✓");
    });

    it("reveal state labels correct/wrong options and shows points footer", async () => {
      await act(async () => {
        root.render(
          <BattleArenaView
            {...baseProps}
            selectedOption={1}
            hasLockedAnswer={true}
            isRevealing={true}
            players={[
              makePlayer({
                id: "me",
                name: "Meera",
                score: 300,
                lastAnswer: {
                  questionIndex: 0,
                  selectedOption: 1,
                  timeTakenMs: 2100,
                  isCorrect: false,
                  pointsEarned: 0,
                },
              }),
              makePlayer({ id: "opp", name: "Rohan", score: 150 }),
            ]}
          />
        );
      });
      const states = Array.from(container.querySelectorAll("[data-option-state]")).map((n) =>
        n.getAttribute("data-option-state")
      );
      expect(states).toEqual(["correct", "wrong", "dim", "dim"]);
      expect(container.textContent).toContain("Incorrect (+0 pts)");
    });

    it("rank button exposes an accessible label", async () => {
      await act(async () => {
        root.render(<BattleArenaView {...baseProps} />);
      });
      const rankBtn = container.querySelector('button[aria-label*="leaderboard"]');
      expect(rankBtn).not.toBeNull();
      expect(rankBtn?.getAttribute("aria-label")).toContain("rank 1");
    });
  });

  describe("BattleLobbyView", () => {
    const hostProps = {
      roomConfig: ROOM,
      players: [
        makePlayer({ id: "p1", name: "Host", isHost: true, isReady: true }),
        makePlayer({ id: "p2", name: "Guest", isReady: true }),
      ],
      myPlayerId: "p1",
      isHost: true,
      onToggleReady: vi.fn(),
      onStartGame: vi.fn(),
      onAddBot: vi.fn(),
      onUpdateConfig: vi.fn(),
      onSendEmoji: vi.fn(),
      onLeaveRoom: vi.fn(),
    };

    it("host sees room code, copy button and enabled Start CTA that fires onStartGame", async () => {
      await act(async () => {
        root.render(<BattleLobbyView {...hostProps} />);
      });
      expect(container.textContent).toContain("849201");
      expect(container.querySelector('button[aria-label="Copy room code"]')).not.toBeNull();
      const startBtn = findButtonByText(container, "Start Battle");
      expect(startBtn).toBeDefined();
      expect((startBtn as HTMLButtonElement).disabled).toBe(false);
      await act(async () => {
        startBtn!.click();
      });
      expect(hostProps.onStartGame).toHaveBeenCalled();
    });

    it("time-per-question segmented control emits config updates", async () => {
      const onUpdateConfig = vi.fn();
      await act(async () => {
        root.render(<BattleLobbyView {...hostProps} onUpdateConfig={onUpdateConfig} />);
      });
      const btn15 = findButtonByText(container, "15s");
      expect(btn15).toBeDefined();
      await act(async () => {
        btn15!.click();
      });
      expect(onUpdateConfig).toHaveBeenCalledWith({ timePerQuestionSec: 15 });
    });

    it("guest sees Ready toggle and it fires onToggleReady", async () => {
      const onToggleReady = vi.fn();
      await act(async () => {
        root.render(
          <BattleLobbyView
            {...hostProps}
            players={[
              makePlayer({ id: "p1", name: "Host", isHost: true, isReady: true }),
              makePlayer({ id: "me", name: "Guest" }),
            ]}
            myPlayerId="me"
            isHost={false}
            onToggleReady={onToggleReady}
          />
        );
      });
      const readyBtn = findButtonByText(container, "Tap when Ready");
      expect(readyBtn).toBeDefined();
      await act(async () => {
        readyBtn!.click();
      });
      expect(onToggleReady).toHaveBeenCalled();
    });
  });

  describe("BattlePodiumView", () => {
    it("renders winner, performance card and Rematch action", async () => {
      const onRematch = vi.fn();
      await act(async () => {
        root.render(
          <BattlePodiumView
            players={[
              makePlayer({ id: "me", name: "Meera", score: 2400, correctCount: 8, streak: 4 }),
              makePlayer({ id: "p2", name: "Rohan", score: 1800, correctCount: 6 }),
              makePlayer({ id: "p3", name: "Kajal", score: 900, correctCount: 3 }),
            ]}
            myPlayerId="me"
            totalQuestions={10}
            onRematch={onRematch}
            onExit={vi.fn()}
          />
        );
      });
      expect(container.textContent).toContain("Battle Concluded!");
      expect(container.textContent).toContain("Champion 1st");
      expect(container.textContent).toContain("Correct (80%)");
      const rematchBtn = findButtonByText(container, "Play Rematch");
      expect(rematchBtn).toBeDefined();
      await act(async () => {
        rematchBtn!.click();
      });
      expect(onRematch).toHaveBeenCalled();
    });
  });

  describe("Brand & motion source guarantees", () => {
    it("battle views use motion/react and no legacy plum gradient remains", () => {
      for (const f of [
        "src/components/battle/BattleArenaView.tsx",
        "src/components/battle/BattleLobbyView.tsx",
        "src/components/battle/BattlePodiumView.tsx",
        "src/components/battle/LiveBattleModal.tsx",
      ]) {
        const src = fs.readFileSync(path.join(ROOT, f), "utf8");
        expect(src, f).toContain('from "motion/react"');
        expect(src, f).not.toContain("#4A154B");
      }
    });

    it("podium confetti uses brand palette only", () => {
      const src = fs.readFileSync(
        path.join(ROOT, "src/components/battle/BattlePodiumView.tsx"),
        "utf8"
      );
      expect(src).not.toContain("#EC4899");
      expect(src).not.toContain("#3B82F6");
      expect(src).toContain("#7045D8");
    });

    it("battle views are flat minimal — no gradient utilities in any battle surface", () => {
      for (const f of [
        "src/components/battle/BattleArenaView.tsx",
        "src/components/battle/BattleLobbyView.tsx",
        "src/components/battle/BattlePodiumView.tsx",
        "src/components/battle/LiveBattleModal.tsx",
        "src/components/battle/CustomQuestionPickerModal.tsx",
        "src/components/battle/BattleAvatar.tsx",
      ]) {
        const src = fs.readFileSync(path.join(ROOT, f), "utf8");
        expect(src, f).not.toContain("bg-gradient");
        expect(src, f).not.toContain("blur-3xl");
      }
    });

    it("battle CTAs keep >=44px touch targets via min-h utilities", () => {
      const arena = fs.readFileSync(
        path.join(ROOT, "src/components/battle/BattleArenaView.tsx"),
        "utf8"
      );
      expect(arena).toContain("min-h-[60px]");
      const lobby = fs.readFileSync(
        path.join(ROOT, "src/components/battle/BattleLobbyView.tsx"),
        "utf8"
      );
      expect(lobby).toContain("min-h-[56px]");
    });
  });
});
