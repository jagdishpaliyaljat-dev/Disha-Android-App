import * as React from 'react'
import { createPortal } from 'react-dom'
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardPaste,
  Clock,
  Coins,
  Crown,
  FileText,
  Info,
  Layers,
  Loader2,
  LogIn,
  Play,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  Trophy,
  Video,
  X,
} from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { AppIcon } from '../../../components/ui/AppIcon'
import { motionGate } from '../../../lib/motion-tokens'
import type { ActiveTab } from '../../../types'
import { useBackHandler } from '../../../hooks/useBackHandler'
import { isProfileAuthenticated, loadUserProfile } from '../../../utils/userProfileStorage'
import { isAdFreeEntitled } from '../../../services/payment/featureAccessService'
import { isVipProgramEnabled } from '../../../services/payment/premiumConfigService'
import { acquireBodyScrollLock } from '../../../utils/bodyScrollLock'
import {
  fetchAdMobConfigFromCloud,
  maybeShowVideoNotesInterstitial,
  triggerRewardedAdDetailed,
} from '../../../utils/admobService'
import {
  addVideoNotesCoinsAsync,
  calculateVideoCoinCost,
  getVideoNotesCoinRules,
  getVideoNotesCoins,
  syncCoinWalletFromCloud,
} from '../lib/coins'
import {
  cancelBackgroundVideoNotesJob,
  clearFinishedVideoNotesJob,
  clearInterruptedVideoNotesJob,
  getInterruptedVideoNotesJob,
  getSavedPartialChunks,
  startBackgroundVideoNotesJob,
  subscribeVideoNotesJob,
  type PersistedVideoNotesJob,
} from '../lib/backgroundJob'
import {
  deleteNote,
  estimateProcessingSeconds,
  estimateVideoNotesPlan,
  findCachedNote,
  listAttempts,
  listNotes,
  saveAttempt,
  type VideoNotesEstimate,
} from '../lib/engine'
import {
  SHARED_YOUTUBE_EVENT,
  consumePendingSharedYouTube,
  type SharedYouTubePayload,
} from '../lib/shareIntent'
import { formatDuration, relativeDate, youtubeThumbCandidates } from '../lib/format'
import { parseYouTubePlaylistUrl, parseYouTubeUrl } from '../lib/youtube'
import type { Attempt, GenerateOptions, McqCountPref, NoteRecord, NotesLang, NotesStyle } from '../lib/types'
import {
  NotesPrintSheet,
  NotesView,
  loadPrintOptions,
  printNotes,
  savePrintOptions,
  type NotesPrintOptions,
} from './NotesView'
import { PracticeView, type PracticeResultData } from './PracticeView'
import { NotesMathText, StructuredExplanation } from './NotesMathText'

type View = 'home' | 'processing' | 'notes' | 'practice' | 'result' | 'print'

interface VideoPreviewMeta {
  title: string
  author?: string
}

const PROCESSING_STEPS = [
  { label: 'वीडियो की जानकारी ली जा रही है…', hint: 'लिंक और अवधि सत्यापित हो रही है' },
  { label: 'AI वीडियो देख रहा है…', hint: 'मुख्य बिंदु और तथ्य समझे जा रहे हैं' },
  { label: 'टॉपर स्टाइल नोट्स बनाए जा रहे हैं…', hint: 'अध्याय, टेबल और "याद रखो" तैयार हो रहे हैं' },
  { label: 'अभ्यास प्रश्न (MCQ) तैयार हो रहे हैं…', hint: 'व्याख्या सहित परीक्षा-स्तरीय प्रश्न' },
]

const PROCESSING_TIPS = [
  'हर अध्याय के साथ टाइमस्टैम्प मिलेगा — टैप करते ही सीधे उस भाग से वीडियो चलेगा।',
  'तैयार नोट्स को A4 PDF में सेव करके ऑफलाइन प्रिंट कर सकते हैं।',
  'अभ्यास MCQ में गलत हुए प्रश्नों को तुरंत फिर से दोहरा सकते हैं।',
  'ये नोट्स आपके डिवाइस पर सुरक्षित सेव रहते हैं — दोबारा खोलने पर 0 कॉइन लगेंगे।',
]

function formatElapsed(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function formatEstimateRange(minSec: number, maxSec: number): string {
  if (maxSec < 60) {
    return `~${minSec}–${maxSec} सेकंड`
  }
  const minM = Math.max(1, Math.round(minSec / 60))
  const maxM = Math.max(minM, Math.round(maxSec / 60))
  if (minM === maxM) return `~${minM} मिनट`
  return `~${minM}–${maxM} मिनट`
}

function YouTubeThumbnailImg({
  videoId,
  alt = '',
  eager = false,
  className = 'h-full w-full object-cover',
}: {
  videoId: string
  alt?: string
  eager?: boolean
  className?: string
}) {
  const candidates = React.useMemo(() => youtubeThumbCandidates(videoId), [videoId])
  const [idx, setIdx] = React.useState(0)

  React.useEffect(() => {
    setIdx(0)
  }, [videoId])

  const src = candidates[idx]
  if (!src) {
    return (
      <div
        aria-hidden="true"
        className="flex h-full w-full items-center justify-center bg-disha-purple/15 dark:bg-disha-purple/25 text-disha-purple dark:text-disha-purple-light"
      >
        <AppIcon name="youtube" size={26} />
      </div>
    )
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setIdx((prev) => prev + 1)}
      className={className}
    />
  )
}

function computeProcessingPct(elapsedSec: number, doneChunks: number, totalChunks: number): number {
  if (totalChunks > 1) {
    const base = 12 + (doneChunks / totalChunks) * 80
    // Gentle sub-step creep while waiting for the next parallel chunk to finish
    const creep = Math.min(5, (elapsedSec % 18) * 0.25)
    return Math.min(98, Math.max(8, Math.round(base + creep)))
  }
  // Smooth asymptotic curve for one-shot generation (never freezes at 93% after 8s):
  // 0s -> 8%, 15s -> 45%, 30s -> 67%, 45s -> 80%, 60s -> 87%, 90s -> 94%, 120s -> 97%
  return Math.min(98, Math.max(8, Math.round(8 + 90 * (1 - Math.exp(-elapsedSec / 28)))))
}

