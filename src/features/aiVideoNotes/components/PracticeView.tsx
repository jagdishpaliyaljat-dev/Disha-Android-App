import * as React from 'react'
import { ArrowLeft, ArrowRight, Check, Clock3, RotateCcw, X } from 'lucide-react'
import { formatDuration, formatTime, youtubeShortUrlAt } from '../lib/format'
import type { NoteRecord } from '../lib/types'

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
  const startedAt = React.useRef(Date.now())

  React.useEffect(() => {
    setPos(0)
    setSelected(null)
    setAnswers([])
    startedAt.current = Date.now()
  }, [indices.join(',')])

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
          <p className="text-sm font-bold text-slate-900 dark:text-white">MCQ अभ्यास</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            प्रश्न {pos + 1} / {mcqs.length} · {formatDuration(Math.round((Date.now() - startedAt.current) / 1000), 'hi')}
          </p>
        </div>
      </div>

      <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-ink-700">
        <div
          className="h-full w-full origin-left rounded-full bg-disha-purple transition-ui"
          style={{ transform: `scaleX(${(pos + (selected !== null ? 1 : 0)) / mcqs.length})` }}
        />
      </div>

      <section className="rounded-[20px] border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 p-4 sm:p-5 shadow-xs">
        <div className="flex items-start justify-between gap-2">
          <p className="text-[15px] font-semibold leading-relaxed text-slate-900 dark:text-white">{mcq.question}</p>
          {mcq.difficulty && (
            <span className="shrink-0 rounded-full bg-slate-100 dark:bg-ink-700 px-2 py-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-300">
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
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 dark:bg-ink-700 text-xs font-bold text-slate-600 dark:text-slate-300">
                  {selected !== null && isCorrect ? <Check className="h-4 w-4 text-emerald-600" /> : selected !== null && isPicked && !isCorrect ? <X className="h-4 w-4 text-rose-600" /> : letters[i]}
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
            {!record.data.videoId.startsWith('disha_') && (
              <a
                href={youtubeShortUrlAt(record.data.videoId, mcq.timestamp)}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-disha-purple dark:text-disha-purple-light"
              >
                <Clock3 className="h-3.5 w-3.5" /> वीडियो में {formatTime(mcq.timestamp)} पर देखो
              </a>
            )}
          </div>
        )}
      </section>

      <button
        type="button"
        disabled={selected === null}
        onClick={next}
        className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-disha-purple text-sm font-bold text-white disabled:opacity-40 active:scale-[0.99]"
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
    </div>
  )
}
