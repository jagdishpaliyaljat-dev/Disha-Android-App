import * as React from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  Clock3,
  LayoutGrid,
  RotateCcw,
  X,
  Zap,
} from 'lucide-react'
import { triggerHaptic } from '../../../utils/audioFeedback'
import { formatDuration, formatTime } from '../lib/format'
import type { NoteRecord } from '../lib/types'
import { InAppVideoModal, isRealYouTubeId } from './InAppVideoModal'
import { NotesMathText, StructuredExplanation } from './NotesMathText'

export interface PracticeResultData {
  indices: number[]
  answers: (number | null)[]
  wrongPositions: number[]
  durationSec: number
}

const AUTO_NEXT_DELAY_MS = 1050

export function PracticeView({
  record,
  indices,
  onExit,
  onComplete,
}: {
  record: NoteRecord
  indices: number[]
  onExit: () => void
  onComplete: (result: PracticeResultData) => void
}) {
  const mcqs = indices.map((i) => record.data.mcqs[i]).filter(Boolean)
  const [pos, setPos] = React.useState(0)
  const [answers, setAnswers] = React.useState<(number | null)[]>(() =>
    indices.map(() => null)
  )
  const [bookmarked, setBookmarked] = React.useState<Record<number, boolean>>({})
  const [showPalette, setShowPalette] = React.useState(false)
  const [autoAdvance, setAutoAdvance] = React.useState(false)
  const [videoAt, setVideoAt] = React.useState<number | null>(null)
  const [elapsedSec, setElapsedSec] = React.useState(0)
  const startedAt = React.useRef(Date.now())
  const autoTimerRef = React.useRef<number | null>(null)

  const clearAutoTimer = React.useCallback(() => {
    if (autoTimerRef.current !== null) {
      window.clearTimeout(autoTimerRef.current)
      autoTimerRef.current = null
    }
  }, [])

  React.useEffect(() => {
    clearAutoTimer()
    setPos(0)
    setAnswers(indices.map(() => null))
    setBookmarked({})
    setShowPalette(false)
    setElapsedSec(0)
    startedAt.current = Date.now()
  }, [indices.join(','), clearAutoTimer])

  // Live 1-second session timer (pauses cleanly on unmount)
  React.useEffect(() => {
    const id = window.setInterval(() => {
      setElapsedSec(Math.max(0, Math.round((Date.now() - startedAt.current) / 1000)))
    }, 1000)
    return () => {
      window.clearInterval(id)
      clearAutoTimer()
    }
  }, [clearAutoTimer])

  if (mcqs.length === 0) {
    return (
      <div className="rounded-[20px] border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 p-6 text-center">
        <p className="text-sm text-slate-600 dark:text-slate-300">इस नोट्स में खेलने के लिए प्रश्न नहीं हैं।</p>
        <button
          type="button"
          onClick={onExit}
          className="mt-4 min-h-[44px] rounded-xl bg-disha-purple px-5 text-sm font-bold text-white cursor-pointer"
        >
          नोट्स पर वापस
        </button>
      </div>
    )
  }

  const mcq = mcqs[pos]
  const selected = answers[pos] ?? null
  const isFirst = pos === 0
  const isLast = pos === mcqs.length - 1
  const letters = ['A', 'B', 'C', 'D']
  const answeredCount = answers.filter((a) => a !== null && a !== undefined).length
  const bookmarkCount = Object.values(bookmarked).filter(Boolean).length

  const finishQuiz = (overrideAnswers?: (number | null)[]) => {
    clearAutoTimer()
    const finalAnswers = indices.map((_, i) => (overrideAnswers ?? answers)[i] ?? null)
    const wrongPositions: number[] = []
    indices.forEach((mcqIndex, i) => {
      if (finalAnswers[i] !== record.data.mcqs[mcqIndex]?.correctIndex) wrongPositions.push(i)
    })
    onComplete({
      indices,
      answers: finalAnswers,
      wrongPositions,
      durationSec: Math.max(1, Math.round((Date.now() - startedAt.current) / 1000)),
    })
  }

  const choose = (optionIndex: number) => {
    if (selected !== null) return
    clearAutoTimer()
    const isCorrect = optionIndex === mcq.correctIndex
    triggerHaptic(isCorrect ? 'success' : 'warning')

    const nextAnswers = [...answers]
    nextAnswers[pos] = optionIndex
    setAnswers(nextAnswers)

    // Auto-advance only on correct answers so wrong answers let the student read the explanation.
    if (autoAdvance && isCorrect && !isLast) {
      autoTimerRef.current = window.setTimeout(() => {
        autoTimerRef.current = null
        setPos((prev) => Math.min(mcqs.length - 1, prev + 1))
      }, AUTO_NEXT_DELAY_MS)
    }
  }

  const goTo = (targetPos: number) => {
    clearAutoTimer()
    triggerHaptic('light')
    setPos(Math.max(0, Math.min(mcqs.length - 1, targetPos)))
    setShowPalette(false)
  }

  const goPrev = () => {
    if (isFirst) return
    goTo(pos - 1)
  }

  const goNext = () => {
    clearAutoTimer()
    if (!isLast) {
      triggerHaptic('light')
      setPos(pos + 1)
      return
    }
    finishQuiz()
  }

  const toggleBookmark = () => {
    triggerHaptic('light')
    setBookmarked((prev) => ({ ...prev, [pos]: !prev[pos] }))
  }

  return (
    <div className="space-y-3.5">
      {/* Top Practice Header with Live Timer & Question Palette Toggle */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            clearAutoTimer()
            onExit()
          }}
          aria-label="बाहर निकलें"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-200 active:scale-95 cursor-pointer"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="font-hindi text-sm font-bold text-slate-900 dark:text-white">MCQ अभ्यास</p>
          <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span>
              प्रश्न {pos + 1}/{mcqs.length}
            </span>
            <span>·</span>
            <span className="inline-flex items-center gap-1 font-semibold text-disha-purple-deep dark:text-disha-purple-light">
              <Clock3 className="h-3.5 w-3.5" aria-hidden />
              {formatDuration(elapsedSec, 'hi')}
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            triggerHaptic('light')
            setShowPalette((prev) => !prev)
          }}
          aria-expanded={showPalette}
          aria-label="प्रश्न ग्रिड खोलें"
          className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-ui cursor-pointer ${
            showPalette
              ? 'border-disha-purple bg-disha-purple text-white'
              : 'border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 text-slate-700 dark:text-slate-200'
          }`}
        >
          <LayoutGrid className="h-4 w-4" aria-hidden />
          <span className="tabular-nums">
            {answeredCount}/{mcqs.length}
          </span>
        </button>
      </div>

      {/* Compact Control Strip: Auto-advance + Mark status */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <button
          type="button"
          onClick={() => {
            triggerHaptic('light')
            clearAutoTimer()
            setAutoAdvance((prev) => !prev)
          }}
          aria-pressed={autoAdvance}
          className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-3 text-[11.5px] font-semibold transition-ui cursor-pointer ${
            autoAdvance
              ? 'border-emerald-500/60 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
              : 'border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          <Zap className={`h-3.5 w-3.5 ${autoAdvance ? 'fill-current' : ''}`} aria-hidden />
          <span>ऑटो-अगला (सही उत्तर पर)</span>
        </button>
        {bookmarkCount > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/12 px-2.5 py-1 text-[11.5px] font-bold text-amber-700 dark:text-amber-300 tabular-nums">
            <Bookmark className="h-3 w-3 fill-current" aria-hidden /> {bookmarkCount} चिह्नित
          </span>
        )}
      </div>

      {/* Toggleable Question Palette Grid */}
      {showPalette && (
        <section
          aria-label="प्रश्न सूची"
          className="rounded-[20px] border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 p-3.5 space-y-3 shadow-card"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-hindi text-xs font-bold text-slate-800 dark:text-slate-100">
              सीधे किसी प्रश्न पर जाएँ
            </p>
            <div className="flex items-center gap-2.5 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> सही
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> गलत
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-400" /> चिह्नित
              </span>
            </div>
          </div>
          <div className="grid grid-cols-6 sm:grid-cols-10 gap-2">
            {mcqs.map((item, i) => {
              const ans = answers[i]
              const isCurrent = i === pos
              const isAnswered = ans !== null && ans !== undefined
              const isCorrect = isAnswered && ans === item.correctIndex
              const isMarked = Boolean(bookmarked[i])
              let tileCls =
                'border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-slate-700 dark:text-slate-300'
              if (isAnswered && isCorrect) {
                tileCls = 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold'
              } else if (isAnswered && !isCorrect) {
                tileCls = 'border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-300 font-bold'
              }
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => goTo(i)}
                  aria-current={isCurrent ? 'step' : undefined}
                  className={`relative flex h-10 items-center justify-center rounded-xl border text-xs tabular-nums transition-ui cursor-pointer ${tileCls} ${
                    isCurrent ? 'ring-2 ring-disha-purple ring-offset-1 dark:ring-offset-ink-800' : ''
                  }`}
                >
                  {i + 1}
                  {isMarked && (
                    <span
                      aria-hidden
                      className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-amber-400 ring-2 ring-white dark:ring-ink-800"
                    />
                  )}
                </button>
              )
            })}
          </div>
          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={() => finishQuiz()}
              className="min-h-[38px] rounded-xl bg-disha-purple hover:bg-disha-purple-deep px-4 text-xs font-bold text-white cursor-pointer"
            >
              अभ्यास समाप्त करें ({answeredCount}/{mcqs.length})
            </button>
          </div>
        </section>
      )}

      {/* Segmented Progress Bar */}
      <div className="flex gap-1" aria-hidden>
        {mcqs.map((item, i) => {
          const ans = answers[i]
          const isAnswered = ans !== null && ans !== undefined
          const isCorrect = isAnswered && ans === item.correctIndex
          return (
            <span
              key={i}
              className={`h-1.5 flex-1 rounded-full transition-ui ${
                isAnswered
                  ? isCorrect
                    ? 'bg-emerald-500'
                    : 'bg-rose-500'
                  : i === pos
                    ? 'bg-disha-purple'
                    : 'bg-slate-200 dark:bg-ink-700'
              }`}
            />
          )
        })}
      </div>

      {/* Question Card */}
      <section className="rounded-[24px] border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 p-4 sm:p-5 shadow-card">
        <div className="flex items-start justify-between gap-2">
          <p className="font-hindi text-question font-semibold leading-relaxed text-slate-900 dark:text-white">
            <NotesMathText text={mcq.question} />
          </p>
          <div className="flex shrink-0 items-center gap-1.5">
            {mcq.difficulty && (
              <span
                className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                  mcq.difficulty === 'easy'
                    ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                    : mcq.difficulty === 'hard'
                      ? 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                      : 'bg-amber-500/12 text-amber-600 dark:text-amber-400'
                }`}
              >
                {mcq.difficulty === 'easy' ? 'आसान' : mcq.difficulty === 'hard' ? 'कठिन' : 'मध्यम'}
              </span>
            )}
            <button
              type="button"
              onClick={toggleBookmark}
              aria-pressed={Boolean(bookmarked[pos])}
              aria-label={bookmarked[pos] ? 'चिह्न हटाएँ' : 'रिवीज़न के लिए चिह्नित करें'}
              className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-ui cursor-pointer ${
                bookmarked[pos]
                  ? 'border-amber-400 bg-amber-500/15 text-amber-600 dark:text-amber-300'
                  : 'border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-slate-500 dark:text-slate-400 hover:text-amber-600'
              }`}
            >
              <Bookmark className={`h-4 w-4 ${bookmarked[pos] ? 'fill-current' : ''}`} />
            </button>
          </div>
        </div>

        <div className="mt-4 space-y-2.5">
          {mcq.options.map((option, i) => {
            const isCorrect = i === mcq.correctIndex
            const isPicked = i === selected
            let cls =
              'border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-900 text-slate-800 dark:text-slate-100'
            if (selected !== null && isCorrect)
              cls = 'border-emerald-500 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
            else if (selected !== null && isPicked && !isCorrect)
              cls = 'border-rose-500 bg-rose-500/10 text-rose-800 dark:text-rose-200'
            else if (selected === null) cls += ' hover:border-disha-purple/50 active:scale-[0.99] cursor-pointer'
            return (
              <button
                key={i}
                type="button"
                disabled={selected !== null}
                onClick={() => choose(i)}
                className={`flex min-h-[52px] w-full items-center gap-3 rounded-2xl border px-3.5 py-3 text-left text-sm font-medium transition-ui ${cls}`}
              >
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] text-xs font-semibold transition-ui ${
                    selected !== null && isCorrect
                      ? 'bg-emerald-500 text-white'
                      : selected !== null && isPicked && !isCorrect
                        ? 'bg-rose-500 text-white'
                        : 'bg-disha-purple/10 dark:bg-disha-purple-light/15 text-disha-purple dark:text-disha-purple-light'
                  }`}
                >
                  {selected !== null && isCorrect ? (
                    <Check className="h-4 w-4" />
                  ) : selected !== null && isPicked && !isCorrect ? (
                    <X className="h-4 w-4" />
                  ) : (
                    letters[i]
                  )}
                </span>
                <span className="min-w-0">
                  <NotesMathText text={option} />
                </span>
              </button>
            )
          })}
        </div>

        {selected !== null && (
          <div className="mt-4 space-y-2 rounded-2xl border border-slate-200/80 bg-slate-50/90 p-3.5 dark:border-ink-600 dark:bg-ink-900">
            <p
              className={`text-sm font-bold ${
                selected === mcq.correctIndex
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {selected === mcq.correctIndex ? (
                'सही उत्तर!'
              ) : (
                <>
                  गलत — सही उत्तर ({letters[mcq.correctIndex]}){' '}
                  <NotesMathText text={mcq.options[mcq.correctIndex]} />
                </>
              )}
            </p>
            <StructuredExplanation
              text={mcq.explanation}
              className="text-slate-700 dark:text-slate-200"
            />
            {!record.data.videoId.startsWith('disha_') && isRealYouTubeId(record.data.videoId) && (
              <button
                type="button"
                onClick={() => setVideoAt(mcq.timestamp)}
                className="mt-2 inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-disha-purple/10 px-2.5 py-1 text-xs font-semibold text-disha-purple hover:bg-disha-purple/15 dark:bg-disha-purple-light/15 dark:text-disha-purple-light cursor-pointer"
              >
                <Clock3 className="h-3.5 w-3.5" /> वीडियो में {formatTime(mcq.timestamp)} पर देखें
              </button>
            )}
          </div>
        )}
      </section>

      {/* Bottom Prev / Next / Finish Row */}
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={goPrev}
          disabled={isFirst}
          className="flex min-h-[52px] shrink-0 items-center justify-center gap-1.5 rounded-2xl border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 px-4 font-hindi text-sm font-bold text-slate-700 dark:text-slate-200 transition-ui disabled:opacity-35 active:scale-[0.98] cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>पिछला</span>
        </button>

        <button
          type="button"
          onClick={goNext}
          className="flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-disha-purple to-disha-purple-deep font-hindi text-sm font-bold text-white shadow-[0_12px_28px_-10px_rgba(112,69,216,0.7)] transition-ui active:scale-[0.99] cursor-pointer"
        >
          {isLast ? (
            <>
              <RotateCcw className="h-4 w-4" /> परिणाम देखें
            </>
          ) : selected === null ? (
            <>
              छोड़कर अगला <ArrowRight className="h-4 w-4" />
            </>
          ) : (
            <>
              अगला प्रश्न <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>
      </div>

      <InAppVideoModal
        videoId={record.data.videoId}
        startSec={videoAt ?? 0}
        title={record.data.title}
        isOpen={videoAt !== null}
        onClose={() => setVideoAt(null)}
      />
    </div>
  )
}
