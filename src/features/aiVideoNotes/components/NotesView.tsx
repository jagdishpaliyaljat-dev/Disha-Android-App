import * as React from 'react'
import { ArrowLeft, FileDown, Play, Star } from 'lucide-react'
import { formatDuration, formatTime } from '../lib/format'
import type { NoteRecord, NotesData, Section, SectionVisual } from '../lib/types'
import { InAppVideoModal, isRealYouTubeId } from './InAppVideoModal'

const SECTION_INKS = [
  {
    text: 'text-[#B91C1C] dark:text-red-400',
    wave: 'text-[#F87171] dark:text-red-400',
  },
  {
    text: 'text-[#1D4ED8] dark:text-blue-400',
    wave: 'text-[#60A5FA] dark:text-blue-400',
  },
  {
    text: 'text-[#15803D] dark:text-emerald-400',
    wave: 'text-[#4ADE80] dark:text-emerald-400',
  },
  {
    text: 'text-[#6D28D9] dark:text-violet-400',
    wave: 'text-disha-purple-light dark:text-violet-400',
  },
] as const

function WavyUnderline({ className }: { className: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 180 8"
      preserveAspectRatio="none"
      className={`mt-0.5 h-[6px] w-44 max-w-full ${className}`}
      fill="none"
    >
      <path
        d="M1 4 Q 5 1, 9 4 T 17 4 T 25 4 T 33 4 T 41 4 T 49 4 T 57 4 T 65 4 T 73 4 T 81 4 T 89 4 T 97 4 T 105 4 T 113 4 T 121 4 T 129 4 T 137 4 T 145 4 T 153 4 T 161 4 T 169 4 T 177 4"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  )
}

function RedPlayPill({
  videoId,
  sec,
  interactive,
  onOpenVideo,
}: {
  videoId: string
  sec: number
  interactive: boolean
  onOpenVideo?: (sec: number) => void
}) {
  if (videoId.startsWith('disha_') && sec === 0) return null
  const label = formatTime(sec)
  const cls =
    'inline-flex shrink-0 items-center gap-1 rounded-full bg-[#DC2626] px-2.5 py-0.5 tabular-nums text-xs font-bold leading-none text-white shadow-2xs'

  if (!interactive || !isRealYouTubeId(videoId)) {
    return (
      <span className={cls}>
        <span aria-hidden className="text-[12px]">▶</span>
        {label}
      </span>
    )
  }

  return (
    <button
      type="button"
      onClick={() => onOpenVideo?.(sec)}
      className={`${cls} transition-opacity hover:opacity-90 active:scale-95`}
    >
      <span aria-hidden className="text-[12px]">▶</span>
      {label}
    </button>
  )
}