function NotesGenerationStage({
  step,
  elapsedSec,
  processingPct,
  chunkProgress,
  processingTarget,
  onMinimize,
  onCancel,
}: {
  step: number
  elapsedSec: number
  processingPct: number
  chunkProgress: string | null
  processingTarget: { videoId?: string; title?: string } | null
  onMinimize: () => void
  onCancel: () => void
}) {
  const osReduceMotion = useReducedMotion()
  const reduceMotion = Boolean(osReduceMotion) || !motionGate.shouldAnimateRich()
  const tipIndex = Math.floor(elapsedSec / 6) % PROCESSING_TIPS.length
  const stepIcons = [Video, FileText, BookOpen, Layers]
  const ActiveIcon = stepIcons[step] ?? FileText

  // Lock background page scroll while full-screen processing view is mounted (ref-counted to avoid leaks)
  React.useEffect(() => {
    return acquireBodyScrollLock()
  }, [])

  const headlineText =
    chunkProgress ||
    (elapsedSec >= 60
      ? 'अंतिम जाँच व फ़ॉर्मैटिंग हो रही है…'
      : PROCESSING_STEPS[step].label)

  const overlay = (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="AI नोट्स तैयार हो रहे हैं"
      initial={reduceMotion ? { opacity: 1 } : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.22 }}
      className="fixed inset-0 z-[100] flex h-[100dvh] w-full flex-col bg-white dark:bg-ink-900 text-slate-900 dark:text-slate-50"
    >
      {/* Top animated progress hairline pinned to very top of full screen */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] overflow-hidden bg-slate-100 dark:bg-ink-700/80 z-10">
        {!reduceMotion ? (
          <motion.div
            className="h-full w-1/2 rounded-full bg-gradient-to-r from-transparent via-disha-purple to-transparent"
            initial={{ x: '-100%' }}
            animate={{ x: '300%' }}
            transition={{ duration: 2.1, repeat: Infinity, ease: 'easeInOut' }}
          />
        ) : (
          <div className="h-full w-full bg-disha-purple/40" />
        )}
      </div>

      {/* Minimal full-screen top bar (lets user minimize to Home while job continues) */}
      <div
        className="flex shrink-0 items-center justify-between gap-3 px-4 py-2.5 border-b border-slate-100 dark:border-white/[0.08]"
        style={{ paddingTop: 'max(0.625rem, env(safe-area-inset-top, 0px))' }}
      >
        <button
          type="button"
          onClick={onMinimize}
          aria-label="बैकग्राउंड में चलाएँ"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1 text-center">
          <p className="truncate font-hindi text-sm font-bold text-slate-900 dark:text-white">
            AI नोट्स तैयार हो रहे हैं
          </p>
        </div>
        <span className="inline-flex h-8 min-w-[44px] shrink-0 items-center justify-center rounded-full bg-disha-purple/10 dark:bg-disha-purple/25 px-2 text-xs font-bold text-disha-purple-deep dark:text-disha-purple-light tabular-nums">
          {processingPct}%
        </span>
      </div>

      {/* Full-screen vertically balanced body (scrollable on very small screens) */}
      <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto px-5 py-6">
        <div className="w-full max-w-md space-y-6 text-center">
          {/* Centerpiece: Orbital AI Synthesis Core */}
          <div className="relative mx-auto flex h-[118px] w-[118px] items-center justify-center">
            <motion.div
              aria-hidden
              className="absolute inset-0 rounded-full border border-dashed border-disha-purple/30 dark:border-disha-purple-light/30"
              animate={reduceMotion ? undefined : { rotate: 360 }}
              transition={reduceMotion ? undefined : { duration: 16, repeat: Infinity, ease: 'linear' }}
            >
              <span className="absolute -top-1 left-1/2 -translate-x-1/2 h-2.5 w-2.5 rounded-full bg-disha-purple dark:bg-disha-purple-light ring-4 ring-white dark:ring-ink-900" />
            </motion.div>

            <motion.div
              aria-hidden
              className="absolute inset-3 rounded-full border border-disha-purple/20 dark:border-disha-purple-light/20"
              animate={reduceMotion ? undefined : { rotate: -360 }}
              transition={reduceMotion ? undefined : { duration: 11, repeat: Infinity, ease: 'linear' }}
            >
              <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-ink-900" />
              <span className="absolute top-1/2 -right-1 -translate-y-1/2 h-1.5 w-1.5 rounded-full bg-amber-400" />
            </motion.div>

            <motion.span
              aria-hidden
              className="absolute inset-6 rounded-[24px] border border-disha-purple/35 dark:border-disha-purple-light/35"
              animate={
                reduceMotion
                  ? undefined
                  : { scale: [1, 1.15, 1], opacity: [0.65, 0.15, 0.65] }
              }
              transition={reduceMotion ? undefined : { duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
            />

            <div className="relative flex h-[60px] w-[60px] items-center justify-center rounded-[20px] bg-gradient-to-br from-disha-purple via-disha-indigo to-disha-purple-deep text-white shadow-card">
              <AnimatePresence mode="wait">
                <motion.span
                  key={step}
                  initial={reduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.72, rotate: -12 }}
                  animate={{ opacity: 1, scale: 1, rotate: 0 }}
                  exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.72, rotate: 12 }}
                  transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                  className="flex items-center justify-center"
                >
                  {step === 0 ? <AppIcon name="youtube" size={28} /> : <ActiveIcon className="h-7 w-7" />}
                </motion.span>
              </AnimatePresence>
            </div>
          </div>

          {/* Signal Equalizer + Elapsed Timer + Progress Percentage */}
          <div className="flex items-center justify-center gap-2.5">
            <div className="flex h-4 items-center gap-[3px]" aria-hidden>
              {[0, 1, 2].map((bar) => (
                <motion.span
                  key={bar}
                  className="w-[3px] h-full rounded-full bg-disha-purple dark:bg-disha-purple-light origin-center"
                  animate={
                    reduceMotion
                      ? { scaleY: 0.5 }
                      : { scaleY: [0.35, 1, 0.45, 0.85, 0.35] }
                  }
                  transition={
                    reduceMotion
                      ? undefined
                      : {
                          duration: 1.25,
                          repeat: Infinity,
                          delay: bar * 0.16,
                          ease: 'easeInOut',
                        }
                  }
                />
              ))}
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 dark:bg-ink-800 px-3 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
              <Clock className="h-3.5 w-3.5 text-disha-purple dark:text-disha-purple-light" />
              {formatElapsed(elapsedSec)}
            </span>
          </div>

          {/* Anchored Target Video Card */}
          {processingTarget?.videoId && (
            <div className="flex items-center gap-3 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/90 dark:bg-ink-800/80 p-2.5 text-left">
              <div className="relative aspect-video w-24 sm:w-28 shrink-0 overflow-hidden rounded-xl bg-slate-200 dark:bg-ink-700">
                <YouTubeThumbnailImg
                  videoId={processingTarget.videoId}
                  alt=""
                  eager
                  className="h-full w-full object-cover"
                />
                {!reduceMotion && (
                  <motion.span
                    aria-hidden
                    className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-white/45 to-transparent"
                    initial={{ x: '-120%' }}
                    animate={{ x: '120%' }}
                    transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut', repeatDelay: 0.4 }}
                  />
                )}
                <span className="absolute bottom-1 left-1 flex items-center gap-1 rounded-md bg-black/75 px-1.5 py-0.5 text-[10.5px] font-semibold text-white">
                  <AppIcon name="paper-scan" size={12} /> AI स्कैन
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 font-hindi text-xs sm:text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                  {processingTarget.title || 'YouTube वीडियो प्रोसेस हो रहा है'}
                </p>
                <p className="mt-1 text-[11.5px] leading-snug text-slate-500 dark:text-slate-400">
                  {elapsedSec >= 35
                    ? 'बड़े वीडियो में 1–2 मिनट लगते हैं — ऐप बैकग्राउंड में भी जारी रहेगा।'
                    : 'दूसरा टैब खोल सकते हैं या स्क्रीन लॉक कर सकते हैं — नोट्स बनते रहेंगे।'}
                </p>
              </div>
            </div>
          )}

          {/* Stage Headline + Smooth Real-Time Progress Bar */}
          <div className="space-y-2.5">
            <div className="min-h-[28px] flex items-center justify-center overflow-hidden">
              <AnimatePresence mode="wait">
                <motion.p
                  key={headlineText}
                  initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                  transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                  className="font-hindi text-base sm:text-lg font-bold text-slate-900 dark:text-white"
                >
                  {headlineText}
                </motion.p>
              </AnimatePresence>
            </div>
            <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-ink-700">
              <motion.div
                className="relative h-full w-full origin-left overflow-hidden rounded-full bg-gradient-to-r from-disha-purple via-disha-indigo to-disha-purple-light"
                initial={{ scaleX: 0.08 }}
                animate={{ scaleX: Math.max(0.08, Math.min(1, processingPct / 100)) }}
                transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
              >
                {!reduceMotion && (
                  <motion.span
                    aria-hidden
                    className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent"
                    initial={{ x: '-100%' }}
                    animate={{ x: '200%' }}
                    transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
                  />
                )}
              </motion.div>
            </div>
          </div>

          {/* 4-Step Vertical Timeline */}
          <div className="mx-auto max-w-xs sm:max-w-sm space-y-0 text-left pt-1">
            {PROCESSING_STEPS.map((item, i) => {
              const done = i < step
              const current = i === step
              return (
                <motion.div
                  key={item.label}
                  initial={reduceMotion ? { opacity: 1 } : { opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.25, delay: i * 0.05 }}
                  className="relative flex gap-3 pb-4 last:pb-0"
                >
                  {i < PROCESSING_STEPS.length - 1 && (
                    <span
                      aria-hidden
                      className="absolute left-[13px] top-7 h-[calc(100%-24px)] w-0.5 overflow-hidden rounded-full bg-slate-200 dark:bg-ink-700"
                    >
                      <motion.span
                        className="block h-full w-full origin-top rounded-full bg-emerald-500"
                        initial={{ scaleY: 0 }}
                        animate={{ scaleY: done ? 1 : 0 }}
                        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                      />
                    </span>
                  )}
                  <span className="relative flex h-7 w-7 shrink-0 items-center justify-center">
                    {current && !reduceMotion && (
                      <motion.span
                        aria-hidden
                        className="absolute inset-0 rounded-full bg-disha-purple/30 dark:bg-disha-purple-light/30"
                        animate={{ scale: [1, 1.55], opacity: [0.65, 0] }}
                        transition={{ duration: 1.6, repeat: Infinity, ease: 'easeOut' }}
                      />
                    )}
                    <motion.span
                      animate={current ? { scale: 1.06 } : { scale: 1 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                      className={`relative flex h-7 w-7 items-center justify-center rounded-full ${
                        done
                          ? 'bg-emerald-500 text-white'
                          : current
                            ? 'bg-disha-purple text-white'
                            : 'border border-slate-300 dark:border-ink-600 bg-white dark:bg-ink-800 text-slate-400'
                      }`}
                    >
                      {done ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : current ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <span className="h-1.5 w-1.5 rounded-full bg-current" />
                      )}
                    </motion.span>
                  </span>
                  <div className="min-w-0 pt-0.5">
                    <p
                      className={`text-sm leading-snug transition-colors duration-200 ${
                        done
                          ? 'font-medium text-emerald-600 dark:text-emerald-400'
                          : current
                            ? 'font-bold text-slate-900 dark:text-white'
                            : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {item.label}
                    </p>
                    <AnimatePresence initial={false}>
                      {current && (
                        <motion.p
                          initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.22 }}
                          className="mt-0.5 text-xs text-slate-500 dark:text-slate-400"
                        >
                          {elapsedSec >= 60 && step === 3
                            ? 'थोड़ा धीरज रखें — AI सभी अध्याय व MCQs जोड़ रहा है'
                            : item.hint}
                        </motion.p>
                      )}
                    </AnimatePresence>
                  </div>
                </motion.div>
              )
            })}
          </div>

          {/* Calm Rotating Study Tip */}
          <div className="rounded-2xl border border-disha-purple/15 bg-disha-purple/6 dark:bg-disha-purple/12 px-3.5 py-2.5 text-left">
            <div className="flex items-start gap-2">
              <AppIcon name="video-notes" size={16} className="mt-0.5 shrink-0" />
              <div className="min-h-[34px] flex-1 overflow-hidden">
                <AnimatePresence mode="wait">
                  <motion.p
                    key={tipIndex}
                    initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                    transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                    className="text-xs leading-relaxed text-slate-700 dark:text-slate-200"
                  >
                    {PROCESSING_TIPS[tipIndex]}
                  </motion.p>
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Safe-Area Action Bar (replaces cramped Cancel behind BottomNav) */}
      <div
        className="shrink-0 border-t border-slate-100 dark:border-white/[0.08] bg-white/95 dark:bg-ink-900/95 px-5 pt-3"
        style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom, 0px))' }}
      >
        <div className="mx-auto flex w-full max-w-md items-center gap-2.5">
          <button
            type="button"
            onClick={onMinimize}
            className="flex min-h-[46px] flex-1 items-center justify-center rounded-xl border border-disha-purple/25 bg-disha-purple/8 dark:bg-disha-purple/20 px-4 text-sm font-bold text-disha-purple-deep dark:text-disha-purple-light active:scale-[0.98] cursor-pointer"
          >
            बैकग्राउंड में रखें
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="flex min-h-[46px] shrink-0 items-center justify-center rounded-xl border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-ink-800 hover:bg-slate-200 dark:hover:bg-ink-700 px-5 text-sm font-bold text-slate-700 dark:text-slate-200 active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
          >
            रद्द करो
          </button>
        </div>
      </div>
    </motion.div>
  )

  return typeof document !== 'undefined' ? createPortal(overlay, document.body) : overlay
}

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  compact = false,
}: {
  label: string
  value: T
  options: { value: T; label: string; hint?: string }[]
  onChange: (v: T) => void
  compact?: boolean
}) {
  return (
    <div role="group" aria-label={label}>
      <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">{label}</p>
      <div className="mt-1.5 flex gap-1.5 rounded-2xl bg-slate-100 dark:bg-ink-900 p-1 border border-[var(--disha-border-subtle)] dark:border-ink-700/80">
        {options.map((opt) => {
          const selected = value === opt.value
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onChange(opt.value)}
              aria-pressed={selected}
              className={`min-h-[44px] flex-1 min-w-0 rounded-xl px-2 py-1.5 text-center transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
                selected
                  ? 'bg-white dark:bg-ink-700 text-disha-purple-deep dark:text-disha-purple-light shadow-2xs ring-1 ring-disha-purple/25 dark:ring-disha-purple-light/30'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-white/50 dark:hover:bg-ink-800/50'
              }`}
            >
              <span className={`block text-xs truncate ${selected ? 'font-bold' : 'font-semibold'}`}>
                {opt.label}
              </span>
              {opt.hint && !compact && (
                <span className={`mt-0.5 block text-xs truncate ${selected ? 'text-slate-500 dark:text-slate-300' : 'text-[var(--disha-text-muted)] dark:text-slate-500'}`}>
                  {opt.hint}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function AIVideoNotesTab({
  onNavigateTab,
  onBack,
  personalGeminiKey,
}: {
  onNavigateTab?: (tab: ActiveTab) => void
  onBack?: () => void
  personalGeminiKey?: string
}) {
  const [view, setView] = React.useState<View>('home')
  const [records, setRecords] = React.useState<NoteRecord[]>([])
  const [active, setActive] = React.useState<NoteRecord | null>(null)
  const [link, setLink] = React.useState('')
  const [language, setLanguage] = React.useState<NotesLang>('hi')
  const [style, setStyle] = React.useState<NotesStyle>('detailed')
  const [mcqChoice, setMcqChoice] = React.useState<'10' | '20' | '30' | 'auto'>('auto')
  const [error, setError] = React.useState<string | null>(null)
  const [notice, setNotice] = React.useState<string | null>(null)
  const [noticeTone, setNoticeTone] = React.useState<'success' | 'warning'>('success')
  const showNotice = React.useCallback((message: string, tone: 'success' | 'warning' = 'success') => {
    setNoticeTone(tone)
    setNotice(message)
  }, [])
  const [step, setStep] = React.useState(0)
  const [elapsedSec, setElapsedSec] = React.useState(0)
  const [chunkProgress, setChunkProgress] = React.useState<string | null>(null)
  const [chunkCounts, setChunkCounts] = React.useState<{ done: number; total: number }>({ done: 0, total: 0 })
  const [search, setSearch] = React.useState('')
  const [langFilter, setLangFilter] = React.useState<'all' | NotesLang>('all')
  const [sortMode, setSortMode] = React.useState<'recent' | 'lowest_score' | 'most_mcqs'>('recent')
  const [attempts, setAttempts] = React.useState<Attempt[]>([])
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(null)
  const [practiceIndices, setPracticeIndices] = React.useState<number[]>([])
  const [lastResult, setLastResult] = React.useState<PracticeResultData | null>(null)
  const [previewMeta, setPreviewMeta] = React.useState<VideoPreviewMeta | null>(null)
  const [cachedMatch, setCachedMatch] = React.useState<NoteRecord | null>(null)
  const [processingTarget, setProcessingTarget] = React.useState<{ videoId?: string; title?: string } | null>(null)
  const [interruptedJob, setInterruptedJob] = React.useState<PersistedVideoNotesJob | null>(null)
  const [savedPartialCount, setSavedPartialCount] = React.useState(0)
  const [planEstimate, setPlanEstimate] = React.useState<VideoNotesEstimate | null>(null)
  const [isEstimating, setIsEstimating] = React.useState(false)
  const [manualDurationMin, setManualDurationMin] = React.useState<number>(0)
  const [userProfile, setUserProfile] = React.useState(() => loadUserProfile())
  const isLoggedIn = isProfileAuthenticated(userProfile)
  const userId = userProfile?.id || (userProfile as { uid?: string } | null)?.uid || 'guest'
  const [isPro, setIsPro] = React.useState<boolean>(() => isAdFreeEntitled(loadUserProfile()))
  const [coins, setCoins] = React.useState<number>(() => getVideoNotesCoins(userId))
  const [coinRules, setCoinRules] = React.useState(() => getVideoNotesCoinRules())
  const isUnlimitedAds = coinRules.dailyRewardedLimit <= 0
  const isAdLimitReached = !isUnlimitedAds && coinRules.dailyRewardedUsed >= coinRules.dailyRewardedLimit
  const [isWatchingAd, setIsWatchingAd] = React.useState(false)
  const [printOptions, setPrintOptions] = React.useState<NotesPrintOptions>(() => loadPrintOptions())
  const [isPreparingPrint, setIsPreparingPrint] = React.useState(false)

  const updatePrintOption = <K extends keyof NotesPrintOptions>(
    key: K,
    value: NotesPrintOptions[K]
  ) => {
    setPrintOptions((prev) => {
      const next = { ...prev, [key]: value }
      savePrintOptions(next)
      return next
    })
  }

  React.useEffect(() => {
    const syncAll = () => {
      const latestProfile = loadUserProfile()
      const latestId = latestProfile?.id || (latestProfile as { uid?: string } | null)?.uid || 'guest'
      setUserProfile(latestProfile)
      setIsPro(isAdFreeEntitled(latestProfile))
      setCoinRules(getVideoNotesCoinRules())
      setCoins(getVideoNotesCoins(latestId))
    }
    const handleCoinsUpdated = (e: Event) => {
      const detail = (e as CustomEvent<{ userId?: string; balance?: number }>).detail
      if (!detail || detail.userId === userId) {
        setCoins(getVideoNotesCoins(userId))
      }
    }
    syncAll()
    void fetchAdMobConfigFromCloud().then(() => {
      setCoinRules(getVideoNotesCoinRules())
    }).catch(() => {})
    void syncCoinWalletFromCloud(userId).then((bal) => {
      setCoins(bal)
    }).catch(() => {})

    window.addEventListener('disha_admob_config_changed', syncAll)
    window.addEventListener('disha_subscription_updated', syncAll)
    window.addEventListener('disha_features_updated', syncAll)
    window.addEventListener('disha_vip_program_updated', syncAll)
    window.addEventListener('disha_profile_updated', syncAll)
    window.addEventListener('disha_coins_updated', handleCoinsUpdated)
    return () => {
      window.removeEventListener('disha_admob_config_changed', syncAll)
      window.removeEventListener('disha_subscription_updated', syncAll)
      window.removeEventListener('disha_features_updated', syncAll)
      window.removeEventListener('disha_vip_program_updated', syncAll)
      window.removeEventListener('disha_profile_updated', syncAll)
      window.removeEventListener('disha_coins_updated', handleCoinsUpdated)
    }
  }, [userId])

  const refresh = React.useCallback(async () => {
    const [nextNotes, nextAttempts] = await Promise.all([listNotes(), listAttempts()])
    setRecords(nextNotes)
    setAttempts(nextAttempts)
  }, [])

  React.useEffect(() => {
    void refresh()
  }, [refresh])

  // Subscribe to module-level background runner (survives in-app tab switches,
  // browser backgrounding, and screen lock; instantly re-attaches on remount).
  React.useEffect(() => {
    const unsubscribe = subscribeVideoNotesJob((snap) => {
      if (snap.status === 'running') {
        setView('processing')
        setStep(snap.step)
        setElapsedSec(snap.elapsedSec)
        setChunkProgress(snap.chunkProgress)
        setChunkCounts({ done: snap.doneChunks, total: snap.totalChunks })
        setProcessingTarget(
          snap.videoId || snap.title ? { videoId: snap.videoId, title: snap.title } : null
        )
        setInterruptedJob(null)
        setError(null)
        return
      }
      if (snap.status === 'completed' && snap.record) {
        const doneRecord = snap.record
        const doneNotice = snap.notice
        clearFinishedVideoNotesJob()
        setProcessingTarget(null)
        setChunkProgress(null)
        setChunkCounts({ done: 0, total: 0 })
        setInterruptedJob(null)
        setCoins(getVideoNotesCoins(userId))
        setCoinRules(getVideoNotesCoinRules())
        void refresh()
        setActive(doneRecord)
        if (doneNotice) showNotice(doneNotice, 'success')
        setView('notes')
        void maybeShowVideoNotesInterstitial(isPro)
        return
      }
      if (snap.status === 'error') {
        const msg = snap.error
        clearFinishedVideoNotesJob()
        setProcessingTarget(null)
        setChunkProgress(null)
        setChunkCounts({ done: 0, total: 0 })
        if (msg) setError(msg)
        setView('home')
      }
    })
    return unsubscribe
  }, [isPro, refresh, userId])

  // If the OS killed the tab mid-generation before completion, check whether
  // notes actually finished saving; otherwise offer a 1-tap Resume banner
  // that preserves any already-completed chunks.
  React.useEffect(() => {
    const pending = getInterruptedVideoNotesJob()
    if (!pending) return
    let cancelled = false
    void findCachedNote(
      pending.videoId,
      pending.options.language,
      pending.options.style,
      pending.options.mcqCount
    ).then(async (hit) => {
      if (cancelled) return
      if (hit) {
        clearInterruptedVideoNotesJob()
        setSavedPartialCount(0)
        void refresh()
        showNotice('बैकग्राउंड में आपके पिछले नोट्स तैयार हो गए थे — नीचे से तुरंत खोलें!', 'success')
      } else {
        const partial = await getSavedPartialChunks(pending.videoId, pending.options)
        if (cancelled) return
        const count = partial?.chunks ? Object.keys(partial.chunks).length : 0
        setSavedPartialCount(count)
        setInterruptedJob(pending)
      }
    })
    return () => {
      cancelled = true
    }
  }, [refresh])

  // Consume YouTube links shared directly from the YouTube app or browser Share Sheet.
  React.useEffect(() => {
    const applyShared = (payload: SharedYouTubePayload) => {
      if (!payload?.url) return
      setLink(payload.url)
      setError(null)
      setManualDurationMin(0)
      if (payload.title) {
        setPreviewMeta((prev) => prev || { title: payload.title! })
      }
      if (view !== 'processing') {
        setView('home')
      }
      showNotice('YouTube से लिंक प्राप्त हुआ — नीचे से तुरंत नोट्स बनाएँ!', 'success')
    }

    const pending = consumePendingSharedYouTube()
    if (pending) {
      applyShared(pending)
    }

    const onShared = (e: Event) => {
      const detail = (e as CustomEvent<SharedYouTubePayload>).detail
      if (detail?.url) {
        // Consume storage key so subsequent remounts don't re-apply it.
        consumePendingSharedYouTube()
        applyShared(detail)
      }
    }
    window.addEventListener(SHARED_YOUTUBE_EVENT, onShared)
    return () => window.removeEventListener(SHARED_YOUTUBE_EVENT, onShared)
  }, [showNotice, view])

  const parsedLink = React.useMemo(() => parseYouTubeUrl(link), [link])
  const parsedPlaylist = React.useMemo(() => (!parsedLink ? parseYouTubePlaylistUrl(link) : null), [link, parsedLink])
  const hasInvalidNonEmptyLink = link.trim().length > 6 && !parsedLink && !parsedPlaylist

  // Fetch public YouTube title/channel via oEmbed (best-effort, no API key needed)
  React.useEffect(() => {
    const videoId = parsedLink?.videoId
    if (!videoId) {
      setPreviewMeta(null)
      return
    }
    let cancelled = false
    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`,
          { signal: controller.signal }
        )
        if (!res.ok) return
        const data = (await res.json()) as { title?: string; author_name?: string }
        if (!cancelled && data?.title) {
          setPreviewMeta({ title: data.title, author: data.author_name })
        }
      } catch {
        // Silent fallback — preview still shows thumbnail & ID
      }
    }, 300)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [parsedLink?.videoId])

  // Fetch lightweight plan estimate (duration, chunk count, estimated time & coins)
  // for logged-in users before they tap Generate.
  React.useEffect(() => {
    const videoId = parsedLink?.videoId
    setManualDurationMin(0)
    if (!videoId || !isLoggedIn || Boolean(personalGeminiKey?.trim())) {
      setPlanEstimate(null)
      setIsEstimating(false)
      return
    }
    let cancelled = false
    const controller = new AbortController()
    setIsEstimating(true)
    const timer = window.setTimeout(() => {
      const mcqCount: McqCountPref = mcqChoice === 'auto' ? 'auto' : Number(mcqChoice)
      void estimateVideoNotesPlan(videoId, { language, style, mcqCount }, controller.signal).then(
        (res) => {
          if (cancelled) return
          setPlanEstimate(res)
          setIsEstimating(false)
        }
      )
    }, 450)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [parsedLink?.videoId, isLoggedIn, personalGeminiKey])

  // Check if notes for this exact video + options are already saved on device
  React.useEffect(() => {
    const videoId = parsedLink?.videoId
    if (!videoId) {
      setCachedMatch(null)
      return
    }
    let cancelled = false
    const mcqCount: McqCountPref = mcqChoice === 'auto' ? 'auto' : Number(mcqChoice)
    void findCachedNote(videoId, language, style, mcqCount).then((hit) => {
      if (!cancelled) setCachedMatch(hit)
    })
    return () => {
      cancelled = true
    }
  }, [parsedLink?.videoId, language, style, mcqChoice, records])

  const availableLanguages = React.useMemo(() => {
    const set = new Set<NotesLang>()
    for (const r of records) set.add(r.data.language)
    return Array.from(set)
  }, [records])

  const attemptStatsByNoteId = React.useMemo(() => {
    const map = new Map<string, { bestPct: number; bestScore: number; bestTotal: number; count: number }>()
    for (const att of attempts) {
      if (!att?.notesId || !att.total || att.total <= 0) continue
      const pct = Math.round((att.score / att.total) * 100)
      const prev = map.get(att.notesId)
      if (!prev) {
        map.set(att.notesId, { bestPct: pct, bestScore: att.score, bestTotal: att.total, count: 1 })
      } else {
        const better = pct > prev.bestPct || (pct === prev.bestPct && att.total > prev.bestTotal)
        map.set(att.notesId, {
          bestPct: better ? pct : prev.bestPct,
          bestScore: better ? att.score : prev.bestScore,
          bestTotal: better ? att.total : prev.bestTotal,
          count: prev.count + 1,
        })
      }
    }
    return map
  }, [attempts])

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = records.filter((r) => {
      if (langFilter !== 'all' && r.data.language !== langFilter) return false
      if (!q) return true
      return r.data.title.toLowerCase().includes(q) || (r.data.channel || '').toLowerCase().includes(q)
    })
    if (sortMode === 'most_mcqs') {
      return [...list].sort((a, b) => b.data.mcqs.length - a.data.mcqs.length)
    }
    if (sortMode === 'lowest_score') {
      return [...list].sort((a, b) => {
        const sa = attemptStatsByNoteId.get(a.id)?.bestPct ?? 101
        const sb = attemptStatsByNoteId.get(b.id)?.bestPct ?? 101
        if (sa !== sb) return sa - sb
        return b.createdAt.localeCompare(a.createdAt)
      })
    }
    return list
  }, [records, search, langFilter, sortMode, attemptStatsByNoteId])

  const goHomeTab = () => {
    // Switching away keeps any active background generation running uninterrupted.
    if (view !== 'home' && view !== 'processing') {
      setView('home')
      setError(null)
      return
    }
    if (onBack) onBack()
    else onNavigateTab?.('home')
  }

  useBackHandler(view !== 'home', () => {
    if (view === 'processing') {
      if (onBack) onBack()
      else onNavigateTab?.('home')
      return
    }
    setView('home')
    setError(null)
  })

  const estDurationSec = React.useMemo(() => {
    if (planEstimate?.durationSec && planEstimate.durationSec > 0) return planEstimate.durationSec
    if (manualDurationMin > 0) return manualDurationMin * 60
    return 0
  }, [planEstimate?.durationSec, manualDurationMin])

  const estCoinCost = React.useMemo(() => {
    if (cachedMatch || isPro || personalGeminiKey?.trim() || !coinRules.requireCoins) return 0
    return calculateVideoCoinCost(estDurationSec, coinRules.minutesPerCoin)
  }, [cachedMatch, isPro, personalGeminiKey, coinRules.requireCoins, coinRules.minutesPerCoin, estDurationSec])

  const estTimeRange = React.useMemo(() => {
    const mcqCount: McqCountPref = mcqChoice === 'auto' ? 'auto' : Number(mcqChoice)
    const { minSec, maxSec } = estimateProcessingSeconds({
      durationSec: estDurationSec,
      chunkCount: planEstimate?.hasCaptions ? planEstimate.chunkCount : 0,
      style,
      mcqCount,
    })
    return formatEstimateRange(minSec, maxSec)
  }, [estDurationSec, planEstimate?.hasCaptions, planEstimate?.chunkCount, style, mcqChoice])

  const launchJob = (params: {
    videoId: string
    url: string
    title?: string
    channel?: string
    options: GenerateOptions
    resumeFromPartial?: boolean
    estimatedDurationSec?: number
  }) => {
    setError(null)
    setNotice(null)
    setInterruptedJob(null)
    setSavedPartialCount(0)
    startBackgroundVideoNotesJob({
      ...params,
      userId,
      isPro,
      personalKey: personalGeminiKey,
    })
  }

  const handleGenerate = async (forceRegenerate = false) => {
    if (view === 'processing') return
    if (!isLoggedIn) {
      setError('Video Notes banane ke liye pehle login karein.')
      window.dispatchEvent(new CustomEvent('open_login_modal'))
      return
    }
    const parsed = parseYouTubeUrl(link)
    if (!parsed) {
      if (parseYouTubePlaylistUrl(link)) {
        setError('यह प्लेलिस्ट लिंक है — कृपया किसी एक वीडियो का लिंक कॉपी करके यहाँ डालें।')
      } else {
        setError('सही YouTube लिंक डालो — जैसे https://www.youtube.com/watch?v=… या youtu.be/… वाला लिंक।')
      }
      return
    }
    const mcqCount: McqCountPref = mcqChoice === 'auto' ? 'auto' : Number(mcqChoice)
    const options: GenerateOptions = { language, style, mcqCount }

    if (!forceRegenerate) {
      const cached = await findCachedNote(parsed.videoId, language, style, mcqCount)
      if (cached) {
        setActive(cached)
        showNotice('यह वीडियो पहले ही नोट्स में बना हुआ है — दोबारा समय नहीं लगा (0 कॉइन)।', 'success')
        setView('notes')
        return
      }
    }

    if (!isPro && !personalGeminiKey?.trim() && coinRules.requireCoins && coins < 1) {
      setError(
        coinRules.rewardedEnabled
          ? `नोट्स बनाने के लिए कम से कम 1 कॉइन चाहिए। पूरा वीडियो Ad देखकर +${coinRules.coinsPerRewardedAd} मुफ्त कॉइन्स प्राप्त करें।`
          : 'नोट्स बनाने के लिए कम से कम 1 कॉइन चाहिए। अभी Ad रिवॉर्ड एडमिन द्वारा बंद है।'
      )
      return
    }

    launchJob({
      videoId: parsed.videoId,
      url: `https://www.youtube.com/watch?v=${parsed.videoId}`,
      title: previewMeta?.title,
      channel: previewMeta?.author,
      options,
      estimatedDurationSec: estDurationSec > 0 ? estDurationSec : undefined,
    })
  }

  const handleRegenerateNote = (record: NoteRecord) => {
    if (!record || record.videoId.startsWith('disha_')) return
    if (!isLoggedIn) {
      setError('Video Notes दोबारा बनाने के लिए पहले लॉगिन करें।')
      window.dispatchEvent(new CustomEvent('open_login_modal'))
      return
    }
    if (!isPro && !personalGeminiKey?.trim() && coinRules.requireCoins && coins < 1) {
      setView('home')
      setLink(`https://www.youtube.com/watch?v=${record.videoId}`)
      setError(
        coinRules.rewardedEnabled
          ? `दोबारा बनाने के लिए कम से कम 1 कॉइन चाहिए। Short Ad देखकर +${coinRules.coinsPerRewardedAd} कॉइन्स प्राप्त करें।`
          : 'दोबारा बनाने के लिए कम से कम 1 कॉइन चाहिए।'
      )
      return
    }
    const opts: GenerateOptions = {
      language: record.data.language,
      style: record.data.style,
      mcqCount: mcqChoice === 'auto' ? 'auto' : Number(mcqChoice),
    }
    launchJob({
      videoId: record.videoId,
      url: `https://www.youtube.com/watch?v=${record.videoId}`,
      title: record.data.title,
      channel: record.data.channel,
      options: opts,
      estimatedDurationSec: record.data.durationSec || undefined,
    })
  }

  const handleResumeInterrupted = () => {
    if (!interruptedJob) return
    if (!isLoggedIn) {
      setError('Video Notes resume karne ke liye pehle login karein.')
      window.dispatchEvent(new CustomEvent('open_login_modal'))
      return
    }
    setLink(interruptedJob.url)
    setLanguage(interruptedJob.options.language)
    setStyle(interruptedJob.options.style)
    setMcqChoice(
      interruptedJob.options.mcqCount === 'auto'
        ? 'auto'
        : (String(interruptedJob.options.mcqCount) as '10' | '20' | '30' | 'auto')
    )
    launchJob({
      videoId: interruptedJob.videoId,
      url: interruptedJob.url,
      title: interruptedJob.title,
      channel: interruptedJob.channel,
      options: interruptedJob.options,
      resumeFromPartial: true,
    })
  }

  const handleWatchAdForCoins = async () => {
    if (isWatchingAd) return
    if (!isLoggedIn) {
      showNotice('Coins save karne ke liye pehle login karein.', 'warning')
      window.dispatchEvent(new CustomEvent('open_login_modal'))
      return
    }
    const latestRules = getVideoNotesCoinRules()
    setCoinRules(latestRules)
    if (!latestRules.rewardedEnabled) {
      showNotice('Rewarded ads abhi admin dwara paused hain.', 'warning')
      return
    }
    const latestUnlimited = latestRules.dailyRewardedLimit <= 0
    if (!latestUnlimited && latestRules.dailyRewardedUsed >= latestRules.dailyRewardedLimit) {
      showNotice(`Aaj ki ad limit (${latestRules.dailyRewardedLimit}/${latestRules.dailyRewardedLimit}) puri ho gayi. Kal dobara try karo.`, 'warning')
      return
    }
    setIsWatchingAd(true)
    try {
      const outcome = await triggerRewardedAdDetailed(
        'video_notes_coins',
        (amount) => {
          const prevBal = getVideoNotesCoins(userId)
          const earned = amount || latestRules.coinsPerRewardedAd
          void addVideoNotesCoinsAsync(earned, userId).then((next) => {
            setCoins(next)
            setCoinRules(getVideoNotesCoinRules())
            const credited = Math.max(0, next - prevBal)
            if (credited > 0) {
              setError(null)
              showNotice(`Reward Unlocked! +${credited} coins mile • Balance: ${next} coins`, 'success')
            } else {
              showNotice(`Reward abhi verify nahi hua. Balance: ${next} coins`, 'warning')
            }
          })
        },
        isPro,
        userId
      )
      if (!outcome.shown) {
        const refreshedRules = getVideoNotesCoinRules()
        setCoinRules(refreshedRules)
        const refreshedUnlimited = refreshedRules.dailyRewardedLimit <= 0
        showNotice(
          outcome.message ||
            (!refreshedUnlimited && refreshedRules.dailyRewardedUsed >= refreshedRules.dailyRewardedLimit
              ? `Aaj ki ad limit (${refreshedRules.dailyRewardedLimit}/${refreshedRules.dailyRewardedLimit}) puri ho gayi.`
              : 'Abhi video ad available nahi hai. Thodi der baad try karo.'),
          'warning'
        )
      }
    } catch {
      showNotice('Video ad load nahi ho saka. Thodi der baad dobara try karo.', 'warning')
    } finally {
      setIsWatchingAd(false)
    }
  }

  const handleDemo = () => {
    setError(null)
    setNotice(null)
    startBackgroundVideoNotesJob({
      videoId: 'disha_demo01',
      url: 'https://www.youtube.com/watch?v=disha_demo01',
      title: 'डेमो नोट्स तैयार हो रहे हैं…',
      options: { language, style, mcqCount: mcqChoice === 'auto' ? 'auto' : Number(mcqChoice) },
      userId,
      isPro,
      isDemo: true,
    })
  }

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText()
      if (text.trim()) {
        setLink(text.trim())
        setError(null)
      } else {
        showNotice('क्लिपबोर्ड खाली है — पहले YouTube वीडियो का लिंक कॉपी करो।', 'warning')
      }
    } catch {
      showNotice('इस डिवाइस पर ऑटो-पेस्ट नहीं हो पा रहा — लिंक हाथ से डालो।', 'warning')
    }
  }

  const handleDelete = async (id: string) => {
    await deleteNote(id)
    setConfirmDeleteId(null)
    await refresh()
    if (active?.id === id) {
      setActive(null)
      setView('home')
    }
  }

  const openPractice = (indices?: number[]) => {
    if (!active) return
    setPracticeIndices(indices && indices.length ? indices : active.data.mcqs.map((_, i) => i))
    setLastResult(null)
    setView('practice')
  }

  const handlePracticeComplete = async (result: PracticeResultData) => {
    if (!active) return
    const score = result.indices.length - result.wrongPositions.length
    await saveAttempt({
      notesId: active.id,
      score,
      total: result.indices.length,
      answers: result.answers,
      wrong: result.wrongPositions,
      durationSec: result.durationSec,
      questionIndices: result.indices,
      createdAt: new Date().toISOString(),
    })
    void refresh()
    setLastResult(result)
    setView('result')
  }

  const langLabel = (lang: NotesLang) => (lang === 'hi' ? 'हिंदी' : lang === 'en' ? 'English' : 'Hinglish')

  const resultCorrect = lastResult ? lastResult.indices.length - lastResult.wrongPositions.length : 0
  const resultTotal = lastResult?.indices.length ?? 0
  const resultFrac = resultTotal > 0 ? resultCorrect / resultTotal : 0
  const resultPct = Math.round(resultFrac * 100)
  const RING_C = 2 * Math.PI * 52
  const processingPct = computeProcessingPct(elapsedSec, chunkCounts.done, chunkCounts.total)

  return (
    <div className="min-h-full bg-[var(--disha-bg-canvas)] dark:bg-ink-900 text-slate-900 dark:text-slate-50">
      {/* Sticky App Header — Home view only (sub-views carry their own headers) */}
      {view === 'home' && (
        <header className="sticky top-0 z-30 bg-white dark:bg-ink-900 border-b border-[var(--disha-border-subtle)] dark:border-ink-700/80 pt-[env(safe-area-inset-top,0px)]">
          <div className="mx-auto flex min-h-14 w-full max-w-5xl items-center justify-between gap-2 px-3 sm:px-6 lg:px-8 py-1.5">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={goHomeTab}
                aria-label="Back"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-ink-800 transition-ui active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-500/10 border border-rose-500/20">
                  <AppIcon name="youtube" size={22} />
                </span>
                <div className="min-w-0">
                  <h1 className="truncate font-hindi text-base sm:text-lg font-bold leading-tight tracking-tight text-slate-900 dark:text-white">
                    Video Notes AI
                  </h1>
                  <p className="hidden sm:block truncate text-xs text-slate-500 dark:text-slate-400">
                    YouTube link se smart notes, MCQ &amp; PDF
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {!isPro && coinRules.requireCoins ? (
                coinRules.rewardedEnabled ? (
                  <button
                    type="button"
                    onClick={() => void handleWatchAdForCoins()}
                    disabled={isWatchingAd}
                    title={`Short Ad dekhein aur +${coinRules.coinsPerRewardedAd} coins paao`}
                    aria-label={`${coins} coins — watch short ad for +${coinRules.coinsPerRewardedAd} coins`}
                    className="flex min-h-[40px] items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/10 px-3 text-xs font-bold text-amber-800 dark:text-amber-300 transition-ui hover:bg-amber-500/15 active:scale-95 disabled:opacity-60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                  >
                    <Coins className="h-4 w-4 text-amber-500 shrink-0" />
                    <span className="tabular-nums">{coins}</span>
                  </button>
                ) : (
                  <span
                    aria-label={`${coins} coins available`}
                    className="flex min-h-[40px] items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/10 px-3 text-xs font-bold text-amber-800 dark:text-amber-300"
                  >
                    <Coins className="h-4 w-4 text-amber-500 shrink-0" />
                    <span className="tabular-nums">{coins}</span>
                  </span>
                )
              ) : isPro ? (
                <span className="inline-flex min-h-[36px] items-center gap-1 rounded-full bg-disha-purple/10 dark:bg-disha-purple/20 border border-disha-purple/25 px-3 text-xs font-bold text-disha-purple dark:text-disha-purple-light">
                  <AppIcon name="vip-crown" size={16} /> PRO
                </span>
              ) : null}
              <button
                type="button"
                onClick={() => void handleDemo()}
                className="min-h-[40px] shrink-0 rounded-full border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-ui hover:border-disha-purple/40 hover:text-disha-purple dark:hover:text-disha-purple-light active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              >
                Demo
              </button>
            </div>
          </div>
        </header>
      )}

      <div className="mx-auto w-full max-w-5xl px-3.5 sm:px-6 lg:px-8 pt-3 sm:pt-5 pb-10">
        {notice && view !== 'processing' && (
          <div
            role={noticeTone === 'warning' ? 'alert' : 'status'}
            className={
              noticeTone === 'warning'
                ? 'mb-4 flex items-start gap-2.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 px-3.5 py-3 text-xs font-medium text-amber-900 dark:text-amber-200'
                : 'mb-4 flex items-start gap-2.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 px-3.5 py-3 text-xs font-medium text-emerald-800 dark:text-emerald-200'
            }
          >
            {noticeTone === 'warning' ? (
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
            )}
            <span className="flex-1 leading-relaxed">{notice}</span>
            <button
              type="button"
              aria-label="Dismiss notice"
              onClick={() => setNotice(null)}
              className={
                noticeTone === 'warning'
                  ? 'flex h-7 w-7 -mr-1 -my-0.5 shrink-0 items-center justify-center rounded-lg text-amber-700 dark:text-amber-300 hover:bg-amber-500/15 cursor-pointer'
                  : 'flex h-7 w-7 -mr-1 -my-0.5 shrink-0 items-center justify-center rounded-lg text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15 cursor-pointer'
              }
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {view === 'home' && (
          <div className="space-y-6">
            {interruptedJob && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-amber-500/35 bg-amber-50/80 dark:bg-amber-950/25 p-3.5 sm:p-4"
              >
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <RotateCcw className="mt-0.5 h-4.5 w-4.5 shrink-0 text-amber-600 dark:text-amber-400" />
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                      {savedPartialCount > 0
                        ? `पिछला नोट्स अधूरा था — ${savedPartialCount}${interruptedJob.totalChunks > 0 ? `/${interruptedJob.totalChunks}` : ''} हिस्से सेव हैं!`
                        : 'Pichla video notes adhoora reh gaya tha'}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-slate-600 dark:text-slate-300">
                      {interruptedJob.title || interruptedJob.url}
                      {savedPartialCount > 0
                        ? ' · Resume पर केवल बचे हुए हिस्से बनेंगे'
                        : interruptedJob.totalChunks > 1 && interruptedJob.doneChunks > 0
                          ? ` · ${interruptedJob.doneChunks}/${interruptedJob.totalChunks} parts`
                          : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleResumeInterrupted}
                    className="min-h-[40px] rounded-xl bg-disha-purple hover:bg-disha-purple-deep px-3.5 text-xs font-bold text-white transition-ui cursor-pointer"
                  >
                    {savedPartialCount > 0 ? 'वहीं से जारी रखें' : 'Resume'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      clearInterruptedVideoNotesJob()
                      setInterruptedJob(null)
                      setSavedPartialCount(0)
                    }}
                    aria-label="Discard interrupted job"
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 text-slate-500 dark:text-slate-300 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Hero Intro + Responsive 2-col Generator Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start">
              {/* LEFT: Primary Generator Workspace */}
              <section className="lg:col-span-7 rounded-[24px] border border-[var(--disha-border-subtle)] dark:border-ink-600 bg-white dark:bg-ink-800 p-4 sm:p-6 shadow-card space-y-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-full bg-disha-purple/10 dark:bg-disha-purple/20 px-2.5 py-0.5 text-xs font-semibold text-disha-purple-deep dark:text-disha-purple-light">
                      <AppIcon name="video-notes" size={14} /> AI Study Notes
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 dark:bg-ink-700 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                      <FileText className="h-3 w-3" /> A4 PDF
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 dark:bg-ink-700 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                      <Layers className="h-3 w-3" /> Chapters &amp; MCQ
                    </span>
                  </div>
                  <h2 className="font-hindi text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white leading-snug">
                    YouTube class se topper-style notes banao
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                    Video link paste karo — kuch hi minutes me summary, tables, key points aur practice MCQs ready.
                  </p>
                </div>

                {/* Unified YouTube Link Input */}
                <div className="space-y-1.5">
                  <label htmlFor="ai-videonotes-link" className="text-xs font-semibold text-slate-600 dark:text-slate-300 block">
                    YouTube Video Link
                  </label>
                  <div
                    className={`flex items-center gap-2 rounded-2xl border p-1.5 pl-3.5 transition-ui ${
                      hasInvalidNonEmptyLink || parsedPlaylist
                        ? 'border-amber-400 dark:border-amber-500/70 bg-amber-50/40 dark:bg-amber-950/20 focus-within:ring-2 focus-within:ring-amber-400/20'
                        : parsedLink
                          ? 'border-emerald-400/80 dark:border-emerald-500/60 bg-emerald-50/30 dark:bg-emerald-950/15 focus-within:ring-2 focus-within:ring-emerald-400/20'
                          : 'border-slate-200 dark:border-ink-600 bg-slate-50/80 dark:bg-ink-900/90 focus-within:border-disha-purple focus-within:bg-white dark:focus-within:bg-ink-900 focus-within:ring-2 focus-within:ring-disha-purple/15'
                    }`}
                  >
                    {parsedLink ? (
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
                    ) : (
                      <AppIcon name="youtube" size={22} />
                    )}
                    <input
                      id="ai-videonotes-link"
                      type="url"
                      inputMode="url"
                      enterKeyHint="go"
                      aria-label="YouTube video link"
                      aria-invalid={hasInvalidNonEmptyLink || Boolean(parsedPlaylist)}
                      value={link}
                      onChange={(e) => {
                        setLink(e.target.value)
                        if (error) setError(null)
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          void handleGenerate()
                        }
                      }}
                      placeholder="https://youtube.com/watch?v=... or youtu.be/..."
                      className="min-h-[44px] min-w-0 flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 outline-none"
                    />
                    {link.trim() ? (
                      <button
                        type="button"
                        onClick={() => {
                          setLink('')
                          setError(null)
                          setPreviewMeta(null)
                          setCachedMatch(null)
                        }}
                        aria-label="Clear link"
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-500 transition-ui hover:bg-slate-200/70 dark:hover:bg-ink-700 hover:text-slate-800 dark:hover:text-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handlePaste()}
                        className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 px-3.5 text-xs font-bold text-slate-700 dark:text-slate-200 shadow-2xs transition-ui hover:border-disha-purple/40 hover:text-disha-purple dark:hover:text-disha-purple-light active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                      >
                        <ClipboardPaste className="h-4 w-4" /> Paste
                      </button>
                    )}
                  </div>

                  {parsedPlaylist && (
                    <p className="flex items-center gap-1.5 px-1 text-xs font-medium text-amber-700 dark:text-amber-300">
                      <Info className="h-3.5 w-3.5 shrink-0" />
                      Yeh playlist link hai — kisi single video ka link paste karo.
                    </p>
                  )}
                  {hasInvalidNonEmptyLink && (
                    <p className="flex items-center gap-1.5 px-1 text-xs font-medium text-amber-700 dark:text-amber-300">
                      <Info className="h-3.5 w-3.5 shrink-0" />
                      Valid YouTube link nahi mila — Watch, youtu.be, Shorts ya Live link daalo.
                    </p>
                  )}
                </div>

                {/* Rich Instant Video Preview + Upfront Time & Coin Estimate */}
                {parsedLink && (
                  <div className="space-y-2.5 rounded-2xl border border-emerald-500/30 bg-emerald-50/40 dark:bg-emerald-950/20 p-3">
                    <div className="flex items-center gap-3">
                      <div className="relative aspect-video w-28 sm:w-32 shrink-0 overflow-hidden rounded-xl bg-slate-200 dark:bg-ink-700">
                        <YouTubeThumbnailImg
                          videoId={parsedLink.videoId}
                          alt={previewMeta?.title || 'YouTube video thumbnail'}
                          eager
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute inset-0 flex items-center justify-center bg-black/25 text-white">
                          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-black/50">
                            <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
                          </span>
                        </span>
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="line-clamp-2 font-hindi text-xs sm:text-sm font-semibold leading-snug text-slate-900 dark:text-white">
                          {previewMeta?.title || 'YouTube video ready'}
                        </p>
                        <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                          {previewMeta?.author ? previewMeta.author : <span className="tabular-nums">ID: {parsedLink.videoId}</span>}
                        </p>
                        {cachedMatch ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                            <Check className="h-3 w-3" /> Already Saved (0 Coin)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-white/80 dark:bg-ink-800 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                            <CheckCircle2 className="h-3 w-3" /> Link verified
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Upfront Duration / Estimated Time / Coin Cost Strip */}
                    {!cachedMatch && (
                      <div className="space-y-2 rounded-xl border border-emerald-500/20 bg-white/85 dark:bg-ink-900/70 p-2.5">
                        <div className="grid grid-cols-3 gap-2 text-center">
                          <div className="rounded-lg bg-slate-50 dark:bg-ink-800/80 px-1.5 py-2">
                            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">अवधि</p>
                            <p className="mt-0.5 text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                              {isEstimating ? (
                                <span className="inline-flex items-center gap-1 text-slate-500">
                                  <Loader2 className="h-3 w-3 animate-spin" /> जाँच…
                                </span>
                              ) : estDurationSec > 0 ? (
                                `~${formatDuration(estDurationSec, 'hi')}`
                              ) : (
                                'अनुमानित चुनें'
                              )}
                            </p>
                          </div>
                          <div className="rounded-lg bg-slate-50 dark:bg-ink-800/80 px-1.5 py-2">
                            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">समय</p>
                            <p className="mt-0.5 text-xs font-bold text-disha-purple-deep dark:text-disha-purple-light tabular-nums">
                              {estTimeRange}
                            </p>
                          </div>
                          <div
                            className={`rounded-lg px-1.5 py-2 ${
                              estCoinCost > 0 && isLoggedIn && coins < estCoinCost
                                ? 'bg-amber-500/15'
                                : 'bg-slate-50 dark:bg-ink-800/80'
                            }`}
                          >
                            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">लागत</p>
                            <p
                              className={`mt-0.5 text-xs font-bold tabular-nums ${
                                estCoinCost === 0
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : isLoggedIn && coins < estCoinCost
                                    ? 'text-amber-700 dark:text-amber-300'
                                    : 'text-slate-900 dark:text-white'
                              }`}
                            >
                              {isPro
                                ? '0 (PRO)'
                                : personalGeminiKey?.trim()
                                  ? '0 (Key)'
                                  : !coinRules.requireCoins
                                    ? '0 (Free)'
                                    : estDurationSec > 0
                                      ? `${estCoinCost} कॉइन`
                                      : '1+ कॉइन'}
                            </p>
                          </div>
                        </div>

                        {planEstimate?.hasCaptions && planEstimate.chunkCount > 1 && (
                          <p className="flex items-center justify-center gap-1.5 text-[11.5px] font-medium text-emerald-700 dark:text-emerald-300">
                            <Layers className="h-3.5 w-3.5 shrink-0" />
                            कैप्शन उपलब्ध · {planEstimate.chunkCount} हिस्सों में (कोई समय सीमा नहीं)
                          </p>
                        )}

                        {!isEstimating && !planEstimate?.durationSec && (
                          <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              वीडियो लंबाई चुनें (अनुमान के लिए):
                            </span>
                            <div className="flex flex-wrap items-center gap-1">
                              {[15, 30, 60, 120, 180].map((mins) => (
                                <button
                                  key={mins}
                                  type="button"
                                  onClick={() => setManualDurationMin((prev) => (prev === mins ? 0 : mins))}
                                  aria-pressed={manualDurationMin === mins}
                                  className={`min-h-[30px] rounded-full px-2 text-[11px] font-bold tabular-nums transition-ui cursor-pointer ${
                                    manualDurationMin === mins
                                      ? 'bg-disha-purple text-white'
                                      : 'border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 text-slate-600 dark:text-slate-300 hover:border-disha-purple/40'
                                  }`}
                                >
                                  {mins >= 60 ? `${mins / 60}h` : `${mins}m`}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {isLoggedIn && !isPro && !personalGeminiKey?.trim() && coinRules.requireCoins && estCoinCost > coins && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-500/12 border border-amber-500/30 px-2.5 py-2 text-[11.5px] text-amber-900 dark:text-amber-200">
                            <span>
                              बैलेंस कम है (<strong className="tabular-nums">{coins}/{estCoinCost}</strong> कॉइन)
                            </span>
                            {coinRules.rewardedEnabled && !isAdLimitReached && (
                              <button
                                type="button"
                                onClick={() => void handleWatchAdForCoins()}
                                disabled={isWatchingAd}
                                className="inline-flex min-h-[30px] items-center gap-1 rounded-lg bg-amber-500 hover:bg-amber-600 px-2.5 text-[11px] font-bold text-white cursor-pointer disabled:opacity-60"
                              >
                                <Video className="h-3 w-3" /> +{coinRules.coinsPerRewardedAd} कॉइन
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Custom Options */}
                <div className="space-y-3.5 pt-0.5">
                  <Segmented
                    label="Notes Language"
                    value={language}
                    options={[
                      { value: 'hi', label: 'हिंदी' },
                      { value: 'en', label: 'English' },
                      { value: 'hinglish', label: 'Hinglish' },
                    ]}
                    onChange={(v) => setLanguage(v)}
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <Segmented
                      label="Notes Style"
                      value={style}
                      options={[
                        { value: 'detailed', label: 'Detailed', hint: 'Deep concept' },
                        { value: 'short', label: 'Short', hint: 'Quick revision' },
                      ]}
                      onChange={(v) => setStyle(v)}
                    />
                    <Segmented
                      label="Practice MCQs"
                      value={mcqChoice}
                      compact
                      options={[
                        { value: '10', label: '10' },
                        { value: '20', label: '20' },
                        { value: '30', label: '30' },
                        { value: 'auto', label: 'All / Auto' },
                      ]}
                      onChange={(v) => setMcqChoice(v)}
                    />
                  </div>
                </div>

                {/* Error Feedback / Soft Choice */}
                {error && (
                  <div role="alert" className="rounded-2xl bg-rose-500/10 border border-rose-500/25 p-3.5 space-y-2.5">
                    <p className="text-xs sm:text-sm leading-relaxed text-rose-700 dark:text-rose-200">{error}</p>
                    <div className="flex flex-wrap gap-2">
                      {!isLoggedIn && (
                        <button
                          type="button"
                          onClick={() => window.dispatchEvent(new CustomEvent('open_login_modal'))}
                          className="min-h-[40px] flex items-center gap-1.5 rounded-xl bg-disha-purple hover:bg-disha-purple-deep px-3.5 text-xs font-bold text-white transition-ui cursor-pointer"
                        >
                          <LogIn className="h-3.5 w-3.5" /> Login karein
                        </button>
                      )}
                      {isLoggedIn && !isPro && coinRules.requireCoins && coinRules.rewardedEnabled && (
                        <button
                          type="button"
                          onClick={() => void handleWatchAdForCoins()}
                          disabled={isWatchingAd || isAdLimitReached}
                          className="min-h-[40px] flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 px-3.5 text-xs font-bold text-white transition-ui disabled:opacity-60 cursor-pointer"
                        >
                          <Video className="h-3.5 w-3.5" /> Short Ad dekhein (+{coinRules.coinsPerRewardedAd})
                        </button>
                      )}
                      {isLoggedIn && !isPro && coinRules.requireCoins && isVipProgramEnabled() && (
                        <button
                          type="button"
                          onClick={() =>
                            window.dispatchEvent(
                              new CustomEvent('open_premium_modal', { detail: { trigger: 'ai_video_notes' } })
                            )
                          }
                          className="min-h-[40px] flex items-center gap-1.5 rounded-xl bg-disha-purple hover:bg-disha-purple-deep px-3.5 text-xs font-bold text-white transition-ui cursor-pointer"
                        >
                          <Crown className="h-3.5 w-3.5" /> Disha VIP (Ad-Free)
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleDemo()}
                        className="min-h-[40px] rounded-xl bg-disha-purple/10 hover:bg-disha-purple/15 dark:bg-disha-purple/20 px-3.5 text-xs font-bold text-disha-purple-deep dark:text-disha-purple-light transition-ui cursor-pointer"
                      >
                        Try Demo
                      </button>
                      <button
                        type="button"
                        onClick={() => setError(null)}
                        className="min-h-[40px] rounded-xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-ui cursor-pointer"
                      >
                        Close
                      </button>
                    </div>
                  </div>
                )}

                {/* Primary Action */}
                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleGenerate()}
                    className={`flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl font-hindi text-base font-bold text-white shadow-xs transition-ui active:scale-[0.99] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-disha-purple ${
                      cachedMatch
                        ? 'bg-emerald-600 hover:bg-emerald-700'
                        : 'bg-disha-purple hover:bg-disha-purple-deep'
                    }`}
                  >
                    {!isLoggedIn && !cachedMatch ? (
                      <>
                        <LogIn className="h-5 w-5" /> Login karke Notes Banayein
                      </>
                    ) : cachedMatch ? (
                      <>
                        <BookOpen className="h-5 w-5" /> Open Saved Notes (0 Coin)
                      </>
                    ) : (
                      <>
                        <AppIcon name="video-notes" size={20} /> Generate Notes &amp; MCQ
                      </>
                    )}
                  </button>
                  {cachedMatch && isLoggedIn && (
                    <button
                      type="button"
                      onClick={() => void handleGenerate(true)}
                      className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-disha-purple/30 bg-white dark:bg-ink-800 px-3 text-xs font-bold text-disha-purple-deep dark:text-disha-purple-light hover:bg-disha-purple/5 transition-ui cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>नए सिरे से बनाएँ (Regenerate)</span>
                    </button>
                  )}
                  <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center text-xs text-slate-500 dark:text-slate-400">
                    {!isLoggedIn ? (
                      <span className="inline-flex items-center gap-1.5 font-medium text-disha-purple dark:text-disha-purple-light">
                        <LogIn className="h-3.5 w-3.5" /> Notes banane aur coins save karne ke liye login zaroori hai
                      </span>
                    ) : personalGeminiKey ? (
                      <span className="inline-flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400">
                        <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        Personal Gemini Key active
                      </span>
                    ) : isPro ? (
                      <span className="inline-flex items-center gap-1 font-medium text-disha-purple dark:text-disha-purple-light">
                        <AppIcon name="vip-crown" size={16} /> PRO Plan — 0 Coin
                      </span>
                    ) : !coinRules.requireCoins ? (
                      <span className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Free Mode Active — 0 Coin
                      </span>
                    ) : (
                      <span>
                        Est. cost: <strong className="tabular-nums text-slate-700 dark:text-slate-200">{coinRules.minutesPerCoin} min = 1 Coin</strong> (min 1) · <strong className="text-emerald-700 dark:text-emerald-400">No daily limit</strong> (coins ke hisab se unlimited)
                      </span>
                    )}
                  </p>
                </div>
              </section>

              {/* RIGHT: Guide & Coin Balance Panel */}
              <aside className="lg:col-span-5 space-y-4">
                {!isPro && coinRules.requireCoins && (
                  <div className="rounded-[24px] border border-amber-500/30 bg-amber-50/70 dark:bg-amber-950/20 p-4 sm:p-5 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
                          <Coins className="h-5 w-5" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-amber-800/80 dark:text-amber-300/80">Coin Balance</p>
                          <p className="text-lg font-bold leading-tight text-slate-900 dark:text-white tabular-nums">
                            {isLoggedIn ? `${coins} Coins` : 'Login Required'}
                          </p>
                        </div>
                      </div>
                      {coinRules.rewardedEnabled && (
                        <button
                          type="button"
                          onClick={() => void handleWatchAdForCoins()}
                          disabled={isWatchingAd || isAdLimitReached}
                          className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 px-3.5 text-xs font-bold text-white shadow-2xs transition-ui active:scale-95 disabled:opacity-60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                        >
                          <Video className="h-4 w-4" />
                          {isWatchingAd
                            ? 'Loading…'
                            : isAdLimitReached
                              ? 'Limit Reached'
                              : `Short Ad (+${coinRules.coinsPerRewardedAd})`}
                        </button>
                      )}
                    </div>
                    <p className="text-xs leading-relaxed text-amber-900/80 dark:text-amber-200/80">
                      {coinRules.rewardedEnabled ? (
                        isUnlimitedAds ? (
                          <>
                            Short video ad dekhkar <strong className="tabular-nums">+{coinRules.coinsPerRewardedAd} free coins</strong> paao (<strong>Unlimited</strong> today). Jitne coins utne videos bana sakte ho! Saved notes pe <strong className="tabular-nums">0 coins</strong> lagte hain.
                          </>
                        ) : (
                          <>
                            Short video ad dekhkar <strong className="tabular-nums">+{coinRules.coinsPerRewardedAd} free coins</strong> paao (<span className="tabular-nums">{coinRules.dailyRewardedUsed}/{coinRules.dailyRewardedLimit}</span> today). Saved notes dobara kholne pe <strong className="tabular-nums">0 coins</strong> lagte hain.
                          </>
                        )
                      ) : (
                        <>
                          Ad reward abhi admin dwara paused hai. Saved notes dobara kholne pe <strong className="tabular-nums">0 coins</strong> lagte hain.
                        </>
                      )}
                    </p>
                    {isVipProgramEnabled() && (
                      <button
                        type="button"
                        onClick={() =>
                          window.dispatchEvent(
                            new CustomEvent('open_premium_modal', { detail: { trigger: 'ai_video_notes' } })
                          )
                        }
                        className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-disha-purple/30 bg-white/85 dark:bg-ink-800 px-3.5 text-xs font-bold text-disha-purple-deep dark:text-disha-purple-light hover:bg-disha-purple/5 transition-ui cursor-pointer"
                      >
                        <Crown className="h-3.5 w-3.5" /> Disha VIP (Ad-Free Unlimited)
                      </button>
                    )}
                  </div>
                )}

                <div className="rounded-[24px] border border-[var(--disha-border-subtle)] dark:border-ink-600 bg-white dark:bg-ink-800 p-4 sm:p-5 space-y-3.5">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">How it works</h3>
                  <ol className="space-y-3">
                    {[
                      { num: '1', title: 'YouTube से Share करें या लिंक पेस्ट करें', desc: 'YouTube → Share → Disha PYQ या Watch/Shorts/Live लिंक' },
                      { num: '2', title: 'Language & MCQ choose karo', desc: 'Hindi, English ya Hinglish — Short ya Detailed' },
                      { num: '3', title: 'Read, Practice & Save PDF', desc: 'Notes offline aapke device pe saved rehte hain' },
                    ].map((item) => (
                      <li key={item.num} className="flex items-start gap-3">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-disha-purple/10 dark:bg-disha-purple/20 text-xs font-bold text-disha-purple-deep dark:text-disha-purple-light tabular-nums">
                          {item.num}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 dark:text-white">{item.title}</p>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 leading-snug">{item.desc}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              </aside>
            </div>

            {/* Library (device only) */}
            <section className="space-y-3.5 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                  <span>My Notes</span>
                  <span className="rounded-full bg-slate-200/80 dark:bg-ink-700 px-2 py-0.5 text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                    {records.length}
                  </span>
                </h2>
                {availableLanguages.length > 1 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                    {(['all', ...availableLanguages] as const).map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => setLangFilter(lang)}
                        aria-pressed={langFilter === lang}
                        className={`min-h-[36px] shrink-0 rounded-full px-3 text-xs font-semibold transition-ui cursor-pointer ${
                          langFilter === lang
                            ? 'bg-disha-purple text-white'
                            : 'bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-slate-600 dark:text-slate-300 hover:border-disha-purple/40'
                        }`}
                      >
                        {lang === 'all' ? 'All' : langLabel(lang)}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {records.length > 0 && (
                <div className="space-y-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--disha-text-muted)]" />
                    <input
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="शीर्षक या चैनल से खोजें..."
                      aria-label="Search saved notes"
                      className="min-h-[44px] w-full rounded-2xl border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 pl-10 pr-10 text-sm text-slate-900 dark:text-white outline-none focus:border-disha-purple focus:ring-2 focus:ring-disha-purple/15"
                    />
                    {search && (
                      <button
                        type="button"
                        onClick={() => setSearch('')}
                        aria-label="Clear search"
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-xl text-[var(--disha-text-muted)] hover:text-slate-700 dark:hover:text-white cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  {records.length > 1 && (
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5" role="group" aria-label="नोट्स क्रम">
                      {(
                        [
                          { id: 'recent', label: 'नए' },
                          { id: 'lowest_score', label: 'रिवीज़न ज़रूरी' },
                          { id: 'most_mcqs', label: 'ज़्यादा MCQ' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setSortMode(opt.id)}
                          aria-pressed={sortMode === opt.id}
                          className={`min-h-[34px] shrink-0 rounded-full px-3 text-xs font-semibold transition-ui cursor-pointer ${
                            sortMode === opt.id
                              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                              : 'border border-slate-200 bg-white text-slate-600 hover:border-disha-purple/40 dark:border-ink-600 dark:bg-ink-800 dark:text-slate-300'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {filtered.length === 0 ? (
                <div className="rounded-[24px] border border-dashed border-slate-300/90 dark:border-ink-600 bg-white/70 dark:bg-ink-800/50 py-10 px-5 text-center space-y-3">
                  <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light">
                    <BookOpen className="h-6 w-6" />
                  </span>
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                      {records.length === 0 ? 'Abhi koi saved notes nahi hain' : 'Is search se koi notes nahi mila'}
                    </p>
                    <p className="mx-auto max-w-sm text-xs text-slate-500 dark:text-slate-400">
                      {records.length === 0
                        ? 'Upar koi YouTube link paste karo ya pehle ek sample demo notes try karke dekho.'
                        : 'Koi aur keyword ya language filter try karo.'}
                    </p>
                  </div>
                  {records.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => void handleDemo()}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-disha-purple/10 hover:bg-disha-purple/15 dark:bg-disha-purple/20 px-4 text-xs font-bold text-disha-purple-deep dark:text-disha-purple-light transition-ui cursor-pointer"
                    >
                      <AppIcon name="video-notes" size={18} /> Try Demo Notes
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setSearch('')
                        setLangFilter('all')
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-100 dark:bg-ink-700 px-4 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Reset Filters
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {filtered.map((record, idx) => {
                    const validThumb = /^[A-Za-z0-9_-]{11}$/.test(record.videoId)
                    const confirming = confirmDeleteId === record.id
                    const stat = attemptStatsByNoteId.get(record.id)
                    return (
                      <article
                        key={record.id}
                        className={`${idx >= 6 ? 'cv-auto ' : ''}flex items-stretch gap-3 rounded-[20px] border border-[var(--disha-border-subtle)] dark:border-ink-600 bg-white dark:bg-ink-800 p-3 shadow-card transition-ui hover:border-disha-purple/40 dark:hover:border-disha-purple-light/40`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setActive(record)
                            setNotice(null)
                            setView('notes')
                          }}
                          aria-label={`Open notes: ${record.data.title}`}
                          className="relative aspect-video w-[116px] sm:w-[132px] shrink-0 self-center overflow-hidden rounded-xl bg-slate-100 dark:bg-ink-700 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                        >
                          {validThumb ? (
                            <YouTubeThumbnailImg
                              videoId={record.videoId}
                              alt=""
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-disha-purple to-disha-purple-deep text-white">
                              <Play className="h-5 w-5" />
                            </div>
                          )}
                          <span className="absolute inset-0 flex items-center justify-center">
                            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-black/50 text-white">
                              <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
                            </span>
                          </span>
                          {typeof record.data.durationSec === 'number' && record.data.durationSec > 0 && (
                            <span className="absolute bottom-1 right-1 rounded-md bg-black/75 px-1.5 py-0.5 text-xs font-semibold text-white tabular-nums">
                              {formatDuration(record.data.durationSec, 'en')}
                            </span>
                          )}
                        </button>
                        <div className="min-w-0 flex-1 flex flex-col justify-between gap-2">
                          <div>
                            <h3 className="line-clamp-2 font-hindi text-sm font-semibold leading-snug text-slate-900 dark:text-white">
                              {record.data.title}
                            </h3>
                            <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                              <span className="font-medium text-disha-purple-deep dark:text-disha-purple-light">
                                {langLabel(record.data.language)}
                              </span>
                              <span>·</span>
                              <span className="tabular-nums">{record.data.sections.length} Sections</span>
                              <span>·</span>
                              <span className="tabular-nums">{record.data.mcqs.length} MCQ</span>
                            </p>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              <span className="text-xs text-[var(--disha-text-muted)] dark:text-slate-500">
                                {relativeDate(record.createdAt, 'hi')}
                              </span>
                              {stat && (
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                                    stat.bestPct >= 75
                                      ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                      : stat.bestPct >= 50
                                        ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                        : 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                                  }`}
                                >
                                  <Trophy className="h-3 w-3 shrink-0" />
                                  {stat.bestPct < 50
                                    ? `रिवीज़न: ${stat.bestScore}/${stat.bestTotal}`
                                    : `बेस्ट: ${stat.bestScore}/${stat.bestTotal} (${stat.bestPct}%)`}
                                </span>
                              )}
                            </div>
                          </div>
                          {confirming ? (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void handleDelete(record.id)}
                                className="min-h-[38px] rounded-xl bg-rose-600 hover:bg-rose-700 px-3 text-xs font-bold text-white cursor-pointer"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="min-h-[38px] rounded-xl bg-slate-100 dark:bg-ink-700 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setActive(record)
                                  setNotice(null)
                                  setView('notes')
                                }}
                                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-disha-purple hover:bg-disha-purple-deep px-3.5 text-xs font-bold text-white transition-ui active:scale-95 cursor-pointer"
                              >
                                Open <ChevronRight className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(record.id)}
                                aria-label={`Delete notes: ${record.data.title}`}
                                className="flex h-[38px] w-[38px] items-center justify-center rounded-xl bg-slate-100 dark:bg-ink-700 text-slate-500 dark:text-slate-300 transition-ui hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          )}
                        </div>
                      </article>
                    )
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {view === 'processing' && (
          <NotesGenerationStage
            step={step}
            elapsedSec={elapsedSec}
            processingPct={processingPct}
            chunkProgress={chunkProgress}
            processingTarget={processingTarget}
            onMinimize={goHomeTab}
            onCancel={() => {
              cancelBackgroundVideoNotesJob('नोट्स बनाना रोक दिया गया।')
            }}
          />
        )}

        {view === 'notes' && active && (
          <div className="mt-1">
            <NotesView
              record={active}
              onBack={() => setView('home')}
              onPractice={() => openPractice()}
              onPrint={() => setView('print')}
              onRegenerate={() => handleRegenerateNote(active)}
            />
          </div>
        )}

        {view === 'practice' && active && (
          <div className="mt-1">
            <PracticeView
              record={active}
              indices={practiceIndices}
              onExit={() => setView('notes')}
              onComplete={(result) => void handlePracticeComplete(result)}
            />
          </div>
        )}

        {view === 'result' && active && lastResult && (
          <div className="space-y-4">
            <section className="rounded-[24px] border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 p-6 text-center shadow-card">
              <div className="relative mx-auto h-[140px] w-[140px]">
                <svg width="140" height="140" viewBox="0 0 120 120" className="absolute inset-0 -rotate-90">
                  <defs>
                    <linearGradient id="aiNotesScoreGrad" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="var(--color-disha-purple, #6D28D9)" />
                      <stop offset="100%" stopColor="var(--color-disha-purple-deep, #4C1D95)" />
                    </linearGradient>
                  </defs>
                  <circle cx="60" cy="60" r="52" fill="none" strokeWidth="10" className="stroke-slate-200 dark:stroke-ink-600" />
                  <circle
                    cx="60"
                    cy="60"
                    r="52"
                    fill="none"
                    strokeWidth="10"
                    strokeLinecap="round"
                    stroke="url(#aiNotesScoreGrad)"
                    strokeDasharray={RING_C}
                    strokeDashoffset={RING_C * (1 - resultFrac)}
                  />
                </svg>
                <div className="flex h-full flex-col items-center justify-center">
                  <Trophy className="h-5 w-5 text-amber-500" />
                  <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                    {resultCorrect}
                    <span className="text-base text-[var(--disha-text-muted)]">/{resultTotal}</span>
                  </p>
                  <p className="text-xs font-bold text-disha-purple-deep dark:text-disha-purple-light tabular-nums">
                    {resultPct}% सटीकता
                  </p>
                </div>
              </div>

              <div className="mx-auto mt-5 grid max-w-sm grid-cols-3 gap-2">
                <div className="rounded-2xl bg-emerald-500/10 py-2.5 px-2">
                  <p className="text-base font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">{resultCorrect}</p>
                  <p className="text-xs font-medium text-emerald-700/80 dark:text-emerald-300">सही</p>
                </div>
                <div className="rounded-2xl bg-rose-500/10 py-2.5 px-2">
                  <p className="text-base font-bold text-rose-700 dark:text-rose-400 tabular-nums">
                    {lastResult.wrongPositions.length}
                  </p>
                  <p className="text-xs font-medium text-rose-700/80 dark:text-rose-300">गलत</p>
                </div>
                <div className="rounded-2xl bg-slate-100 dark:bg-ink-700 py-2.5 px-2">
                  <p className="text-base font-bold text-slate-800 dark:text-slate-100 tabular-nums">
                    {formatDuration(lastResult.durationSec, 'hi')}
                  </p>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">समय</p>
                </div>
              </div>

              {lastResult.wrongPositions.length === 0 && (
                <p className="mt-3 font-hindi text-sm font-bold text-emerald-600 dark:text-emerald-400">
                  शानदार! सभी उत्तर बिल्कुल सही हैं!
                </p>
              )}

              <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                {lastResult.wrongPositions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => openPractice(lastResult.wrongPositions.map((p) => lastResult.indices[p]))}
                    className="min-h-[46px] rounded-xl bg-disha-purple hover:bg-disha-purple-deep px-5 text-sm font-bold text-white cursor-pointer"
                  >
                    गलत प्रश्न फिर से ({lastResult.wrongPositions.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setView('notes')}
                  className="min-h-[46px] rounded-xl bg-slate-100 dark:bg-ink-700 hover:bg-slate-200 dark:hover:bg-ink-600 px-5 text-sm font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  नोट्स पर वापस
                </button>
              </div>
            </section>

            {lastResult.wrongPositions.length > 0 && (
              <section className="space-y-3">
                <h3 className="px-0.5 text-sm font-bold text-slate-900 dark:text-white">
                  गलत हुए प्रश्न ({lastResult.wrongPositions.length})
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {lastResult.wrongPositions.map((pos) => {
                    const mcq = active.data.mcqs[lastResult.indices[pos]]
                    const picked = lastResult.answers[pos]
                    if (!mcq) return null
                    return (
                      <article
                        key={pos}
                        className="rounded-[20px] border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 p-4 space-y-2"
                      >
                        <p className="text-sm sm:text-base font-semibold leading-relaxed text-slate-900 dark:text-white">
                          <NotesMathText text={mcq.question} />
                        </p>
                        {picked !== null && picked !== undefined && (
                          <p className="text-xs sm:text-sm text-rose-600 dark:text-rose-400">
                            आपका उत्तर: <NotesMathText text={mcq.options[picked]} />
                          </p>
                        )}
                        <p className="text-xs sm:text-sm font-medium text-emerald-600 dark:text-emerald-400">
                          सही उत्तर: <NotesMathText text={mcq.options[mcq.correctIndex]} />
                        </p>
                        <div className="rounded-xl bg-slate-50 dark:bg-ink-900/70 p-2.5">
                          <StructuredExplanation
                            text={mcq.explanation}
                            compact
                            className="text-slate-700 dark:text-slate-200"
                          />
                        </div>
                      </article>
                    )
                  })}
                </div>
              </section>
            )}
          </div>
        )}

        {view === 'print' && active && (
          <div className="space-y-3">
            <div className="sticky top-0 z-20 -mx-3.5 sm:mx-0 flex items-center gap-2 bg-[var(--disha-bg-canvas)]/95 dark:bg-ink-900/95 px-3.5 sm:px-0 py-2 print:hidden">
              <button
                type="button"
                onClick={() => setView('notes')}
                aria-label="वापस नोट्स पर"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-200 transition-ui cursor-pointer"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                disabled={isPreparingPrint}
                onClick={async () => {
                  setIsPreparingPrint(true)
                  try {
                    await printNotes(active)
                  } finally {
                    setIsPreparingPrint(false)
                  }
                }}
                className="flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-2xl bg-disha-purple hover:bg-disha-purple-deep disabled:opacity-70 text-sm font-bold text-white transition-ui active:scale-[0.99] cursor-pointer"
              >
                <Printer className="h-4.5 w-4.5" />
                {isPreparingPrint ? 'PDF तैयार हो रहा है…' : 'PDF बनाओ / प्रिंट करो'}
              </button>
            </div>

            {/* Minimal single-row colourful handmade PDF customization bar (hidden when printing) */}
            <div
              className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 print:hidden"
              role="group"
              aria-label="PDF formatting options"
            >
              <button
                type="button"
                onClick={() => {
                  const order: Array<'hybrid' | 'handwritten' | 'clean'> = ['hybrid', 'handwritten', 'clean']
                  const next = order[(order.indexOf(printOptions.style) + 1) % order.length]
                  updatePrintOption('style', next)
                }}
                aria-pressed={printOptions.style !== 'clean'}
                className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-bold transition-ui cursor-pointer ${
                  printOptions.style === 'hybrid'
                    ? 'border-[#1D4ED8] bg-[#DBEAFE] text-[#1E3A8A]'
                    : printOptions.style === 'handwritten'
                      ? 'border-[#6D28D9] bg-[#EDE9FE] text-[#4C1D95]'
                      : 'border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 text-slate-700 dark:text-slate-200'
                }`}
              >
                {printOptions.style === 'hybrid'
                  ? 'Hybrid Hand'
                  : printOptions.style === 'handwritten'
                    ? 'Full Kalam'
                    : 'Clean Pen'}
              </button>
              <button
                type="button"
                onClick={() =>
                  updatePrintOption('paper', printOptions.paper === 'ruled' ? 'plain' : 'ruled')
                }
                aria-pressed={printOptions.paper === 'ruled'}
                className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-bold transition-ui cursor-pointer ${
                  printOptions.paper === 'ruled'
                    ? 'border-[#F43F5E]/60 bg-[#FFF1F2] text-[#9F1239]'
                    : 'border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 text-slate-700 dark:text-slate-200'
                }`}
              >
                {printOptions.paper === 'ruled' ? 'Ruled Copy' : 'Plain White'}
              </button>
              <button
                type="button"
                onClick={() =>
                  updatePrintOption('layout', printOptions.layout === 'topic-pages' ? 'compact' : 'topic-pages')
                }
                aria-pressed={printOptions.layout === 'compact'}
                className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-bold transition-ui cursor-pointer ${
                  printOptions.layout === 'compact'
                    ? 'border-[#0F766E] bg-[#CCFBF1] text-[#115E59]'
                    : 'border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 text-slate-700 dark:text-slate-200'
                }`}
              >
                {printOptions.layout === 'topic-pages' ? '1 Topic / Page' : 'Compact Flow'}
              </button>
              {active.data.mcqs.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    updatePrintOption(
                      'answerMode',
                      printOptions.answerMode === 'key-at-end' ? 'inline' : 'key-at-end'
                    )
                  }
                  aria-pressed={printOptions.answerMode === 'key-at-end'}
                  className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-bold transition-ui cursor-pointer ${
                    printOptions.answerMode === 'key-at-end'
                      ? 'border-[#15803D] bg-[#DCFCE7] text-[#14532D]'
                      : 'border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {printOptions.answerMode === 'key-at-end' ? 'Answer Key (End)' : 'Inline Answers'}
                </button>
              )}
            </div>

            <p className="text-center text-xs text-slate-500 dark:text-slate-400 print:hidden">
              प्रिंट डायलॉग में &ldquo;Save as PDF&rdquo; + Background Graphics ON चुनें — रंगीन हस्तलिखित A4 छात्र नोट्स (बिना टाइमस्टैम्प)।
            </p>
            <NotesPrintSheet record={active} options={printOptions} />
          </div>
        )}
      </div>
    </div>
  )
}
