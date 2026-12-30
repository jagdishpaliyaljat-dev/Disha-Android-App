import * as React from 'react'
import { ArrowLeft, ArrowRight, Check, Clock3, RotateCcw, X } from 'lucide-react'
import { formatDuration, formatTime } from '../lib/format'
import type { NoteRecord } from '../lib/types'
import { InAppVideoModal, isRealYouTubeId } from './InAppVideoModal'

export interface PracticeResultData {
  indices: number[]
  answers: (number | null)[]
  wrongPositions: number[]
  durationSec: number
}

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
  const [selected, setSelected] = React.useState<number | null>(null)
  const [answers, setAnswers] = React.useState<(number | null)[]>([])
  const [videoAt, setVideoAt] = React.useState<number | null>(null)
  const startedAt = React.useRef(Date.now())
  const [elapsedSec, setElapsedSec] = React.useState(0)
  const indicesKey = indices.join(',')

  React.useEffect(() => {
    setPos(0)
    setSelected(null)
    setAnswers([])
    startedAt.current = Date.now()
    setElapsedSec(0)
  }, [indicesKey])

  React.useEffect(() => {
    if (mcqs.length === 0) return
    const timer = window.setInterval(() => {
      setElapsedSec(Math.max(0, Math.round((Date.now() - startedAt.current) / 1000)))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [indicesKey, mcqs.length])

  if (mcqs.length === 0) {
    return (
      <div className="rounded-[20px] border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 p-6 text-center">
        <p className="text-sm text-slate-600 dark:text-slate-300">इस नोट्स में खेलने के लिए प्रश्न नहीं हैं।</p>
        <button
          type="button"
          onClick={onExit}
          className="mt-4 min-h-[44px] rounded-xl bg-disha-purple px-5 text-sm font-bold text-white"
        >
          नोट्स पर वापस
        </button>
      </div>
    )
  }

  const mcq = mcqs[pos]
  const isLast = pos === mcqs.length - 1
  const letters = ['A', 'B', 'C', 'D']

  const choose = (optionIndex: number) => {
    if (selected !== null) return
    setSelected(optionIndex)
    setAnswers((prev) => {
      const next = [...prev]
      next[pos] = optionIndex
      return next
    })
  }

  const next = () => {
    if (!isLast) {
      setPos(pos + 1)
      setSelected(null)
      return
    }
    const finalAnswers = indices.map((_, i) => answers[i] ?? (i === pos ? selected : null))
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

  return (
    <div className="space-y-3.5">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onExit}
          aria-label="बाहर निकलो"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-200"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="font-hindi text-sm font-bold text-slate-900 dark:text-white">MCQ अभ्यास</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            प्रश्न {pos + 1} / {mcqs.length} · {formatDuration(elapsedSec, 'hi')}
          </p>
        </div>
      </div>

      <div className="flex gap-1.5" aria-hidden>
        {mcqs.map((_, i) => (
          <span
            key={i}
            className={`h-1.5 flex-1 rounded-full transition-ui ${
              i < pos || (i === pos && selected !== null)
                ? 'bg-gradient-to-r from-disha-purple to-disha-purple-deep'
                : i === pos
                  ? 'bg-disha-purple/50 dark:bg-disha-purple-light/50'
                  : 'bg-slate-200 dark:bg-ink-700'
            }`}
          />
        ))}
      </div>

      <section className="rounded-[24px] border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 p-4 sm:p-5 shadow-card">
        <div className="flex items-start justify-between gap-2">
          <p className="font-hindi text-question font-semibold leading-relaxed text-slate-900 dark:text-white">{mcq.question}</p>
          {mcq.difficulty && (
            <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${
              mcq.difficulty === 'easy'
                ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                : mcq.difficulty === 'hard'
                  ? 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                  : 'bg-amber-500/12 text-amber-600 dark:text-amber-400'
            }`}>
              {mcq.difficulty === 'easy' ? 'आसान' : mcq.difficulty === 'hard' ? 'कठिन' : 'मध्यम'}
            </span>
          )}
        </div>

        <div className="mt-4 space-y-2.5">
          {mcq.options.map((option, i) => {
            const isCorrect = i === mcq.correctIndex
            const isPicked = i === selected
            let cls = 'border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-900 text-slate-800 dark:text-slate-100'
            if (selected !== null && isCorrect) cls = 'border-emerald-500 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
            else if (selected !== null && isPicked && !isCorrect) cls = 'border-rose-500 bg-rose-500/10 text-rose-800 dark:text-rose-200'
            else if (selected === null) cls += ' active:scale-[0.99]'
            return (
              <button
                key={i}
                type="button"
                disabled={selected !== null}
                onClick={() => choose(i)}
                className={`flex min-h-[52px] w-full items-center gap-3 rounded-2xl border px-3.5 py-3 text-left text-sm font-medium transition-ui ${cls}`}
              >
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] text-xs font-semibold transition-ui ${
                  selected !== null && isCorrect
                    ? 'bg-emerald-500 text-white'
                    : selected !== null && isPicked && !isCorrect
                      ? 'bg-rose-500 text-white'
                      : 'bg-disha-purple/10 dark:bg-disha-purple-light/15 text-disha-purple dark:text-disha-purple-light'
                }`}>
                  {selected !== null && isCorrect ? <Check className="h-4 w-4" /> : selected !== null && isPicked && !isCorrect ? <X className="h-4 w-4" /> : letters[i]}
                </span>
                <span className="min-w-0">{option}</span>
              </button>
            )
          })}
        </div>

        {selected !== null && (
          <div className="mt-4 rounded-2xl bg-slate-50 dark:bg-ink-900 p-3.5">
            <p className={`text-sm font-bold ${selected === mcq.correctIndex ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
              {selected === mcq.correctIndex ? 'सही उत्तर!' : `गलत — सही उत्तर (${letters[mcq.correctIndex]}) ${mcq.options[mcq.correctIndex]}`}
            </p>
            <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{mcq.explanation}</p>
            {!record.data.videoId.startsWith('disha_') && isRealYouTubeId(record.data.videoId) && (
              <button
                type="button"
                onClick={() => setVideoAt(mcq.timestamp)}
                className="mt-2 inline-flex items-center gap-1 rounded-lg bg-disha-purple/10 px-2.5 py-1 text-xs font-semibold text-disha-purple hover:bg-disha-purple/15 dark:bg-disha-purple-light/15 dark:text-disha-purple-light"
              >
                <Clock3 className="h-3.5 w-3.5" /> वीडियो में {formatTime(mcq.timestamp)} पर देखो
              </button>
            )}
          </div>
        )}
      </section>

      <button
        type="button"
        disabled={selected === null}
        onClick={next}
        className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-disha-purple to-disha-purple-deep font-hindi text-sm font-bold text-white shadow-[0_12px_28px_-10px_rgba(112,69,216,0.7)] transition-ui disabled:opacity-40 active:scale-[0.99]"
      >
        {isLast ? (
          <>
            <RotateCcw className="h-4 w-4" /> परिणाम देखो
          </>
        ) : (
          <>
            अगला प्रश्न <ArrowRight className="h-4 w-4" />
          </>
        )}
      </button>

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
