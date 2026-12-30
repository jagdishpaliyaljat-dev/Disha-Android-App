// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { useDelayedLoading } from "../src/hooks/useDelayedLoading";
import { useActionFeedback } from "../src/hooks/useActionFeedback";
import { ActionButton } from "../src/components/ui/ActionButton";
import { SyncProgressModal } from "../src/components/admin/SyncProgressModal";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const rootDir = path.resolve(__dirname, "..");
const read = (rel: string) => fs.readFileSync(path.join(rootDir, rel), "utf8");

describe("loading-states system", () => {
  let container: HTMLDivElement;
  let root: ReactDOM.Root;

  beforeEach(() => {
    vi.useFakeTimers();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    vi.useRealTimers();
  });

  it("useDelayedLoading hides sub-300ms loads and holds shown loaders >= 400ms", async () => {
    let shown = false;
    const Probe: React.FC<{ loading: boolean }> = ({ loading }) => {
      shown = useDelayedLoading(loading, { delayMs: 300, minVisibleMs: 400 });
      return <span>{shown ? "LOADING" : "IDLE"}</span>;
    };

    // Fast load (<300ms) never flashes
    await act(async () => {
      root.render(<Probe loading={true} />);
    });
    expect(shown).toBe(false);
    await act(async () => {
      vi.advanceTimersByTime(200);
      root.render(<Probe loading={false} />);
    });
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    expect(shown).toBe(false);

    // Slow load (>=300ms) appears and stays visible at least 400ms
    await act(async () => {
      root.render(<Probe loading={true} />);
    });
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    expect(shown).toBe(true);

    // Finish loading after only 100ms visible -> stays visible for remaining 300ms
    await act(async () => {
      vi.advanceTimersByTime(100);
      root.render(<Probe loading={false} />);
    });
    expect(shown).toBe(true);

    await act(async () => {
      vi.advanceTimersByTime(250);
    });
    expect(shown).toBe(true);

    await act(async () => {
      vi.advanceTimersByTime(60);
    });
    expect(shown).toBe(false);
  });

  it("useActionFeedback transitions idle -> pending -> success -> idle (1.5s) and error shake", async () => {
    let api!: ReturnType<typeof useActionFeedback>;
    const Probe: React.FC = () => {
      api = useActionFeedback({ successResetMs: 1500, shakeDurationMs: 350 });
      return <span>{api.status}</span>;
    };

    await act(async () => {
      root.render(<Probe />);
    });
    expect(api.status).toBe("idle");

    await act(async () => {
      api.start(40);
    });
    expect(api.status).toBe("pending");
    expect(api.progress).toBe(40);

    await act(async () => {
      api.succeed();
    });
    expect(api.status).toBe("success");
    expect(api.progress).toBe(100);

    await act(async () => {
      vi.advanceTimersByTime(1500);
    });
    expect(api.status).toBe("idle");

    await act(async () => {
      api.fail("Network error");
    });
    expect(api.status).toBe("error");
    expect(api.shake).toBe(true);
    expect(api.errorMessage).toBe("Network error");

    await act(async () => {
      vi.advanceTimersByTime(350);
    });
    expect(api.shake).toBe(false);
  });

  it("ActionButton renders fill progress, pending label, success check, and aria-live", async () => {
    await act(async () => {
      root.render(
        <ActionButton
          status="pending"
          progress={55}
          label="Save"
          pendingLabel="Saving…"
          successLabel="Saved"
        />
      );
    });
    expect(container.textContent).toContain("Saving…");
    const btn = container.querySelector("button");
    expect(btn?.getAttribute("aria-busy")).toBe("true");
    expect(container.querySelector('[role="status"][aria-live="polite"]')?.textContent).toBe("Saving…");

    await act(async () => {
      root.render(
        <ActionButton
          status="success"
          label="Save"
          pendingLabel="Saving…"
          successLabel="Saved"
        />
      );
    });
    expect(container.textContent).toContain("Saved");
    expect(btn?.getAttribute("aria-busy")).toBeNull();
  });

  it("SyncProgressModal shows a visible syncing bar, ETA, and Cancel action", async () => {
    const onCancel = vi.fn();
    const startMs = Date.now() - 10_000;

    await act(async () => {
      root.render(
        <SyncProgressModal
          startedAtMs={startMs}
          onCancel={onCancel}
          onClose={vi.fn()}
          progress={{
            status: "syncing",
            totalRecords: 100,
            validRecords: 100,
            invalidRecords: 0,
            existingRecords: 0,
            uploadedRecords: 50,
            updatedRecords: 0,
            skippedRecords: 0,
            failedRecords: 0,
            currentBatch: 2,
            totalBatches: 4,
            progressPercentage: 50,
            currentStatusMessage: "Uploading batch 2 of 4…",
            errorDetails: [],
          }}
        />
      );
    });

    const barFill = container.querySelector('[role="progressbar"] > div') as HTMLElement | null;
    expect(barFill).not.toBeNull();
    expect(barFill?.className).toContain("bg-[#0E5A46]");
    expect(container.textContent).toContain("Elapsed: 10s");
    expect(container.textContent).toContain("~10s left");

    const cancelBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Cancel Sync")
    ) as HTMLButtonElement | undefined;
    expect(cancelBtn).toBeDefined();
    await act(async () => {
      cancelBtn!.click();
    });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("keeps spinners and progress bars under reduced motion and wires aria-live on Disha AI", () => {
    const css = read("src/index.css");
    expect(css).toContain(".animate-spin {\n      animation-duration: 1.2s !important;");
    expect(css).toContain(".animate-pulse {\n      animation: none !important;");
    expect(css).toContain(".disha-crossfade-in");
    expect(css).toContain(".disha-error-shake");

    const ai = read("src/components/DishaAITutorModal.tsx");
    expect(ai).toContain('role="status"');
    expect(ai).toContain('aria-live="polite"');
    expect(ai).toContain("Reading your question…");
    expect(ai).toContain("Searching syllabus & progress…");
  });
});
