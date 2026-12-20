import * as React from 'react'
import { ArrowLeft, FileDown, Play, Star } from 'lucide-react'
import { formatDuration, formatTime } from '../lib/format'
import type { NoteRecord, NotesData, Section, SectionVisual } from '../lib/types'
import { InAppVideoModal, isRealYouTubeId } from './InAppVideoModal'

const SECTION_INKS = [
  {
    text: 'text-[#B91C1C] dark:text-red-400',
    wave: 'text-[#F87171] dark:text-red-400',
    badge: 'border-[#DC2626]/30 bg-[#FEF2F2] text-[#B91C1C] dark:border-red-500/40 dark:bg-red-950/40 dark:text-red-300',
    rule: 'bg-[#DC2626]',
  },
  {
    text: 'text-[#1D4ED8] dark:text-blue-400',
    wave: 'text-[#60A5FA] dark:text-blue-400',
    badge: 'border-[#1D4ED8]/30 bg-[#EFF6FF] text-[#1D4ED8] dark:border-blue-500/40 dark:bg-blue-950/40 dark:text-blue-300',
    rule: 'bg-[#1D4ED8]',
  },
  {
    text: 'text-[#15803D] dark:text-emerald-400',
    wave: 'text-[#4ADE80] dark:text-emerald-400',
    badge: 'border-[#15803D]/30 bg-[#F0FDF4] text-[#15803D] dark:border-emerald-500/40 dark:bg-emerald-950/40 dark:text-emerald-300',
    rule: 'bg-[#15803D]',
  },
  {
    text: 'text-[#6D28D9] dark:text-violet-400',
    wave: 'text-disha-purple-light dark:text-violet-400',
    badge: 'border-[#6D28D9]/30 bg-[#F5F3FF] text-[#6D28D9] dark:border-violet-500/40 dark:bg-violet-950/40 dark:text-violet-300',
    rule: 'bg-[#6D28D9]',
  },
] as const

