import * as React from 'react'
import { ArrowLeft, Clock3, FileDown, Lightbulb, Play, Sparkles, Table2 } from 'lucide-react'
import { formatTime, youtubeShortUrlAt } from '../lib/format'
import type { NoteRecord, NotesData, Section } from '../lib/types'

function TimestampPill({ videoId, sec }: { videoId: string; sec: number }) {
  const cls =
    'inline-flex items-center gap-1 rounded-full bg-disha-purple/10 dark:bg-disha-purple-light/15 px-2.5 py-1 text-xs font-semibold text-disha-purple dark:text-disha-purple-light'
  if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) {
    return (
      <span className={cls}>
        <Clock3 className="h-3.5 w-3.5" />
        {formatTime(sec)}
      </span>
    )
  }
  return (
    <a href={youtubeShortUrlAt(videoId, sec)} target="_blank" rel="noreferrer" className={cls}>
      <Clock3 className="h-3.5 w-3.5" />
      {formatTime(sec)}
    </a>
  )
}

const VISUAL_LABEL: Record<string, string> = {
  flow: 'प्रवाह',
  cycle: 'चक्र',
  compare: 'तुलना',
  points: 'मुख्य बिंदु',
}

function SectionCard({ section, videoId, index }: { section: Section; videoId: string; index: number }) {
  const visual = section.visual && section.visual.steps.length > 1 ? section.visual : null
  return (
    <section className="rounded-[24px] border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 p-4 sm:p-5 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2.5">
          <span aria-hidden className="pt-0.5 text-[22px] font-black leading-none text-disha-purple/20 dark:text-disha-purple-light/25">
            {String(index + 1).padStart(2, '0')}
          </span>
          <h3 className="min-w-0 pt-0.5 font-hindi text-base font-bold leading-snug text-slate-900 dark:text-white">{section.heading}</h3>
        </div>
        <TimestampPill videoId={videoId} sec={section.startTime} />
      </div>

      {visual && (
        <div className="mt-3 rounded-2xl bg-disha-purple/5 dark:bg-disha-purple-light/5 p-3">
          <p className="text-[11px] font-bold uppercase tracking-wide text-disha-purple dark:text-disha-purple-light">
            {visual.title || VISUAL_LABEL[visual.kind] || 'आरेख'}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {visual.steps.map((step, i) => (
              <React.Fragment key={i}>
                {i > 0 && <span aria-hidden className="text-disha-purple dark:text-disha-purple-light text-xs">→</span>}
                <span className="rounded-lg bg-white dark:bg-ink-800 border border-disha-purple/20 px-2 py-1 text-xs font-medium text-slate-800 dark:text-slate-100">
                  {step}
                </span>
              </React.Fragment>
            ))}
          </div>
        </div>
      )}

      {section.points.length > 0 && (
        <ul className="mt-3 space-y-2">
          {section.points.map((point, i) => (
            <li key={i} className="flex gap-2.5 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
              <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-disha-purple" />
              <span>{point}</span>
            </li>
          ))}
        </ul>
      )}

      {section.questions && section.questions.length > 0 && (
        <div className="mt-4 space-y-2.5">
          {section.questions.map((qa, i) => (
            <div key={i} className="rounded-2xl bg-slate-50 dark:bg-ink-900 p-3">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">प्र. {qa.question}</p>
              <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                <span className="font-semibold text-emerald-600 dark:text-emerald-400">उत्तर: </span>
                {qa.answer}
              </p>
            </div>
          ))}
        </div>
      )}

      {section.definitions && section.definitions.length > 0 && (
        <div className="mt-4 space-y-2">
          {section.definitions.map((def, i) => (
            <p key={i} className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
              <span className="font-bold text-slate-900 dark:text-white">{def.term}:</span> {def.meaning}
            </p>
          ))}
        </div>
      )}

      {section.formulas && section.formulas.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {section.formulas.map((f, i) => (
            <span key={i} className="rounded-xl bg-amber-500/10 border border-amber-500/25 px-3 py-1.5 text-sm font-mono font-semibold text-amber-800 dark:text-amber-300">
              {f.name ? `${f.name}: ` : ''}
              {f.formula}
            </span>
          ))}
        </div>
      )}

      {section.tables && section.tables.length > 0 &&
        section.tables.map((table, ti) => (
          <div key={ti} className="mt-4 overflow-x-auto rounded-2xl border border-slate-200 dark:border-ink-600">
            {table.title && (
              <p className="flex items-center gap-1.5 bg-slate-50 dark:bg-ink-900 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                <Table2 className="h-3.5 w-3.5" /> {table.title}
              </p>
            )}
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-disha-purple/10 dark:bg-disha-purple-light/10 text-left">
                  {table.headers.map((h, hi) => (
                    <th key={hi} className="px-3 py-2 font-semibold text-slate-800 dark:text-slate-100">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((row, ri) => (
                  <tr key={ri} className="border-t border-slate-200 dark:border-ink-600">
                    {row.map((cell, ci) => (
                      <td key={ci} className="px-3 py-2 text-slate-700 dark:text-slate-200">{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

      {section.examTip && (
        <p className="mt-4 flex gap-2 rounded-2xl bg-rose-500/8 dark:bg-rose-400/10 border border-rose-500/20 p-3 text-sm leading-relaxed text-rose-800 dark:text-rose-200">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0" />
          <span><span className="font-bold">परीक्षा टिप: </span>{section.examTip}</span>
        </p>
      )}

      {section.yaadRakho && section.yaadRakho.length > 0 && (
        <div className="mt-3 rounded-2xl bg-amber-500/8 dark:bg-amber-400/10 border border-amber-500/20 p-3">
          <p className="flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-300">
            <Lightbulb className="h-3.5 w-3.5" /> याद रखो
          </p>
          <ul className="mt-1.5 space-y-1">
            {section.yaadRakho.map((tip, i) => (
              <li key={i} className="text-sm text-amber-900 dark:text-amber-100">• {tip}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

export async function printNotes(record: NoteRecord): Promise<boolean> {
  try {
    const { Capacitor, registerPlugin } = await import('@capacitor/core')
    if (Capacitor.isNativePlatform()) {
      const plugin = registerPlugin<{ print: (opts: { jobName: string }) => Promise<void> }>('DishaPrint')
      await plugin.print({ jobName: record.data.title || 'Disha Video Notes' })
      return true
    }
  } catch {
    /* fall through to browser print */
  }
  window.print()
  return false
}

export function NotesView({
  record,
  onBack,
  onPractice,
  onPrint,
}: {
  record: NoteRecord
  onBack: () => void
  onPractice: () => void
  onPrint: () => void
}) {
  const data: NotesData = record.data
  return (
    <div className="space-y-3.5">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="वापस"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-200"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="line-clamp-2 font-hindi text-base font-bold leading-snug text-slate-900 dark:text-white">{data.title}</h2>
          {(data.channel || data.durationSec) && (
            <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
              {[data.channel, data.durationSec ? `${Math.floor(data.durationSec / 60)} मिनट` : ''].filter(Boolean).join(' · ')}
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={onPractice}
          className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-disha-purple to-disha-purple-deep px-3 font-hindi text-sm font-bold text-white shadow-[0_12px_28px_-10px_rgba(112,69,216,0.7)] transition-ui active:scale-[0.98]"
        >
          <Play className="h-4.5 w-4.5" /> MCQ अभ्यास करो
        </button>
        <button
          type="button"
          onClick={onPrint}
          className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 px-3 font-hindi text-sm font-bold text-slate-800 dark:text-slate-100 shadow-card transition-ui active:scale-[0.98]"
        >
          <FileDown className="h-4.5 w-4.5" /> PDF / प्रिंट
        </button>
      </div>

      <p className="border-l-4 border-disha-purple pl-4 font-hindi text-[15px] leading-[1.75] text-slate-700 dark:text-slate-200">
        {data.overview}
      </p>

      {data.summary.length > 0 && (
        <section className="rounded-[24px] border border-disha-purple/25 bg-gradient-to-br from-disha-purple/10 via-disha-purple/5 to-transparent dark:from-disha-purple-light/10 dark:via-disha-purple-light/5 p-4 sm:p-5">
          <h3 className="flex items-center gap-1.5 font-hindi text-sm font-bold text-disha-purple dark:text-disha-purple-light">
            <Sparkles className="h-4 w-4" /> त्वरित दोहराव (Quick Revision)
          </h3>
          <ol className="mt-3 space-y-2.5">
            {data.summary.map((line, i) => (
              <li key={i} className="flex gap-2.5 text-sm leading-relaxed text-slate-800 dark:text-slate-100">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-disha-purple to-disha-purple-deep text-[11px] font-black text-white">
                  {i + 1}
                </span>
                <span className="pt-0.5">{line}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {data.sections.map((section, i) => (
        <SectionCard key={i} section={section} videoId={data.videoId} index={i} />
      ))}

      <p className="px-1 text-center text-[11px] text-slate-400 dark:text-slate-500">
        नोट्स आपके फोन में सहेजे गए हैं · समय पर दबाने से वीडियो वहीं से खुलेगा
      </p>
    </div>
  )
}

export function NotesPrintSheet({ record }: { record: NoteRecord }) {
  const data: NotesData = record.data
  const letters = ['A', 'B', 'C', 'D']
  return (
    <div className="ai-notes-print-sheet mx-auto w-full max-w-[820px] bg-white p-6 text-slate-900 sm:p-10">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-black tracking-[0.18em] text-disha-purple">DISHA PYQ · AI VIDEO NOTES</p>
        <p className="text-[11px] font-semibold text-slate-400">dishapyq.online</p>
      </div>
      <div aria-hidden className="mt-2 h-[3px] rounded-full bg-gradient-to-r from-disha-purple via-disha-purple-deep to-disha-purple-light" />
      <h1 className="mt-4 font-hindi text-2xl font-black leading-snug">{data.title}</h1>
      {data.channel && <p className="mt-1 text-sm text-slate-500">{data.channel}</p>}
      <p className="mt-4 text-sm leading-relaxed">{data.overview}</p>

      {data.summary.length > 0 && (
        <section className="mt-6 rounded-xl border-2 border-dashed border-disha-purple/50 p-4">
          <h2 className="text-base font-bold text-disha-purple">त्वरित दोहराव</h2>
          <ol className="mt-2 space-y-1.5">
            {data.summary.map((line, i) => (
              <li key={i} className="text-sm leading-relaxed">
                <span className="font-bold">{i + 1}.</span> {line}
              </li>
            ))}
          </ol>
        </section>
      )}

      {data.sections.map((section, si) => (
        <section key={si} className="mt-7 break-inside-avoid">
          <h2 className="flex flex-wrap items-baseline gap-2 text-lg font-bold">
            <span>{si + 1}. {section.heading}</span>
            <span className="text-sm font-semibold text-disha-purple">({data.videoId.startsWith('disha_') ? '' : `${formatTime(section.startTime)}`})</span>
          </h2>
          <ul className="mt-2 space-y-1.5">
            {section.points.map((point, i) => (
              <li key={i} className="flex gap-2 text-sm leading-relaxed">
                <span aria-hidden>✓</span>
                <span>{point}</span>
              </li>
            ))}
          </ul>
          {section.definitions && section.definitions.map((def, i) => (
            <p key={`d${i}`} className="mt-1.5 text-sm"><span className="font-bold">{def.term}:</span> {def.meaning}</p>
          ))}
          {section.formulas && section.formulas.length > 0 && (
            <p className="mt-1.5 text-sm font-mono font-semibold">
              {section.formulas.map((f) => `${f.name ? `${f.name}: ` : ''}${f.formula}`).join(' · ')}
            </p>
          )}
          {section.examTip && <p className="mt-2 text-sm"><span className="font-bold">परीक्षा टिप:</span> {section.examTip}</p>}
          {section.yaadRakho && section.yaadRakho.length > 0 && (
            <p className="mt-1 text-sm"><span className="font-bold">याद रखो:</span> {section.yaadRakho.join(' · ')}</p>
          )}
          {section.tables && section.tables.map((table, ti) => (
            <table key={ti} className="mt-3 w-full border-collapse text-sm">
              <thead>
                <tr>{table.headers.map((h, hi) => <th key={hi} className="border border-slate-300 bg-slate-50 px-2 py-1.5 text-left">{h}</th>)}</tr>
              </thead>
              <tbody>
                {table.rows.map((row, ri) => (
                  <tr key={ri}>{row.map((cell, ci) => <td key={ci} className="border border-slate-300 px-2 py-1.5">{cell}</td>)}</tr>
                ))}
              </tbody>
            </table>
          ))}
        </section>
      ))}

      {data.mcqs.length > 0 && (
        <section className="mt-8 break-inside-avoid">
          <h2 className="text-lg font-bold">अभ्यास प्रश्न — उत्तर कुंजी</h2>
          <ol className="mt-2 space-y-1">
            {data.mcqs.map((mcq, i) => (
              <li key={i} className="text-sm">
                <span className="font-bold">{i + 1}.</span> ({letters[mcq.correctIndex]}) {mcq.options[mcq.correctIndex]}
                <span className="text-slate-500"> — {mcq.explanation}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <p className="mt-8 border-t border-slate-200 pt-3 text-center text-[11px] text-slate-400">
        Disha PYQ · dishapyq.online
      </p>
    </div>
  )
}
