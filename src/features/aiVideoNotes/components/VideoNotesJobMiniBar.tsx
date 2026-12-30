import * as React from 'react'
import { AlertTriangle, CheckCircle2, ChevronRight, Loader2, X } from 'lucide-react'
import {
  clearFinishedVideoNotesJob,
  subscribeVideoNotesJob,
  type VideoNotesJobSnapshot,
} from '../lib/backgroundJob'

function formatMiniElapsed(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function miniProgressPct(snap: VideoNotesJobSnapshot): number {
  if (snap.totalChunks > 1) {
    return Math.min(98, Math.max(8, Math.round(12 + (snap.doneChunks / snap.totalChunks) * 80)))
  }
  return Math.min(98, Math.max(8, Math.round(8 + 90 * (1 - Math.exp(-snap.elapsedSec / 28)))))
}

/**
 * Floating mini-bar shown on non-`ai_notes` tabs whenever an AI Video Notes
 * job is running in the background, just finished, or paused on an error.
 */
export function VideoNotesJobMiniBar({
  isOnVideoNotesTab,
  onOpenVideoNotes,
}: {
  isOnVideoNotesTab: boolean
  onOpenVideoNotes: () => void
}) {
  const [snap, setSnap] = React.useState<VideoNotesJobSnapshot | null>(null)

  React.useEffect(() => {
    return subscribeVideoNotesJob((next) => {
      setSnap(next)
    })
  }, [])

  if (!snap || snap.status === 'idle' || isOnVideoNotesTab) {
    return null
  }

  const isRunning = snap.status === 'running'
  const isCompleted = snap.status === 'completed'
  const pct = isRunning ? miniProgressPct(snap) : isCompleted ? 100 : 0

  return (
    <div
      role={isRunning ? 'status' : 'alert'}
      aria-live="polite"
      className="fixed inset-x-3 sm:inset-x-auto sm:right-5 sm:w-[340px] z-[45] bottom-[calc(78px+env(safe-area-inset-bottom,0px))] print:hidden"
    >
      <div
        className={`relative overflow-hidden rounded-2xl border shadow-xl backdrop-blur-md transition-colors ${
          isCompleted
            ? 'border-emerald-500/40 bg-emerald-950/95 text-white'
            : isRunning
              ? 'border-disha-purple/40 bg-slate-900/95 text-white dark:bg-ink-800/95'
              : 'border-rose-500/40 bg-rose-950/95 text-white'
        }`}
      >
        <div className="flex items-center gap-2.5 px-3 py-2.5">
          <button
            type="button"
            onClick={onOpenVideoNotes}
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer"
          >
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                isCompleted
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : isRunning
                    ? 'bg-disha-purple/25 text-disha-purple-light'
                    : 'bg-rose-500/20 text-rose-300'
              }`}
            >
              {isRunning ? (
                <Loader2 className="h-4.5 w-4.5 animate-spin" />
              ) : isCompleted ? (
                <CheckCircle2 className="h-4.5 w-4.5" />
              ) : (
                <AlertTriangle className="h-4.5 w-4.5" />
              )}
            </span>

            <div className="min-w-0 flex-1">
              <p className="truncate font-hindi text-xs font-bold leading-snug text-white">
                {isCompleted
                  ? 'Video Notes तैयार!'
                  : isRunning
                    ? snap.chunkProgress || 'AI नोट्स तैयार हो रहे हैं…'
                    : 'Video Notes रुक गया'}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-slate-300 tabular-nums">
                {isCompleted
                  ? snap.record?.data.title || 'खोलने के लिए टैप करें'
                  : isRunning
                    ? `${snap.title || 'YouTube वीडियो'} · ${formatMiniElapsed(snap.elapsedSec)}`
                    : snap.error || 'वापस कोशिश करने के लिए खोलें'}
              </p>
            </div>

            <span className="flex shrink-0 items-center gap-1 rounded-full bg-white/12 px-2 py-1 text-[11px] font-bold text-white tabular-nums">
              {isRunning ? `${pct}%` : 'खोलें'}
              <ChevronRight className="h-3.5 w-3.5" />
            </span>
          </button>

          {!isRunning && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                clearFinishedVideoNotesJob()
              }}
              aria-label="बंद करें"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {isRunning && (
          <div className="h-[3px] w-full bg-white/10">
            <div
              className="h-full bg-gradient-to-r from-disha-purple via-disha-indigo to-emerald-400 transition-[width] duration-500 ease-out"
              style={{ width: `${pct}%` }}
            />
          </div>
        )}
      </div>
    </div>
  )
}