function VisualDiagramCard({ visual, forPrint }: { visual: SectionVisual; forPrint: boolean }) {
  const isTwoCol = visual.kind === 'compare' || visual.kind === 'points'

  return (
    <div
      className={`mt-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 dark:border-slate-700 dark:bg-slate-900/50 ${
        forPrint ? 'break-inside-avoid' : ''
      }`}
    >
      {visual.title && (
        <p className="mb-2.5 font-handwriting text-[14.5px] font-bold text-[#1E40AF] dark:text-blue-300">
          {visual.title}
        </p>
      )}

      {isTwoCol ? (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {visual.steps.map((step, i) => (
            <div
              key={i}
              className="flex items-start gap-2 rounded-lg border border-slate-200/80 bg-white px-3 py-2 font-handwriting text-[14.5px] text-slate-800 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100"
            >
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#1D4ED8] dark:bg-blue-400" />
              <span>{step}</span>
            </div>
          ))}
        </div>
      ) : (
        <ol className="space-y-2">
          {visual.steps.map((step, i) => (
            <li
              key={i}
              className="flex items-center gap-2.5 font-handwriting text-[15px] text-slate-800 dark:text-slate-100"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1D4ED8] tabular-nums text-[12px] font-bold text-white">
                {i + 1}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

function SectionBlock({
  section,
  videoId,
  index,
  forPrint,
  onOpenVideo,
}: {
  section: Section
  videoId: string
  index: number
  forPrint: boolean
  onOpenVideo?: (sec: number) => void
}) {
  const ink = SECTION_INKS[index % SECTION_INKS.length]
  const visual = section.visual && section.visual.steps.length > 1 ? section.visual : null

  return (
    <section
      id={forPrint ? undefined : `note-sec-${index}`}
      className={`mt-6 ${forPrint ? 'break-inside-avoid' : 'scroll-mt-4'}`}
    >
      {/* Circled Number + Colored Heading + Wavy Underline + Red Timestamp */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-[1.5px] border-slate-800 font-handwriting text-[14px] font-bold text-slate-900 dark:border-slate-300 dark:text-white">
            {index + 1}
          </span>
          <div className="min-w-0 flex-1">
            <h3 className={`font-handwriting text-[19px] font-bold leading-snug ${ink.text}`}>
              {section.heading}
            </h3>
            <WavyUnderline className={ink.wave} />
          </div>
        </div>
        <RedPlayPill
          videoId={videoId}
          sec={section.startTime}
          interactive={!forPrint}
          onOpenVideo={onOpenVideo}
        />
      </div>

      {/* Visual Card (1, 2, 3... Blue Circles or 2-Col Grid) */}
      {visual && <VisualDiagramCard visual={visual} forPrint={forPrint} />}

      {/* Alternating Red & Green Arrow Bullets */}
      {section.points.length > 0 && (
        <ul className="mt-3 space-y-1.5 pl-1">
          {section.points.map((point, i) => (
            <li
              key={i}
              className="flex items-start gap-2 font-handwriting text-[15.5px] leading-[1.65] text-slate-900 dark:text-slate-100"
            >
              <span
                aria-hidden
                className={`mt-0.5 shrink-0 text-sm font-bold ${
                  i % 2 === 0 ? 'text-[#DC2626] dark:text-red-400' : 'text-[#15803D] dark:text-emerald-400'
                }`}
              >
                ➔
              </span>
              <span>{point}</span>
            </li>
          ))}
        </ul>
      )}

      {/* Subsections */}
      {section.subsections && section.subsections.length > 0 && (
        <div className="mt-3 space-y-2.5 pl-4">
          {section.subsections.map((sub, si) => (
            <div key={si} className={forPrint ? 'break-inside-avoid' : undefined}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className={`font-handwriting text-[16px] font-bold ${ink.text}`}>
                  {sub.heading}
                </h4>
                {typeof sub.startTime === 'number' && (
                  <RedPlayPill
                    videoId={videoId}
                    sec={sub.startTime}
                    interactive={!forPrint}
                    onOpenVideo={onOpenVideo}
                  />
                )}
              </div>
              {sub.points.length > 0 && (
                <ul className="mt-1 space-y-1">
                  {sub.points.map((pt, pi) => (
                    <li
                      key={pi}
                      className="flex items-start gap-2 font-handwriting text-[15px] leading-[1.6] text-slate-800 dark:text-slate-200"
                    >
                      <span
                        aria-hidden
                        className={`mt-0.5 shrink-0 text-xs font-bold ${
                          pi % 2 === 0 ? 'text-[#DC2626]' : 'text-[#15803D]'
                        }`}
                      >
                        ➔
                      </span>
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}

      {/* परिभाषाएँ (Soft Lavender Box with Left Purple Border) */}
      {section.definitions && section.definitions.length > 0 && (
        <div className="mt-3.5 rounded-r-xl border-l-4 border-[#6D28D9] bg-[#F5F3FF]/85 px-3.5 py-2.5 dark:bg-purple-950/30">
          <p className="font-handwriting text-[13.5px] font-bold text-[#6D28D9] dark:text-purple-300">
            परिभाषाएँ
          </p>
          <div className="mt-1 space-y-1">
            {section.definitions.map((def, i) => (
              <p
                key={i}
                className="font-handwriting text-[15px] leading-[1.6] text-slate-900 dark:text-slate-100"
              >
                <span className="font-bold text-[#6D28D9] dark:text-purple-300">{def.term}</span>
                <span className="mx-1.5 font-bold text-[#6D28D9] dark:text-purple-300">→</span>
                <span>{def.meaning}</span>
              </p>
            ))}
          </div>
        </div>
      )}

      {/* Formulas */}
      {section.formulas && section.formulas.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2 pl-1">
          {section.formulas.map((f, i) => (
            <div
              key={i}
              className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 dark:border-slate-600 dark:bg-slate-800"
            >
              <p className="tabular-nums text-[12.5px] font-bold text-slate-900 dark:text-slate-100">
                {f.name ? <span className="text-[#1D4ED8] dark:text-blue-300">{f.name}: </span> : null}
                {f.formula}
              </p>
              {f.note && (
                <p className="mt-0.5 font-handwriting text-[13.5px] text-slate-600 dark:text-slate-300">
                  {f.note}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {/* वीडियो के प्रश्न (Soft Lavender Box with Circled Q / A) */}
      {section.questions && section.questions.length > 0 && (
        <div
          className={`mt-3.5 rounded-r-xl border-l-4 border-[#6D28D9] bg-[#F5F3FF]/85 px-3.5 py-2.5 dark:bg-purple-950/30 ${
            forPrint ? 'break-inside-avoid' : ''
          }`}
        >
          <p className="font-handwriting text-[13.5px] font-bold text-[#6D28D9] dark:text-purple-300">
            वीडियो के प्रश्न
          </p>
          <div className="mt-1.5 space-y-2">
            {section.questions.map((qa, i) => (
              <div key={i} className="space-y-1">
                <p className="flex items-start gap-2 font-handwriting text-[15px] font-bold text-slate-900 dark:text-slate-100">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#6D28D9] tabular-nums text-[12px] font-bold text-[#6D28D9] dark:border-purple-300 dark:text-purple-300">
                    Q
                  </span>
                  <span>{qa.question}</span>
                </p>
                <p className="flex items-start gap-2 font-handwriting text-[14.5px] text-slate-800 dark:text-slate-200">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#15803D] tabular-nums text-[12px] font-bold text-[#15803D] dark:border-emerald-400 dark:text-emerald-400">
                    A
                  </span>
                  <span>{qa.answer}</span>
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Yellow-Header Table */}
      {section.tables &&
        section.tables.length > 0 &&
        section.tables.map((table, ti) => (
          <div
            key={ti}
            className={`mt-3.5 overflow-x-auto rounded-lg border border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900 ${
              forPrint ? 'break-inside-avoid' : ''
            }`}
          >
            <table className="w-full border-collapse text-sm">
              <thead>
                {table.title && (
                  <tr className="bg-[#FEF08A]/85 dark:bg-amber-900/40">
                    <th
                      colSpan={table.headers.length}
                      className="border-b border-amber-300 px-3 py-1.5 text-left font-handwriting text-[14px] font-bold text-[#92400E] dark:border-amber-700 dark:text-amber-200"
                    >
                      {table.title}
                    </th>
                  </tr>
                )}
                <tr className="bg-[#FEF08A]/70 text-left dark:bg-amber-900/30">
                  {table.headers.map((h, hi) => (
                    <th
                      key={hi}
                      className="border-b border-r border-slate-300 px-3 py-1.5 font-handwriting text-[14.5px] font-bold text-[#92400E] last:border-r-0 dark:border-slate-600 dark:text-amber-200"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((row, ri) => (
                  <tr key={ri} className="border-t border-slate-300 dark:border-slate-700">
                    {row.map((cell, ci) => (
                      <td
                        key={ci}
                        className={`border-r border-slate-300 px-3 py-1.5 font-handwriting text-[14.5px] last:border-r-0 dark:border-slate-700 ${
                          ci === 0
                            ? 'font-bold text-slate-900 dark:text-white'
                            : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

      {/* ★ याद रखो (Soft Mint-Green Box with Left Green Border) */}
      {section.yaadRakho && section.yaadRakho.length > 0 && (
        <div
          className={`mt-3.5 rounded-r-xl border-l-4 border-[#15803D] bg-[#DCFCE7]/75 px-3.5 py-2.5 dark:bg-emerald-950/30 ${
            forPrint ? 'break-inside-avoid' : ''
          }`}
        >
          <p className="font-handwriting text-[14px] font-bold text-[#15803D] dark:text-emerald-300">
            ★ याद रखो
          </p>
          <ul className="mt-1 space-y-0.5">
            {section.yaadRakho.map((tip, i) => (
              <li
                key={i}
                className="flex items-start gap-1.5 font-handwriting text-[14.5px] leading-[1.55] text-slate-900 dark:text-emerald-100"
              >
                <span aria-hidden className="font-bold text-[#15803D] dark:text-emerald-400">→</span>
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* ★ एग्जाम टिप (Red Star + Red Oval Pill + Text) */}
      {section.examTip && (
        <div className={`mt-3 flex items-start gap-2 pl-0.5 ${forPrint ? 'break-inside-avoid' : ''}`}>
          <Star className="mt-1 h-4 w-4 shrink-0 fill-[#DC2626] text-[#DC2626]" />
          <p className="font-handwriting text-[15px] leading-[1.6] text-slate-900 dark:text-slate-100">
            <span className="mr-2 inline-block rounded-full border border-[#DC2626] px-2.5 py-0.5 text-[13px] font-bold text-[#DC2626] dark:border-red-400 dark:text-red-300">
              एग्जाम टिप
            </span>
            {section.examTip}
          </p>
        </div>
      )}
    </section>
  )
}

function DishaNotesDocument({
  data,
  forPrint,
  onSelectSection,
  onOpenVideo,
}: {
  data: NotesData
  forPrint: boolean
  onSelectSection?: (index: number) => void
  onOpenVideo?: (sec: number) => void
}) {
  const metaLine = [
    data.channel,
    data.durationSec ? formatDuration(data.durationSec, 'hi') : '',
    data.language === 'hi' ? 'हिंदी' : data.language === 'en' ? 'English' : 'Hinglish',
    data.style === 'short' ? 'संक्षिप्त' : 'विस्तृत',
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <div className="bg-white px-4 py-6 text-slate-900 sm:px-8 sm:py-8 dark:bg-slate-950 dark:text-slate-100">
      {/* Centered Crimson Title + Blue Double Underline + Slate Subtitle */}
      <header className="text-center">
        <h1 className="font-handwriting text-[26px] font-bold leading-snug text-[#B91C1C] sm:text-[32px] dark:text-red-400">
          {data.title}
        </h1>
        <div
          aria-hidden
          className="mx-auto mt-2.5 w-full border-b-[3px] border-double border-[#1E40AF] dark:border-blue-400"
        />
        {metaLine && (
          <p className="mt-2 font-handwriting text-[14px] font-medium text-slate-600 dark:text-slate-300">
            {metaLine}
          </p>
        )}
      </header>

      {/* विषय सूची (Dotted Leader Index + Red ▶ 00:00 Pill) */}
      {data.sections.length > 0 && (
        <section className="mt-5">
          <p className="font-handwriting text-[13.5px] font-semibold text-slate-500 dark:text-slate-400">
            विषय सूची
          </p>
          <ol className="mt-2 space-y-1.5">
            {data.sections.map((sec, idx) => (
              <li key={idx} className="flex items-center gap-2">
                <span className="w-5 shrink-0 font-handwriting text-[14.5px] font-bold text-[#DC2626] dark:text-red-400">
                  {idx + 1}.
                </span>
                {onSelectSection ? (
                  <button
                    type="button"
                    onClick={() => onSelectSection(idx)}
                    className="min-w-0 truncate text-left font-handwriting text-[15px] font-bold text-slate-900 hover:underline dark:text-slate-100"
                  >
                    {sec.heading}
                  </button>
                ) : (
                  <span className="min-w-0 truncate font-handwriting text-[15px] font-bold text-slate-900 dark:text-slate-100">
                    {sec.heading}
                  </span>
                )}
                <span
                  aria-hidden
                  className="min-w-[16px] flex-1 border-b border-dotted border-slate-400/80"
                />
                <RedPlayPill
                  videoId={data.videoId}
                  sec={sec.startTime}
                  interactive={!forPrint}
                  onOpenVideo={onOpenVideo}
                />
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* All Sections */}
      {data.sections.map((section, i) => (
        <SectionBlock
          key={i}
          section={section}
          videoId={data.videoId}
          index={i}
          forPrint={forPrint}
          onOpenVideo={onOpenVideo}
        />
      ))}

      {/* Quick Revision (before Practice MCQs) */}
      {data.summary.length > 0 && (
        <section
          className={`mt-7 rounded-r-xl border-l-4 border-[#15803D] bg-[#DCFCE7]/70 px-4 py-3 dark:bg-emerald-950/30 ${
            forPrint ? 'break-inside-avoid' : ''
          }`}
        >
          <p className="font-handwriting text-[15px] font-bold text-[#15803D] dark:text-emerald-300">
            ★ त्वरित दोहराव (Quick Revision)
          </p>
          <ul className="mt-1.5 space-y-1">
            {data.summary.map((line, i) => (
              <li
                key={i}
                className="flex items-start gap-2 font-handwriting text-[15px] leading-[1.55] text-slate-900 dark:text-emerald-100"
              >
                <span aria-hidden className="font-bold text-[#15803D] dark:text-emerald-400">→</span>
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Practice MCQs (उदा. 1., Green → Options, हल:, उत्तर:, Red ▶ Timestamp) */}
      {forPrint && data.mcqs.length > 0 && (
        <section className="mt-7 border-t border-slate-200 pt-5">
          <div className="space-y-5">
            {data.mcqs.map((mcq, i) => {
              const letters = ['A', 'B', 'C', 'D']
              return (
                <div key={i} className="break-inside-avoid">
                  <p className="font-handwriting text-[15.5px] font-bold text-[#1E40AF]">
                    उदा. {i + 1}. <span className="text-slate-900">{mcq.question}</span>
                  </p>
                  <ul className="mt-1.5 space-y-0.5 pl-3">
                    {mcq.options.map((opt, oi) => (
                      <li
                        key={oi}
                        className="flex items-start gap-2 font-handwriting text-[14.5px] text-slate-800"
                      >
                        <span aria-hidden className="font-bold text-[#15803D]">→</span>
                        <span>
                          {letters[oi] || oi + 1}. {opt}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {mcq.explanation && (
                    <p className="mt-1.5 font-handwriting text-[14px] text-slate-700">
                      <span className="font-bold">हल: </span>
                      {mcq.explanation}
                    </p>
                  )}
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <p className="font-handwriting text-[14.5px] font-bold text-[#15803D]">
                      उत्तर: {letters[mcq.correctIndex] || mcq.correctIndex + 1}.{' '}
                      {mcq.options[mcq.correctIndex]}
                    </p>
                    <RedPlayPill
                      videoId={data.videoId}
                      sec={mcq.timestamp}
                      interactive={false}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {/* Footer */}
      <footer className="mt-8 border-t border-slate-200 pt-3 text-center font-handwriting text-[12.5px] text-slate-500 dark:border-slate-700 dark:text-slate-400">
        disha.ai · YouTube Notes
      </footer>
    </div>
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
  const [videoAt, setVideoAt] = React.useState<number | null>(null)

  const scrollToSection = (idx: number) => {
    const el = document.getElementById(`note-sec-${idx}`)
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="space-y-3.5">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="वापस"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 dark:border-ink-600 dark:bg-ink-800 dark:text-slate-200"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="line-clamp-2 font-handwriting text-lg font-bold leading-snug text-slate-900 dark:text-white">
            {data.title}
          </h2>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={onPractice}
          className="flex min-h-[50px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-disha-purple to-disha-purple-deep px-3 font-hindi text-sm font-bold text-white shadow-[0_12px_28px_-10px_rgba(112,69,216,0.7)] transition-ui active:scale-[0.98]"
        >
          <Play className="h-4.5 w-4.5" /> MCQ अभ्यास करो
        </button>
        <button
          type="button"
          onClick={onPrint}
          className="flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 font-hindi text-sm font-bold text-slate-800 shadow-card transition-ui active:scale-[0.98] dark:border-ink-600 dark:bg-ink-800 dark:text-slate-100"
        >
          <FileDown className="h-4.5 w-4.5" /> PDF / प्रिंट
        </button>
      </div>

      <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card dark:border-slate-700 dark:bg-slate-950">
        <DishaNotesDocument
          data={data}
          forPrint={false}
          onSelectSection={scrollToSection}
          onOpenVideo={(sec) => setVideoAt(sec)}
        />
      </article>

      <p className="px-1 text-center text-[12px] text-slate-400 dark:text-slate-500">
        नोट्स आपके फोन में सहेजे गए हैं · समय पर दबाने से वीडियो यहीं ऐप में खुलेगा
      </p>

      {videoAt !== null && (
        <InAppVideoModal
          videoId={data.videoId}
          startSec={videoAt}
          title={data.title}
          onClose={() => setVideoAt(null)}
        />
      )}
    </div>
  )
}

export function NotesPrintSheet({ record }: { record: NoteRecord }) {
  return (
    <div className="ai-notes-print-sheet mx-auto w-full max-w-[840px] overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-card">
      <DishaNotesDocument data={record.data} forPrint={true} />
    </div>
  )
}