function youtubeTimestampUrl(videoId: string, sec: number): string {
  const safeSec = Math.max(0, Math.floor(sec))
  return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}${safeSec > 0 ? `&t=${safeSec}s` : ''}`
}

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
    'ai-print-pill inline-flex shrink-0 items-center gap-1 rounded-full bg-[#DC2626] px-2.5 py-1 tabular-nums font-sans text-[11px] font-bold leading-none text-white shadow-2xs'

  if (!isRealYouTubeId(videoId)) {
    return (
      <span className={cls}>
        <span aria-hidden className="text-[9px]">▶</span>
        {label}
      </span>
    )
  }

  if (!interactive) {
    return (
      <a
        href={youtubeTimestampUrl(videoId, sec)}
        target="_blank"
        rel="noopener noreferrer"
        className={cls}
      >
        <span aria-hidden className="text-[9px]">▶</span>
        {label}
      </a>
    )
  }

  return (
    <button
      type="button"
      onClick={() => onOpenVideo?.(sec)}
      className={`${cls} transition-opacity hover:opacity-90 active:scale-95`}
    >
      <span aria-hidden className="text-[9px]">▶</span>
      {label}
    </button>
  )
}

function VisualDiagramCard({ visual, forPrint }: { visual: SectionVisual; forPrint: boolean }) {
  const isTwoCol = visual.kind === 'compare' || visual.kind === 'points'
  const textFont = forPrint ? 'font-hindi' : 'font-handwriting'

  return (
    <div
      className={`mt-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-700 dark:bg-slate-900/50 ${
        forPrint ? 'ai-print-card break-inside-avoid' : ''
      }`}
    >
      {visual.title && (
        <p className={`mb-2.5 ${textFont} text-[13.5px] font-bold tracking-tight text-[#1E40AF] dark:text-blue-300`}>
          {visual.title}
        </p>
      )}

      {isTwoCol ? (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {visual.steps.map((step, i) => (
            <div
              key={i}
              className={`flex items-start gap-2 rounded-lg border border-slate-200/90 bg-white px-3 py-2 ${textFont} text-[13.5px] leading-snug text-slate-800 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100`}
            >
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#1D4ED8] dark:bg-blue-400" />
              <span className="min-w-0 break-words">{step}</span>
            </div>
          ))}
        </div>
      ) : (
        <ol className="space-y-2">
          {visual.steps.map((step, i) => (
            <li
              key={i}
              className={`flex items-center gap-2.5 ${textFont} text-[13.5px] leading-snug text-slate-800 dark:text-slate-100`}
            >
              <span className="flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-full bg-[#1D4ED8] font-sans tabular-nums text-[11px] font-bold text-white">
                {i + 1}
              </span>
              <span className="min-w-0 break-words">{step}</span>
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
  const textFont = forPrint ? 'font-hindi' : 'font-handwriting'

  return (
    <section
      id={forPrint ? `note-print-sec-${index}` : `note-sec-${index}`}
      className={forPrint ? 'mt-7' : 'mt-6 scroll-mt-4'}
    >
      {/* Circled Number + Colored Heading + Clean Accent Rule + Red Timestamp */}
      <div className={`flex items-start justify-between gap-3 ${forPrint ? 'ai-print-keep-with-next border-b border-slate-200 pb-2' : 'flex-wrap'}`}>
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          <span
            className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border font-sans tabular-nums text-[13px] font-bold ${ink.badge}`}
          >
            {index + 1}
          </span>
          <div className="min-w-0 flex-1">
            <h3 className={`${textFont} ${forPrint ? 'text-[16.5px] leading-snug' : 'text-[19px] leading-snug'} font-bold ${ink.text}`}>
              {section.heading}
            </h3>
            {forPrint ? (
              <div aria-hidden className={`mt-1 h-[2px] w-16 rounded-full ${ink.rule}`} />
            ) : (
              <WavyUnderline className={ink.wave} />
            )}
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
        <ul className={`mt-3 space-y-2 ${forPrint ? 'pl-1 pr-1' : 'pl-1'}`}>
          {section.points.map((point, i) => (
            <li
              key={i}
              className={`flex items-start gap-2.5 ${textFont} ${
                forPrint ? 'text-[13.5px] leading-[1.65] text-slate-800' : 'text-[15.5px] leading-[1.65] text-slate-900 dark:text-slate-100'
              }`}
            >
              <span
                aria-hidden
                className={`mt-1 shrink-0 font-sans text-[12px] font-bold ${
                  i % 2 === 0 ? 'text-[#DC2626] dark:text-red-400' : 'text-[#15803D] dark:text-emerald-400'
                }`}
              >
                ▸
              </span>
              <span className="min-w-0 flex-1 break-words">{point}</span>
            </li>
          ))}
        </ul>
      )}

      {/* Subsections */}
      {section.subsections && section.subsections.length > 0 && (
        <div className="mt-3.5 space-y-3 pl-4">
          {section.subsections.map((sub, si) => (
            <div key={si} className={forPrint ? 'ai-print-avoid-break' : undefined}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className={`${textFont} ${forPrint ? 'text-[14.5px]' : 'text-[16px]'} font-bold ${ink.text}`}>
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
                <ul className="mt-1.5 space-y-1.5">
                  {sub.points.map((pt, pi) => (
                    <li
                      key={pi}
                      className={`flex items-start gap-2 ${textFont} ${
                        forPrint ? 'text-[13px] leading-[1.6] text-slate-800' : 'text-[15px] leading-[1.6] text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      <span
                        aria-hidden
                        className={`mt-1 shrink-0 font-sans text-[11px] font-bold ${
                          pi % 2 === 0 ? 'text-[#DC2626]' : 'text-[#15803D]'
                        }`}
                      >
                        ▸
                      </span>
                      <span className="min-w-0 flex-1 break-words">{pt}</span>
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
        <div className={`mt-4 rounded-xl border border-[#DDD6FE] border-l-4 border-l-[#6D28D9] bg-[#F5F3FF]/90 px-4 py-3 dark:border-purple-800/60 dark:border-l-purple-400 dark:bg-purple-950/30 ${forPrint ? 'ai-print-card' : ''}`}>
          <p className={`${textFont} text-[12.5px] font-bold uppercase tracking-wide text-[#6D28D9] dark:text-purple-300`}>
            परिभाषाएँ
          </p>
          <div className="mt-1.5 space-y-1.5">
            {section.definitions.map((def, i) => (
              <p
                key={i}
                className={`${textFont} ${forPrint ? 'text-[13px]' : 'text-[15px]'} leading-[1.6] text-slate-900 dark:text-slate-100`}
              >
                <span className="font-bold text-[#6D28D9] dark:text-purple-300">{def.term}</span>
                <span className="mx-1.5 font-sans font-bold text-[#6D28D9] dark:text-purple-300">→</span>
                <span>{def.meaning}</span>
              </p>
            ))}
          </div>
        </div>
      )}

      {/* Formulas */}
      {section.formulas && section.formulas.length > 0 && (
        <div className={`mt-3.5 flex flex-wrap gap-2 pl-1 ${forPrint ? 'ai-print-avoid-break' : ''}`}>
          {section.formulas.map((f, i) => (
            <div
              key={i}
              className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 dark:border-slate-600 dark:bg-slate-800"
            >
              <p className="font-sans tabular-nums text-[12.5px] font-bold text-slate-900 dark:text-slate-100">
                {f.name ? <span className="text-[#1D4ED8] dark:text-blue-300">{f.name}: </span> : null}
                {f.formula}
              </p>
              {f.note && (
                <p className={`mt-0.5 ${textFont} text-[12.5px] text-slate-600 dark:text-slate-300`}>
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
          className={`mt-4 rounded-xl border border-[#DDD6FE] border-l-4 border-l-[#6D28D9] bg-[#F5F3FF]/90 px-4 py-3 dark:border-purple-800/60 dark:border-l-purple-400 dark:bg-purple-950/30 ${
            forPrint ? 'ai-print-card break-inside-avoid' : ''
          }`}
        >
          <p className={`${textFont} text-[12.5px] font-bold uppercase tracking-wide text-[#6D28D9] dark:text-purple-300`}>
            वीडियो के प्रश्न
          </p>
          <div className="mt-2 space-y-2">
            {section.questions.map((qa, i) => (
              <div key={i} className="space-y-1.5">
                <p className={`flex items-start gap-2 ${textFont} ${forPrint ? 'text-[13px]' : 'text-[15px]'} font-bold leading-[1.55] text-slate-900 dark:text-slate-100`}>
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#6D28D9] font-sans tabular-nums text-[11px] font-bold text-[#6D28D9] dark:border-purple-300 dark:text-purple-300">
                    Q
                  </span>
                  <span className="min-w-0 flex-1 break-words">{qa.question}</span>
                </p>
                <p className={`flex items-start gap-2 ${textFont} ${forPrint ? 'text-[13px]' : 'text-[14.5px]'} leading-[1.55] text-slate-800 dark:text-slate-200`}>
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#15803D] font-sans tabular-nums text-[11px] font-bold text-[#15803D] dark:border-emerald-400 dark:text-emerald-400">
                    A
                  </span>
                  <span className="min-w-0 flex-1 break-words">{qa.answer}</span>
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Premium Table */}
      {section.tables &&
        section.tables.length > 0 &&
        section.tables.map((table, ti) => (
          <div
            key={ti}
            className={`mt-4 overflow-hidden rounded-xl border border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900 ${
              forPrint ? 'ai-print-card break-inside-avoid' : 'overflow-x-auto'
            }`}
          >
            <table className="w-full border-collapse text-sm">
              <thead>
                {table.title && (
                  <tr className="bg-[#FEF3C7] dark:bg-amber-900/40">
                    <th
                      colSpan={table.headers.length}
                      className={`border-b border-amber-300 px-3.5 py-2 text-left ${textFont} text-[13px] font-bold text-[#92400E] dark:border-amber-700 dark:text-amber-200`}
                    >
                      {table.title}
                    </th>
                  </tr>
                )}
                <tr className="bg-[#FEF9C3] text-left dark:bg-amber-900/30">
                  {table.headers.map((h, hi) => (
                    <th
                      key={hi}
                      className={`border-b border-r border-slate-300 px-3.5 py-2 ${textFont} text-[13px] font-bold text-[#92400E] last:border-r-0 dark:border-slate-600 dark:text-amber-200`}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((row, ri) => (
                  <tr
                    key={ri}
                    className={`border-t border-slate-200 dark:border-slate-700 ${
                      ri % 2 === 1 ? 'bg-slate-50/70 dark:bg-slate-800/40' : ''
                    }`}
                  >
                    {row.map((cell, ci) => (
                      <td
                        key={ci}
                        className={`border-r border-slate-200 px-3.5 py-2 ${textFont} text-[13px] tabular-nums last:border-r-0 dark:border-slate-700 ${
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
          className={`mt-4 rounded-xl border border-[#BBF7D0] border-l-4 border-l-[#15803D] bg-[#F0FDF4] px-4 py-3 dark:border-emerald-800/60 dark:border-l-emerald-400 dark:bg-emerald-950/30 ${
            forPrint ? 'ai-print-card break-inside-avoid' : ''
          }`}
        >
          <p className={`${textFont} text-[12.5px] font-bold uppercase tracking-wide text-[#15803D] dark:text-emerald-300`}>
            ★ याद रखो
          </p>
          <ul className="mt-1.5 space-y-1">
            {section.yaadRakho.map((tip, i) => (
              <li
                key={i}
                className={`flex items-start gap-2 ${textFont} ${forPrint ? 'text-[13px]' : 'text-[14.5px]'} leading-[1.55] text-slate-900 dark:text-emerald-100`}
              >
                <span aria-hidden className="font-sans font-bold text-[#15803D] dark:text-emerald-400">→</span>
                <span className="min-w-0 flex-1 break-words">{tip}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* ★ एग्जाम टिप (Red Star + Red Oval Pill + Text) */}
      {section.examTip && (
        <div className={`mt-3.5 flex items-start gap-2.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2]/70 px-3.5 py-2.5 dark:border-red-900/50 dark:bg-red-950/20 ${forPrint ? 'ai-print-card break-inside-avoid' : ''}`}>
          <Star className="mt-0.5 h-4 w-4 shrink-0 fill-[#DC2626] text-[#DC2626]" />
          <p className={`${textFont} ${forPrint ? 'text-[13px]' : 'text-[15px]'} leading-[1.6] text-slate-900 dark:text-slate-100`}>
            <span className="mr-2 inline-block rounded-full border border-[#DC2626] bg-white px-2.5 py-0.5 text-[11.5px] font-bold text-[#DC2626] dark:border-red-400 dark:bg-transparent dark:text-red-300">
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
  const textFont = forPrint ? 'font-hindi' : 'font-handwriting'
  const metaLine = [
    data.channel,
    data.durationSec ? formatDuration(data.durationSec, 'hi') : '',
    data.language === 'hi' ? 'हिंदी' : data.language === 'en' ? 'English' : 'Hinglish',
    data.style === 'short' ? 'संक्षिप्त' : 'विस्तृत',
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <div
      className={
        forPrint
          ? 'bg-white px-2 py-2 font-hindi text-slate-900'
          : 'bg-white px-4 py-6 text-slate-900 sm:px-8 sm:py-8 dark:bg-slate-950 dark:text-slate-100'
      }
    >
      {/* Premium Cover Header (explicitly protected from print `header { display:none }`) */}
      <header
        className={`ai-notes-print-header ${
          forPrint
            ? 'rounded-2xl border border-slate-200 bg-gradient-to-br from-[#F8FAFC] via-white to-[#FEF2F2]/60 px-6 py-5 text-left'
            : 'text-center'
        }`}
      >
        {forPrint && (
          <div className="mb-3 flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1E3A8A] px-3 py-1 font-sans text-[10px] font-bold uppercase tracking-[0.12em] text-white">
              DishaPYQ · AI Video Notes
            </span>
            <span className="font-sans tabular-nums text-[10.5px] font-semibold text-slate-500">
              {data.sections.length} विषय{data.mcqs.length > 0 ? ` · ${data.mcqs.length} अभ्यास प्रश्न` : ''}
            </span>
          </div>
        )}
        <h1
          className={`${textFont} font-bold leading-snug ${
            forPrint
              ? 'text-[22px] tracking-tight text-slate-950'
              : 'text-[26px] text-[#B91C1C] sm:text-[32px] dark:text-red-400'
          }`}
        >
          {data.title}
        </h1>
        <div
          aria-hidden
          className={
            forPrint
              ? 'mt-3 h-[3px] w-full rounded-full bg-gradient-to-r from-[#B91C1C] via-[#1E40AF] to-[#6D28D9]'
              : 'mx-auto mt-2.5 w-full border-b-[3px] border-double border-[#1E40AF] dark:border-blue-400'
          }
        />
        <div
          className={`mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 ${
            forPrint ? 'justify-between text-[12px] text-slate-600' : 'justify-center text-[14px] text-slate-600 dark:text-slate-300'
          }`}
        >
          {metaLine && <p className={`${textFont} font-medium`}>{metaLine}</p>}
          {forPrint && isRealYouTubeId(data.videoId) && (
            <a
              href={youtubeTimestampUrl(data.videoId, 0)}
              target="_blank"
              rel="noopener noreferrer"
              className="font-sans text-[11px] font-semibold text-[#1D4ED8]"
            >
              ▶ YouTube वीडियो देखें
            </a>
          )}
        </div>
      </header>

      {/* विषय सूची (Clean Card + Dotted Leader + Clickable Anchors & YouTube Links) */}
      {data.sections.length > 0 && (
        <section
          className={
            forPrint
              ? 'ai-print-card mt-5 rounded-xl border border-slate-200 bg-slate-50/90 px-5 py-4'
              : 'mt-5'
          }
        >
          <p
            className={`${textFont} ${
              forPrint
                ? 'border-b border-slate-200 pb-2 text-[12.5px] font-bold uppercase tracking-wider text-slate-700'
                : 'text-[13.5px] font-semibold text-slate-500 dark:text-slate-400'
            }`}
          >
            विषय सूची
          </p>
          <ol className={`mt-3 ${forPrint ? 'space-y-2' : 'space-y-1.5'}`}>
            {data.sections.map((sec, idx) => (
              <li key={idx} className="flex items-center gap-2.5">
                <span
                  className={`flex shrink-0 items-center justify-center font-sans tabular-nums font-bold ${
                    forPrint
                      ? 'h-5 w-5 rounded-full bg-[#DC2626]/10 text-[11px] text-[#B91C1C]'
                      : 'w-5 text-[14.5px] text-[#DC2626] dark:text-red-400'
                  }`}
                >
                  {forPrint ? idx + 1 : `${idx + 1}.`}
                </span>
                {onSelectSection ? (
                  <button
                    type="button"
                    onClick={() => onSelectSection(idx)}
                    className={`min-w-0 truncate text-left ${textFont} text-[15px] font-bold text-slate-900 hover:underline dark:text-slate-100`}
                  >
                    {sec.heading}
                  </button>
                ) : forPrint ? (
                  <a
                    href={`#note-print-sec-${idx}`}
                    className={`min-w-0 truncate ${textFont} text-[13px] font-semibold text-slate-900`}
                  >
                    {sec.heading}
                  </a>
                ) : (
                  <span className={`min-w-0 truncate ${textFont} text-[15px] font-bold text-slate-900 dark:text-slate-100`}>
                    {sec.heading}
                  </span>
                )}
                <span
                  aria-hidden
                  className="min-w-[16px] flex-1 border-b border-dotted border-slate-300"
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
          className={`mt-7 rounded-xl border border-[#BBF7D0] border-l-4 border-l-[#15803D] bg-[#F0FDF4] px-5 py-4 dark:border-emerald-800/60 dark:border-l-emerald-400 dark:bg-emerald-950/30 ${
            forPrint ? 'ai-print-card break-inside-avoid' : ''
          }`}
        >
          <p className={`${textFont} ${forPrint ? 'text-[14px]' : 'text-[15px]'} font-bold text-[#15803D] dark:text-emerald-300`}>
            ★ त्वरित दोहराव (Quick Revision)
          </p>
          <ul className="mt-2 space-y-1.5">
            {data.summary.map((line, i) => (
              <li
                key={i}
                className={`flex items-start gap-2 ${textFont} ${forPrint ? 'text-[13px]' : 'text-[15px]'} leading-[1.6] text-slate-900 dark:text-emerald-100`}
              >
                <span aria-hidden className="font-sans font-bold text-[#15803D] dark:text-emerald-400">→</span>
                <span className="min-w-0 flex-1 break-words">{line}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Practice MCQs — each MCQ is its own intact card so nothing slices across pages */}
      {forPrint && data.mcqs.length > 0 && (
        <section className="mt-8 pt-2">
          <div className="ai-print-keep-with-next mb-4 flex items-center justify-between gap-3 border-b-2 border-[#1E40AF] pb-2">
            <h2 className="font-hindi text-[17px] font-bold text-[#1E3A8A]">
              अभ्यास प्रश्न (Practice MCQs)
            </h2>
            <span className="rounded-full bg-[#EFF6FF] px-3 py-0.5 font-sans tabular-nums text-[11px] font-bold text-[#1D4ED8]">
              {data.mcqs.length} प्रश्न
            </span>
          </div>
          <div className="space-y-4">
            {data.mcqs.map((mcq, i) => {
              const letters = ['A', 'B', 'C', 'D']
              return (
                <div
                  key={i}
                  className="ai-print-card break-inside-avoid rounded-xl border border-slate-200 bg-white px-4 py-3.5"
                >
                  <p className="font-hindi text-[13.5px] font-bold leading-snug text-slate-900">
                    <span className="mr-1.5 text-[#1E40AF]">प्रश्न {i + 1}.</span>
                    {mcq.question}
                  </p>
                  <ul className="mt-2.5 grid grid-cols-1 gap-1.5 pl-1 sm:grid-cols-2">
                    {mcq.options.map((opt, oi) => (
                      <li
                        key={oi}
                        className="flex items-start gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-2.5 py-1.5 font-hindi text-[12.5px] text-slate-800"
                      >
                        <span className="font-sans font-bold text-[#15803D]">
                          {letters[oi] || oi + 1}.
                        </span>
                        <span className="min-w-0 flex-1 break-words">{opt}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
                    <p className="font-hindi text-[12.5px] font-bold text-[#15803D]">
                      उत्तर: {letters[mcq.correctIndex] || mcq.correctIndex + 1}.{' '}
                      {mcq.options[mcq.correctIndex]}
                    </p>
                    <RedPlayPill
                      videoId={data.videoId}
                      sec={mcq.timestamp}
                      interactive={false}
                    />
                  </div>
                  {mcq.explanation && (
                    <p className="mt-1.5 rounded-lg bg-[#F0FDF4]/80 px-2.5 py-1.5 font-hindi text-[12px] leading-relaxed text-slate-700">
                      <span className="font-bold text-[#15803D]">हल: </span>
                      {mcq.explanation}
                    </p>
                  )}
                </div>
              )
            })}
          </div>
        </section>
      )}

      {/* Footer (shown on screen; in print, CSS @page running footer handles every page + page numbers) */}
      <footer
        className={`${
          forPrint ? 'ai-print-footer-inline' : ''
        } mt-8 border-t border-slate-200 pt-3 text-center font-sans text-[12px] text-slate-500 dark:border-slate-700 dark:text-slate-400`}
      >
        DishaPYQ · dishapyq.online · AI Video Notes
      </footer>
    </div>
  )
}

export async function printNotes(record: NoteRecord): Promise<boolean> {
  const jobTitle = (record.data.title || 'Disha Video Notes').trim()
  const prevTitle = typeof document !== 'undefined' ? document.title : ''
  const restoreTitle = () => {
    if (typeof document !== 'undefined') document.title = prevTitle
  }

  try {
    const { Capacitor, registerPlugin } = await import('@capacitor/core')
    if (Capacitor.isNativePlatform()) {
      const plugin = registerPlugin<{ print: (opts: { jobName: string }) => Promise<void> }>('DishaPrint')
      if (typeof document !== 'undefined') document.title = jobTitle
      try {
        await plugin.print({ jobName: jobTitle })
      } finally {
        restoreTitle()
      }
      return true
    }
  } catch {
    /* fall through to browser print */
  }
  if (typeof document !== 'undefined') {
    document.title = jobTitle
    window.addEventListener('afterprint', restoreTitle, { once: true })
  }
  try {
    window.print()
  } finally {
    window.setTimeout(restoreTitle, 1500)
  }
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
