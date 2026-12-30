import { useCallback, useEffect, useRef, useState } from "react";

export type ActionFeedbackStatus = "idle" | "pending" | "success" | "error";

export interface UseActionFeedbackOptions {
  /** Auto-reset from success back to idle. Default: 1500ms. */
  successResetMs?: number;
  /** Duration of the subtle horizontal error shake cue. Default: 350ms. */
  shakeDurationMs?: number;
}

/**
 * State machine for in-control progress buttons and optimistic rollback cues:
 * idle -> pending -> success -> idle (1.5s) | error (shake).
 */
export function useActionFeedback(options: UseActionFeedbackOptions = {}) {
  const { successResetMs = 1500, shakeDurationMs = 350 } = options;
  const [status, setStatus] = useState<ActionFeedbackStatus>("idle");
  const [progress, setProgress] = useState<number | undefined>(undefined);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [shake, setShake] = useState(false);

  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = useCallback(() => {
    if (resetTimerRef.current) {
      clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
    if (shakeTimerRef.current) {
      clearTimeout(shakeTimerRef.current);
      shakeTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const start = useCallback(
    (initialProgress?: number) => {
      clearTimers();
      setErrorMessage(null);
      setShake(false);
      setProgress(initialProgress);
      setStatus("pending");
    },
    [clearTimers]
  );

  const succeed = useCallback(() => {
    clearTimers();
    setErrorMessage(null);
    setShake(false);
    setProgress(100);
    setStatus("success");
    resetTimerRef.current = setTimeout(() => {
      resetTimerRef.current = null;
      setStatus("idle");
      setProgress(undefined);
    }, successResetMs);
  }, [clearTimers, successResetMs]);

  const fail = useCallback(
    (message?: string) => {
      clearTimers();
      setErrorMessage(message ?? null);
      setProgress(undefined);
      setStatus("error");
      setShake(true);
      shakeTimerRef.current = setTimeout(() => {
        shakeTimerRef.current = null;
        setShake(false);
      }, shakeDurationMs);
    },
    [clearTimers, shakeDurationMs]
  );

  const reset = useCallback(() => {
    clearTimers();
    setStatus("idle");
    setProgress(undefined);
    setErrorMessage(null);
    setShake(false);
  }, [clearTimers]);

  return {
    status,
    progress,
    errorMessage,
    shake,
    setProgress,
    start,
    succeed,
    fail,
    reset,
  };
}
