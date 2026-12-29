import * as React from 'react'
import { ArrowLeft, FileDown, Play, Star, ThumbsDown, ThumbsUp } from 'lucide-react'
import { formatDate, formatDuration, formatTime } from '../lib/format'
import type { NoteRecord, NotesData, Section, SectionVisual } from '../lib/types'
import { InAppVideoModal, isRealYouTubeId } from './InAppVideoModal'
import { AppIcon } from '../../../components/ui/AppIcon'
import { getAIFeedback, setAIFeedback, type AIFeedbackRating } from '../../../utils/aiFeedbackStorage'
import { showAppToast } from '../../../utils/adminToast'
import { triggerHaptic } from '../../../utils/audioFeedback'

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
    'ai-print-pill inline-flex shrink-0 items-center gap-1 rounded-full bg-[#DC2626] px-2.5 py-1 tabular-nums font-sans text-xs font-bold leading-none text-white shadow-2xs'

  if (!isRealYouTubeId(videoId)) {
    return (
      <span className={cls}>
        <span aria-hidden className="text-xs">▶</span>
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
        <span aria-hidden className="text-xs">▶</span>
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
      <span aria-hidden className="text-xs">▶</span>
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
        <p className={`mb-2.5 ${textFont} text-sm font-bold tracking-tight text-[#1E40AF] dark:text-blue-300`}>
          {visual.title}
        </p>
      )}

      {isTwoCol ? (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {visual.steps.map((step, i) => (
            <div
              key={i}
              className={`flex items-start gap-2 rounded-lg border border-slate-200/90 bg-white px-3 py-2 ${textFont} text-sm leading-snug text-slate-800 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100`}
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
              className={`flex items-center gap-2.5 ${textFont} text-sm leading-snug text-slate-800 dark:text-slate-100`}
            >
              <span className="flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-full bg-[#1D4ED8] font-sans tabular-nums text-xs font-bold text-white">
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
            className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border font-sans tabular-nums text-sm font-bold ${ink.badge}`}
          >
            {index + 1}
          </span>
          <div className="min-w-0 flex-1">
            <h3 className={`${textFont} ${forPrint ? 'text-base leading-snug' : 'text-xl leading-snug'} font-bold ${ink.text}`}>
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
                forPrint ? 'text-sm leading-[1.65] text-slate-800' : 'text-base leading-[1.65] text-slate-900 dark:text-slate-100'
              }`}
            >
              <span
                aria-hidden
                className={`mt-1 shrink-0 font-sans text-xs font-bold ${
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
                <h4 className={`${textFont} ${forPrint ? 'text-sm' : 'text-base'} font-bold ${ink.text}`}>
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
                        forPrint ? 'text-sm leading-[1.6] text-slate-800' : 'text-base leading-[1.6] text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      <span
                        aria-hidden
                        className={`mt-1 shrink-0 font-sans text-xs font-bold ${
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
          <p className={`${textFont} text-xs font-bold uppercase tracking-wide text-[#6D28D9] dark:text-purple-300`}>
            परिभाषाएँ
          </p>
          <div className="mt-1.5 space-y-1.5">
            {section.definitions.map((def, i) => (
              <p
                key={i}
                className={`${textFont} ${forPrint ? 'text-sm' : 'text-base'} leading-[1.6] text-slate-900 dark:text-slate-100`}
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
              <p className="font-sans tabular-nums text-xs font-bold text-slate-900 dark:text-slate-100">
                {f.name ? <span className="text-[#1D4ED8] dark:text-blue-300">{f.name}: </span> : null}
                {f.formula}
              </p>
              {f.note && (
                <p className={`mt-0.5 ${textFont} text-xs text-slate-600 dark:text-slate-300`}>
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
          <p className={`${textFont} text-xs font-bold uppercase tracking-wide text-[#6D28D9] dark:text-purple-300`}>
            वीडियो के प्रश्न
          </p>
          <div className="mt-2 space-y-2">
            {section.questions.map((qa, i) => (
              <div key={i} className="space-y-1.5">
                <p className={`flex items-start gap-2 ${textFont} ${forPrint ? 'text-sm' : 'text-base'} font-bold leading-[1.55] text-slate-900 dark:text-slate-100`}>
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#6D28D9] font-sans tabular-nums text-xs font-bold text-[#6D28D9] dark:border-purple-300 dark:text-purple-300">
                    Q
                  </span>
                  <span className="min-w-0 flex-1 break-words">{qa.question}</span>
                </p>
                <p className={`flex items-start gap-2 ${textFont} text-sm leading-[1.55] text-slate-800 dark:text-slate-200`}>
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#15803D] font-sans tabular-nums text-xs font-bold text-[#15803D] dark:border-emerald-400 dark:text-emerald-400">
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
                      className={`border-b border-amber-300 px-3.5 py-2 text-left ${textFont} text-sm font-bold text-[#92400E] dark:border-amber-700 dark:text-amber-200`}
                    >
                      {table.title}
                    </th>
                  </tr>
                )}
                <tr className="bg-[#FEF9C3] text-left dark:bg-amber-900/30">
                  {table.headers.map((h, hi) => (
                    <th
                      key={hi}
                      className={`border-b border-r border-slate-300 px-3.5 py-2 ${textFont} text-sm font-bold text-[#92400E] last:border-r-0 dark:border-slate-600 dark:text-amber-200`}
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
                        className={`border-r border-slate-200 px-3.5 py-2 ${textFont} text-sm tabular-nums last:border-r-0 dark:border-slate-700 ${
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
          <p className={`${textFont} inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#15803D] dark:text-emerald-300`}>
            <AppIcon name="star-badge" size={14} /> याद रखो
          </p>
          <ul className="mt-1.5 space-y-1">
            {section.yaadRakho.map((tip, i) => (
              <li
                key={i}
                className={`flex items-start gap-2 ${textFont} text-sm leading-[1.55] text-slate-900 dark:text-emerald-100`}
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
          <p className={`${textFont} ${forPrint ? 'text-sm' : 'text-base'} leading-[1.6] text-slate-900 dark:text-slate-100`}>
            <span className="mr-2 inline-block rounded-full border border-[#DC2626] bg-white px-2.5 py-0.5 text-xs font-bold text-[#DC2626] dark:border-red-400 dark:bg-transparent dark:text-red-300">
              एग्जाम टिप
            </span>
            {section.examTip}
          </p>
        </div>
      )}
    </section>
  )
}

export function inferExamLabel(title: string): string {
  const t = (title || '').trim()
  if (/\bRAS\b|आरएएस/i.test(t)) return 'RPSC RAS'
  if (/\b1st\s*grade\b|स्कूल\s*व्याख्याता|first\s*grade/i.test(t)) return 'RPSC 1st Grade'
  if (/\b2nd\s*grade\b|वरिष्ठ\s*अध्यापक|second\s*grade/i.test(t)) return 'RPSC 2nd Grade'
  if (/\bREET\b|रीट/i.test(t)) return 'REET (RPSC / RSSB)'
  if (/\bCET\b|सीईटी/i.test(t)) return 'RSSB CET'
  if (/\bpatwar\b|पटवार/i.test(t)) return 'RSSB Patwar'
  if (/\bpolice\s*si\b|\bsub[- ]?inspector\b|\bSI\b/i.test(t)) return 'RPSC Police SI'
  if (/\bLDC\b|एलडीसी/i.test(t)) return 'RSSB / High Court LDC'
  if (/\bRSMSSB\b|\bRSSB\b/i.test(t) && /\bRPSC\b/i.test(t)) return 'RPSC / RSSB'
  if (/\bRSMSSB\b|\bRSSB\b/i.test(t)) return 'RSSB'
  if (/\bRPSC\b/i.test(t)) return 'RPSC'
  return 'RPSC / RSSB'
}

export interface NotesPrintOptions {
  style: 'handwritten' | 'clean'
  paper: 'ruled' | 'plain'
  layout: 'topic-pages' | 'compact'
  answerMode: 'key-at-end' | 'inline'
}

export const DEFAULT_PRINT_OPTIONS: NotesPrintOptions = {
  style: 'clean',
  paper: 'plain',
  layout: 'compact',
  answerMode: 'key-at-end',
}

const PRINT_PREFS_STORAGE_KEY = 'disha_video_notes_print_prefs_v2'

/**
 * Strips YouTube/video framing & trailing channel suffixes strictly inside the
 * printable PDF sheet so the output reads like standalone topper study notes.
 */
export function cleanPrintTitle(title: string, channel?: string): string {
  let out = String(title || '').trim()
  if (!out) return 'Study Notes'
  const ch = String(channel || '').trim()
  if (ch) {
    const escaped = ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    out = out.replace(new RegExp(`\\s*[—–\\-|·•:]+\\s*${escaped}\\s*$`, 'i'), '').trim()
  }
  return out || String(title || '').trim()
}

export function stripVideoReferences(text: string, channel?: string): string {
  let out = String(text || '')
  if (!out) return ''
  const ch = String(channel || '').trim()
  if (ch && ch.length >= 3) {
    const escaped = ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    out = out.replace(new RegExp(`\\s*[—–\\-|·•]*\\s*${escaped}\\b`, 'gi'), '')
  }
  out = out
    .replace(/(?:इस|यस)?\s*वीडियो\s*में\s*(?:स्पष्ट\s*रूप\s*से\s*)?(?:बताया|समझाया|कहा)\s*गया\s*है\s*कि\s*/gi, '')
    .replace(/(?:इस|यस)?\s*वीडियो\s*में\s*स्पष्ट\s*रूप\s*से\s*/gi, '')
    .replace(/(?:इस|यस)?\s*वीडियो\s*के\s*अनुसार[,\s]*/gi, '')
    .replace(/(?:इस|यस)?\s*वीडियो\s*में\s*(किसके\s*लिए)/gi, '$1')
    .replace(/(?:इस|यस)\s*वीडियो\s*का\s*/gi, 'इस विषय का ')
    .replace(/(?:इस|यस)\s*वीडियो\s*में\s*/gi, 'इन नोट्स में ')
    .replace(/वीडियो\s*में\s*/gi, 'यहाँ ')
    .replace(/वीडियो\s*के\s*प्रश्न/gi, 'महत्वपूर्ण प्रश्नोत्तर')
    .replace(/YouTube\s*वीडियो\s*देखें\s*→?/gi, '')
    .replace(/\bin this video,?\s*/gi, '')
    .replace(/\baccording to (?:the|this) video,?\s*/gi, '')
    .replace(/\bwatch(?:ing)? (?:the|this) video\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
  return out
}

export function loadPrintOptions(): NotesPrintOptions {
  if (typeof localStorage === 'undefined') return { ...DEFAULT_PRINT_OPTIONS }
  try {
    const raw = localStorage.getItem(PRINT_PREFS_STORAGE_KEY)
    if (!raw) return { ...DEFAULT_PRINT_OPTIONS }
    const parsed = JSON.parse(raw) as Partial<NotesPrintOptions>
    return {
      style: parsed?.style === 'handwritten' ? 'handwritten' : 'clean',
      paper: parsed?.paper === 'ruled' ? 'ruled' : 'plain',
      layout: parsed?.layout === 'topic-pages' ? 'topic-pages' : 'compact',
      answerMode: parsed?.answerMode === 'inline' ? 'inline' : 'key-at-end',
    }
  } catch {
    return { ...DEFAULT_PRINT_OPTIONS }
  }
}

export function savePrintOptions(options: NotesPrintOptions): void {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(PRINT_PREFS_STORAGE_KEY, JSON.stringify(options))
  } catch {
    // Ignore storage quota errors
  }
}

function HandDrawnRule({ className = '', tone = 'primary' }: { className?: string; tone?: 'primary' | 'secondary' }) {
  return (
    <div
      aria-hidden
      className={`w-full ${tone === 'secondary' ? 'border-b border-dashed border-[#000000]' : 'border-b-[1.5pt] border-[#000000]'} ${className}`}
    />
  )
}

function CircledNumberBadge({ value }: { value: string }) {
  return (
    <span className="ai-print-sans inline-flex h-[20pt] w-[20pt] shrink-0 items-center justify-center rounded-full border-[1.25pt] border-[#000000] bg-[#FFFFFF] text-[9.5pt] font-bold leading-none text-[#000000] tabular-nums">
      {value}
    </span>
  )
}

function MarginStar({ className = '' }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 20 20"
      className={`inline-block h-[10.5pt] w-[10.5pt] shrink-0 ${className}`}
      fill="none"
    >
      <path
        d="M10 1.8 L12.3 7.1 L18 7.7 L13.7 11.5 L14.9 17.2 L10 14.2 L5.1 17.2 L6.3 11.5 L2 7.7 L7.7 7.1 Z"
        stroke="#000000"
        strokeWidth="1.5"
        strokeLinejoin="round"
        fill="#FFFFFF"
      />
    </svg>
  )
}

function PrintVisualBlock({ visual, channel }: { visual: SectionVisual; channel?: string }) {
  const isFlow = visual.kind === 'flow' || visual.kind === 'cycle'
  return (
    <div className="ai-print-diagram ai-print-card mt-[10pt]">
      {visual.title && (
        <p className="ai-print-keep-with-next ai-print-hand mb-[6pt] text-[11pt] font-bold leading-[1.38] text-[#000000]">
          {stripVideoReferences(visual.title, channel)}
        </p>
      )}
      {isFlow ? (
        <ol className="space-y-[2pt] pl-0">
          {visual.steps.map((step, i) => (
            <li key={i} className="flex flex-col items-stretch">
              <div className="ai-print-flow-step flex items-baseline gap-[7pt] text-[10.5pt] leading-[1.45] text-[#000000]">
                <span className="ai-print-sans w-[16pt] shrink-0 font-bold text-[#000000] tabular-nums">{i + 1}.</span>
                <span className="ai-print-hand min-w-0 flex-1 break-words">{stripVideoReferences(step, channel)}</span>
              </div>
              {i < visual.steps.length - 1 && (
                <div aria-hidden className="py-[1pt] pl-[14pt] text-[10pt] font-bold leading-none text-[#000000]">
                  ↓
                </div>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <ul className="space-y-[4pt] pl-0">
          {visual.steps.map((step, i) => (
            <li key={i} className="flex items-baseline gap-[7pt] text-[10.5pt] leading-[1.48] text-[#000000]">
              <span aria-hidden className="shrink-0 font-bold text-[#000000]">•</span>
              <span className="ai-print-hand min-w-0 flex-1 break-words">{stripVideoReferences(step, channel)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function PrintCoverHeader({ data, createdAt }: { data: NotesData; createdAt?: string }) {
  const dateSource = createdAt || data.createdAt || ''
  const dateLabel = dateSource ? formatDate(dateSource, 'hi') : ''
  const displayTitle = cleanPrintTitle(data.title, data.channel)
  const examLabel = inferExamLabel(displayTitle)
  const cleanOverview = data.overview ? stripVideoReferences(data.overview, data.channel) : ''
  const metaParts = [
    dateLabel ? `तारीख: ${dateLabel}` : '',
    `परीक्षा: ${examLabel}`,
    `विषय-संख्या: ${data.sections.length} विषय${data.mcqs.length > 0 ? ` · ${data.mcqs.length} अभ्यास प्रश्न` : ''}`,
    data.language === 'hi' ? 'माध्यम: हिंदी' : data.language === 'en' ? 'Medium: English' : 'Medium: Hinglish',
  ].filter(Boolean)

  return (
    <header className="ai-notes-print-header pb-[12pt] text-center">
      <p className="ai-print-sans mb-[4pt] text-[8.5pt] font-bold uppercase tracking-[0.18em] text-[#374151]">
        DishaPYQ · Study Notes
      </p>
      <h1 className="ai-print-hand mx-auto max-w-[92%] border-b-[3pt] border-double border-[#000000] pb-[7pt] text-[20pt] font-bold leading-[1.32] text-[#000000]">
        {displayTitle}
      </h1>

      <div className="ai-print-sans mt-[8pt] flex flex-wrap items-center justify-center gap-x-[10pt] gap-y-[3pt] border-b border-[#000000] pb-[6pt] text-[9.25pt] font-medium text-[#111827] tabular-nums">
        {metaParts.map((part, i) => (
          <React.Fragment key={part}>
            {i > 0 && <span aria-hidden className="text-[#6B7280]">|</span>}
            <span>{part}</span>
          </React.Fragment>
        ))}
      </div>

      {cleanOverview && (
        <div className="ai-print-box ai-print-card mt-[10pt] text-left">
          <p className="ai-print-hand text-[10.5pt] leading-[1.52] text-[#111827]">
            <span className="ai-print-sans mr-[5pt] font-bold text-[#000000]">सार:</span>
            {cleanOverview}
          </p>
        </div>
      )}
    </header>
  )
}

function PrintTocSection({ data }: { data: NotesData }) {
  if (data.sections.length === 0 && data.mcqs.length === 0 && data.summary.length === 0) return null
  return (
    <section className="mt-[14pt]">
      <div className="ai-print-keep-with-next flex items-baseline justify-between border-b-[1.25pt] border-[#000000] pb-[3.5pt]">
        <h2 className="ai-print-hand text-[13.5pt] font-bold leading-[1.35] text-[#000000]">
          एक नज़र में
        </h2>
        <span className="ai-print-sans text-[8pt] font-semibold uppercase tracking-[0.12em] text-[#374151]">
          Index
        </span>
      </div>
      <ol className="mt-[8pt] space-y-[5.5pt] pl-0">
        {data.sections.map((sec, idx) => (
          <li key={idx} className="flex items-center gap-[8pt] text-[10.75pt] leading-[1.45] text-[#111827]">
            <CircledNumberBadge value={String(idx + 1).padStart(2, '0')} />
            <a href={`#note-print-sec-${idx}`} className="ai-print-toc-link ai-print-hand min-w-0 flex-1 font-bold text-[#000000]">
              {stripVideoReferences(sec.heading, data.channel)}
            </a>
          </li>
        ))}
        {data.mcqs.length > 0 && (
          <li className="flex items-baseline gap-[8pt] border-t border-dashed border-[#9CA3AF] pt-[5.5pt] text-[10.75pt] leading-[1.45] text-[#111827]">
            <span className="w-[20pt] shrink-0 text-center font-bold text-[#000000]">Q</span>
            <a href="#note-print-mcqs" className="ai-print-toc-link ai-print-hand min-w-0 font-bold text-[#000000]">
              अभ्यास प्रश्न
            </a>
            <span aria-hidden className="min-w-[14pt] flex-1 border-b border-dotted border-[#9CA3AF]" />
            <span className="ai-print-sans shrink-0 text-[8.75pt] text-[#374151] tabular-nums">{data.mcqs.length} प्रश्न</span>
          </li>
        )}
        {data.summary.length > 0 && (
          <li className="flex items-baseline gap-[8pt] text-[10.75pt] leading-[1.45] text-[#111827]">
            <span className="w-[20pt] shrink-0 text-center font-bold text-[#000000]">✓</span>
            <a href="#note-print-revision" className="ai-print-toc-link ai-print-hand min-w-0 font-bold text-[#000000]">
              Quick Revision
            </a>
            <span aria-hidden className="min-w-[14pt] flex-1 border-b border-dotted border-[#9CA3AF]" />
            <span className="ai-print-sans shrink-0 text-[8.75pt] text-[#374151] tabular-nums">{data.summary.length} बिंदु</span>
          </li>
        )}
      </ol>
    </section>
  )
}

function PrintSectionBlock({
  section,
  index,
  channel,
}: {
  section: Section
  index: number
  channel?: string
}) {
  const visual = section.visual && section.visual.steps.length > 1 ? section.visual : null

  return (
    <>
      <div className="ai-print-page-divider" aria-hidden>
        विषय {index + 1}
      </div>
      <section id={`note-print-sec-${index}`} className="ai-print-topic-page">
        {/* Clean black-and-white topic heading (zero video metadata or timestamps) */}
        <div className="ai-print-keep-with-next">
          <div className="flex items-center gap-[8pt]">
            <CircledNumberBadge value={String(index + 1).padStart(2, '0')} />
            <h3 className="ai-print-hand min-w-0 flex-1 text-[15.5pt] font-bold leading-[1.35] text-[#000000]">
              {stripVideoReferences(section.heading, channel)}
            </h3>
          </div>
          <HandDrawnRule className="mt-[3.5pt]" />
        </div>

        {/* मुख्य बिंदु */}
        {(section.points.length > 0 || visual) && (
          <div className="mt-[10pt]">
            <h4 className="ai-print-keep-with-next ai-print-hand mb-[4.5pt] text-[12pt] font-bold leading-[1.35] text-[#000000]">
              मुख्य बिंदु
            </h4>
            {section.points.length > 0 && (
              <ul className="space-y-[4.5pt] pl-0">
                {section.points.map((point, i) => (
                  <li key={i} className="flex items-baseline gap-[7pt] text-[10.75pt] leading-[1.52] text-[#111827]">
                    <span aria-hidden className="shrink-0 font-bold text-[#000000]">•</span>
                    <span className="ai-print-hand min-w-0 flex-1 break-words">{stripVideoReferences(point, channel)}</span>
                  </li>
                ))}
              </ul>
            )}
            {visual && <PrintVisualBlock visual={visual} channel={channel} />}
          </div>
        )}

        {/* Subsections */}
        {section.subsections && section.subsections.length > 0 && (
          <div className="mt-[11pt] space-y-[9pt]">
            {section.subsections.map((sub, si) => (
              <div key={si} className="ai-print-avoid-break">
                <div className="ai-print-keep-with-next border-b border-dashed border-[#9CA3AF] pb-[2.5pt]">
                  <h4 className="ai-print-hand min-w-0 text-[12pt] font-bold leading-[1.35] text-[#000000]">
                    {stripVideoReferences(sub.heading, channel)}
                  </h4>
                </div>
                {sub.points.length > 0 && (
                  <ul className="mt-[4.5pt] space-y-[4pt] pl-0">
                    {sub.points.map((pt, pi) => (
                      <li key={pi} className="flex items-baseline gap-[7pt] text-[10.5pt] leading-[1.52] text-[#111827]">
                        <span aria-hidden className="shrink-0 font-bold text-[#000000]">—</span>
                        <span className="ai-print-hand min-w-0 flex-1 break-words">{stripVideoReferences(pt, channel)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        )}

        {/* परिभाषाएँ */}
        {section.definitions && section.definitions.length > 0 && (
          <div className="ai-print-box-secondary ai-print-card mt-[11pt]">
            <h4 className="ai-print-keep-with-next ai-print-hand mb-[4.5pt] text-[11.75pt] font-bold leading-[1.35] text-[#000000]">
              परिभाषाएँ
            </h4>
            <div className="space-y-[4pt]">
              {section.definitions.map((def, i) => (
                <p key={i} className="ai-print-hand text-[10.5pt] leading-[1.52] text-[#111827]">
                  <span className="font-bold text-[#000000]">{stripVideoReferences(def.term, channel)}: </span>
                  <span>{stripVideoReferences(def.meaning, channel)}</span>
                </p>
              ))}
            </div>
          </div>
        )}

        {/* Formulas (always crisp sans + tabular numerals for accuracy) */}
        {section.formulas && section.formulas.length > 0 && (
          <div className="ai-print-avoid-break mt-[11pt] space-y-[5pt]">
            <h4 className="ai-print-keep-with-next ai-print-hand text-[11.75pt] font-bold leading-[1.35] text-[#000000]">
              प्रमुख सूत्र
            </h4>
            {section.formulas.map((f, i) => (
              <div
                key={i}
                className="ai-print-sans rounded-[2pt] border border-[#000000] bg-[#FFFFFF] px-[9pt] py-[6pt]"
              >
                <p className="text-[10.5pt] font-bold leading-[1.45] text-[#000000] tabular-nums">
                  {f.name ? <span className="text-[#000000]">{stripVideoReferences(f.name, channel)}: </span> : null}
                  {stripVideoReferences(f.formula, channel)}
                </p>
                {f.note && (
                  <p className="mt-[2pt] text-[9.5pt] leading-[1.42] text-[#374151]">{stripVideoReferences(f.note, channel)}</p>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Tables (clean crisp black-and-white grid) */}
        {section.tables &&
          section.tables.length > 0 &&
          section.tables.map((table, ti) => (
            <div key={ti} className="mt-[11pt]">
              {table.title && (
                <h4 className="ai-print-keep-with-next ai-print-hand mb-[4pt] text-[11.75pt] font-bold leading-[1.35] text-[#000000]">
                  {stripVideoReferences(table.title, channel)}
                </h4>
              )}
              <table className="ai-print-table">
                <thead>
                  <tr>
                    {table.headers.map((h, hi) => (
                      <th key={hi}>{stripVideoReferences(h, channel)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {table.rows.map((row, ri) => (
                    <tr key={ri}>
                      {row.map((cell, ci) => (
                        <td
                          key={ci}
                          className={ci === 0 ? 'font-semibold text-[#000000]' : 'text-[#111827]'}
                        >
                          {stripVideoReferences(cell, channel)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}

        {/* महत्वपूर्ण प्रश्नोत्तर */}
        {section.questions && section.questions.length > 0 && (
          <div className="ai-print-box-secondary ai-print-card mt-[11pt]">
            <h4 className="ai-print-keep-with-next ai-print-hand mb-[5pt] text-[11.75pt] font-bold leading-[1.35] text-[#000000]">
              महत्वपूर्ण प्रश्नोत्तर
            </h4>
            <div className="space-y-[6.5pt]">
              {section.questions.map((qa, i) => (
                <div key={i} className="space-y-[1.5pt] text-[10.5pt] leading-[1.52]">
                  <p className="ai-print-hand font-bold text-[#000000]">
                    <span className="ai-print-sans mr-[4pt] font-bold text-[#000000]">Q{i + 1}.</span>
                    {stripVideoReferences(qa.question, channel)}
                  </p>
                  <p className="ai-print-hand text-[#111827]">
                    <span className="ai-print-sans mr-[4pt] font-bold text-[#374151]">A.</span>
                    {stripVideoReferences(qa.answer, channel)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* याद रखो — crisp white bordered topper box with black left accent bar */}
        {section.yaadRakho && section.yaadRakho.length > 0 && (
          <div className="ai-print-sticky ai-print-card mt-[12pt]">
            <h4 className="ai-print-keep-with-next ai-print-hand mb-[4.5pt] flex items-center gap-[5pt] text-[12pt] font-bold leading-[1.35] text-[#000000]">
              <MarginStar />
              <span>याद रखो</span>
            </h4>
            <ul className="space-y-[4pt] pl-0">
              {section.yaadRakho.map((tip, i) => (
                <li key={i} className="flex items-baseline gap-[7pt] text-[10.5pt] leading-[1.52] text-[#111827]">
                  <span aria-hidden className="shrink-0 font-bold text-[#000000]">→</span>
                  <span className="ai-print-hand min-w-0 flex-1 break-words">{stripVideoReferences(tip, channel)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* एग्जाम टिप */}
        {section.examTip && (
          <div className="ai-print-box-secondary ai-print-card mt-[10pt] text-[10.5pt] leading-[1.52] text-[#111827]">
            <span className="ai-print-hand mr-[6pt] inline-flex items-center gap-[4pt] font-bold text-[#000000]">
              <MarginStar />
              एग्जाम टिप:
            </span>
            <span className="ai-print-hand">{stripVideoReferences(section.examTip, channel)}</span>
          </div>
        )}
      </section>
    </>
  )
}

function PrintPracticeSection({
  data,
  answerMode,
}: {
  data: NotesData
  answerMode: NotesPrintOptions['answerMode']
}) {
  if (data.mcqs.length === 0) return null
  const letters = ['A', 'B', 'C', 'D']
  return (
    <>
      <div className="ai-print-page-divider" aria-hidden>
        अभ्यास प्रश्न
      </div>
      <section id="note-print-mcqs" className="ai-print-topic-page">
        <div className="ai-print-keep-with-next">
          <div className="flex items-baseline justify-between gap-[12pt]">
            <h2 className="ai-print-hand text-[15.5pt] font-bold leading-[1.35] text-[#000000]">
              अभ्यास प्रश्न
            </h2>
            <span className="ai-print-sans shrink-0 text-[9pt] font-semibold text-[#374151] tabular-nums">
              {data.mcqs.length} प्रश्न{answerMode === 'key-at-end' ? ' · उत्तर नीचे' : ''}
            </span>
          </div>
          <HandDrawnRule className="mt-[3.5pt]" />
        </div>

        <div className="mt-[10pt] space-y-[10pt]">
          {data.mcqs.map((mcq, i) => (
            <div
              key={i}
              className="ai-print-card border-b border-dashed border-[#9CA3AF] pb-[8.5pt] last:border-b-0"
            >
              <p className="ai-print-sans text-[10.5pt] font-semibold leading-[1.5] text-[#000000]">
                <span className="mr-[5pt] font-bold text-[#000000] tabular-nums">
                  प्रश्न {i + 1}.
                </span>
                {stripVideoReferences(mcq.question, data.channel)}
              </p>
              <ol className="ai-print-sans mt-[5pt] space-y-[3pt] pl-[4pt]">
                {mcq.options.map((opt, oi) => (
                  <li key={oi} className="flex items-start gap-[6pt] text-[10.25pt] leading-[1.48] text-[#111827]">
                    <span className="ai-print-omr" aria-hidden />
                    <span className="shrink-0 font-bold text-[#000000]">
                      {letters[oi] || oi + 1}.
                    </span>
                    <span className="min-w-0 flex-1 break-words">{stripVideoReferences(opt, data.channel)}</span>
                  </li>
                ))}
              </ol>
              {answerMode === 'inline' && (
                <>
                  <div className="ai-print-sans mt-[6pt] border-t border-[#9CA3AF] pt-[4pt]">
                    <p className="text-[10pt] leading-[1.48] text-[#000000]">
                      <span className="font-bold text-[#000000]">उत्तर: </span>
                      <span className="font-semibold">
                        {letters[mcq.correctIndex] || mcq.correctIndex + 1}. {stripVideoReferences(mcq.options[mcq.correctIndex], data.channel)}
                      </span>
                    </p>
                  </div>
                  {mcq.explanation && (
                    <p className="ai-print-sans mt-[2.5pt] text-[10pt] leading-[1.48] text-[#111827]">
                      <span className="font-bold text-[#374151]">हल: </span>
                      {stripVideoReferences(mcq.explanation, data.channel)}
                    </p>
                  )}
                </>
              )}
            </div>
          ))}
        </div>

        {answerMode === 'key-at-end' && (
          <div id="note-print-answer-key" className="ai-print-answer-key ai-print-card mt-[14pt]">
            <h3 className="ai-print-keep-with-next ai-print-hand mb-[7pt] text-[12.5pt] font-bold text-[#000000]">
              उत्तर कुंजी व हल (Answer Key)
            </h3>
            <div className="ai-print-sans flex flex-wrap gap-[5pt] border-b border-[#9CA3AF] pb-[7pt]">
              {data.mcqs.map((mcq, i) => (
                <span
                  key={i}
                  className="inline-flex items-center gap-[3pt] rounded-[2pt] border border-[#000000] bg-[#FFFFFF] px-[5.5pt] py-[1.5pt] text-[9pt] font-bold text-[#000000] tabular-nums"
                >
                  <span className="text-[#374151]">{i + 1}.</span>
                  <span>{letters[mcq.correctIndex] || mcq.correctIndex + 1}</span>
                </span>
              ))}
            </div>
            <div className="ai-print-sans mt-[7pt] space-y-[4.5pt]">
              {data.mcqs.map((mcq, i) => (
                <div key={i} className="text-[9.75pt] leading-[1.48] text-[#111827]">
                  <p>
                    <span className="mr-[4pt] font-bold text-[#000000] tabular-nums">{i + 1}.</span>
                    <span className="font-semibold text-[#000000]">
                      {letters[mcq.correctIndex] || mcq.correctIndex + 1}. {stripVideoReferences(mcq.options[mcq.correctIndex], data.channel)}
                    </span>
                    {mcq.explanation ? ` — ${stripVideoReferences(mcq.explanation, data.channel)}` : ''}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </>
  )
}

function PrintQuickRevisionSection({ data }: { data: NotesData }) {
  if (data.summary.length === 0) return null
  return (
    <>
      <div className="ai-print-page-divider" aria-hidden>
        Quick Revision
      </div>
      <section id="note-print-revision" className="ai-print-topic-page">
        <div className="ai-print-keep-with-next">
          <div className="flex items-baseline justify-between gap-[12pt]">
            <h2 className="ai-print-hand text-[15.5pt] font-bold leading-[1.35] text-[#000000]">
              Quick Revision
            </h2>
            <span className="ai-print-sans shrink-0 text-[9pt] font-medium text-[#374151]">
              त्वरित दोहराव · परीक्षा से पहले टिक करें
            </span>
          </div>
          <HandDrawnRule className="mt-[3.5pt]" tone="secondary" />
        </div>

        <div className="ai-print-sticky ai-print-card mt-[12pt]">
          <ul className="space-y-[6pt] pl-0">
            {data.summary.map((line, i) => (
              <li key={i} className="flex items-start gap-[7pt] text-[10.75pt] leading-[1.52] text-[#111827]">
                <span className="ai-print-check" aria-hidden />
                <span className="ai-print-hand min-w-0 flex-1 break-words">{stripVideoReferences(line, data.channel)}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  )
}

function isMcqHeavyNotes(data: NotesData): boolean {
  return data.mcqs.length >= 5 && data.mcqs.length >= Math.max(1, data.sections.length) * 2
}

function PrintNotesDocument({
  data,
  createdAt,
  options,
}: {
  data: NotesData
  createdAt?: string
  options: NotesPrintOptions
}) {
  const mcqFirst = isMcqHeavyNotes(data)
  return (
    <div className="ai-print-paper-body bg-[#FFFFFF] px-6 py-7 text-[#111827] sm:px-9 sm:py-9 print:px-0 print:py-0">
      <PrintCoverHeader data={data} createdAt={createdAt} />
      <PrintTocSection data={data} />

      {mcqFirst && <PrintPracticeSection data={data} answerMode={options.answerMode} />}

      {data.sections.map((section, i) => (
        <PrintSectionBlock
          key={i}
          section={section}
          index={i}
          channel={data.channel}
        />
      ))}

      {!mcqFirst && <PrintPracticeSection data={data} answerMode={options.answerMode} />}
      <PrintQuickRevisionSection data={data} />

      <footer className="ai-print-footer-inline ai-print-sans mt-[20pt] border-t border-[#000000] pt-[6pt] text-center text-[8.5pt] text-[#374151]">
        DishaPYQ · dishapyq.online · Study Notes
      </footer>
    </div>
  )
}

function DishaNotesDocument({
  data,
  forPrint,
  createdAt,
  printOptions,
  onSelectSection,
  onOpenVideo,
}: {
  data: NotesData
  forPrint: boolean
  createdAt?: string
  printOptions?: NotesPrintOptions
  onSelectSection?: (index: number) => void
  onOpenVideo?: (sec: number) => void
}) {
  if (forPrint) {
    return (
      <PrintNotesDocument
        data={data}
        createdAt={createdAt}
        options={printOptions || DEFAULT_PRINT_OPTIONS}
      />
    )
  }

  const textFont = 'font-handwriting'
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
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1E3A8A] px-3 py-1 font-sans text-xs font-bold uppercase tracking-[0.12em] text-white">
              DishaPYQ · AI Video Notes
            </span>
            <span className="font-sans tabular-nums text-xs font-semibold text-slate-500">
              {data.sections.length} विषय{data.mcqs.length > 0 ? ` · ${data.mcqs.length} अभ्यास प्रश्न` : ''}
            </span>
          </div>
        )}
        <h1
          className={`${textFont} font-bold leading-snug ${
            forPrint
              ? 'text-xl tracking-tight text-slate-950'
              : 'text-2xl text-[#B91C1C] sm:text-3xl dark:text-red-400'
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
            forPrint ? 'justify-between text-xs text-slate-600' : 'justify-center text-sm text-slate-600 dark:text-slate-300'
          }`}
        >
          {metaLine && <p className={`${textFont} font-medium`}>{metaLine}</p>}
          {forPrint && isRealYouTubeId(data.videoId) && (
            <a
              href={youtubeTimestampUrl(data.videoId, 0)}
              target="_blank"
              rel="noopener noreferrer"
              className="font-sans text-xs font-semibold text-[#1D4ED8]"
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
                ? 'border-b border-slate-200 pb-2 text-xs font-bold text-slate-700'
                : 'text-sm font-semibold text-slate-500 dark:text-slate-400'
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
                      ? 'h-5 w-5 rounded-full bg-[#DC2626]/10 text-xs text-[#B91C1C]'
                      : 'w-5 text-sm text-[#DC2626] dark:text-red-400'
                  }`}
                >
                  {forPrint ? idx + 1 : `${idx + 1}.`}
                </span>
                {onSelectSection ? (
                  <button
                    type="button"
                    onClick={() => onSelectSection(idx)}
                    className={`min-w-0 truncate text-left ${textFont} text-base font-bold text-slate-900 hover:underline dark:text-slate-100`}
                  >
                    {sec.heading}
                  </button>
                ) : forPrint ? (
                  <a
                    href={`#note-print-sec-${idx}`}
                    className={`min-w-0 truncate ${textFont} text-sm font-semibold text-slate-900`}
                  >
                    {sec.heading}
                  </a>
                ) : (
                  <span className={`min-w-0 truncate ${textFont} text-base font-bold text-slate-900 dark:text-slate-100`}>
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

      {/* All MCQs + Summary block: for pure MCQ videos, MCQs come first; Summary Notes always at the end */}
      {(() => {
        const mcqFirst = isMcqHeavyNotes(data)
        const mcqSection = data.mcqs.length > 0 ? (
          <section id="note-sec-mcqs" className="mt-8 pt-2">
            <div className="ai-print-keep-with-next mb-4 flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#1E40AF] pb-2">
              <div>
                <h2 className="font-hindi text-question font-bold text-[#1E3A8A] dark:text-blue-300">
                  {mcqFirst ? 'सभी प्रश्न व हल (Complete MCQ Bank)' : 'अभ्यास प्रश्न (Practice MCQs)'}
                </h2>
                {mcqFirst && (
                  <p className="mt-0.5 font-hindi text-xs text-slate-500 dark:text-slate-400">
                    MCQ वीडियो — सभी प्रश्न उत्तर व व्याख्या सहित; अंत में Summary Notes।
                  </p>
                )}
              </div>
              <span className="rounded-full bg-[#EFF6FF] dark:bg-blue-950/60 px-3 py-0.5 font-sans tabular-nums text-xs font-bold text-[#1D4ED8] dark:text-blue-300">
                {data.mcqs.length} प्रश्न
              </span>
            </div>
            <div className="space-y-4">
              {data.mcqs.map((mcq, i) => {
                const letters = ['A', 'B', 'C', 'D']
                return (
                  <div
                    key={i}
                    className="ai-print-card break-inside-avoid rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/70 px-4 py-3.5"
                  >
                    <p className="font-hindi text-sm font-bold leading-snug text-slate-900 dark:text-slate-100">
                      <span className="mr-1.5 text-[#1E40AF] dark:text-blue-400 tabular-nums">प्रश्न {i + 1}.</span>
                      {mcq.question}
                    </p>
                    <ul className="mt-2.5 grid grid-cols-1 gap-1.5 pl-1 sm:grid-cols-2">
                      {mcq.options.map((opt, oi) => {
                        const isCorrect = oi === mcq.correctIndex
                        return (
                          <li
                            key={oi}
                            className={`flex items-start gap-2 rounded-lg border px-2.5 py-1.5 font-hindi text-xs ${
                              isCorrect
                                ? 'border-emerald-300 bg-emerald-50/90 text-emerald-950 font-semibold dark:border-emerald-700/70 dark:bg-emerald-950/40 dark:text-emerald-200'
                                : 'border-slate-100 bg-slate-50/70 text-slate-800 dark:border-slate-700/70 dark:bg-slate-800/60 dark:text-slate-200'
                            }`}
                          >
                            <span className={`font-sans font-bold ${isCorrect ? 'text-emerald-700 dark:text-emerald-400' : 'text-[#15803D] dark:text-emerald-400'}`}>
                              {letters[oi] || oi + 1}.
                            </span>
                            <span className="min-w-0 flex-1 break-words">{opt}</span>
                          </li>
                        )
                      })}
                    </ul>
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-700/70 pt-2">
                      <p className="font-hindi text-xs font-bold text-[#15803D] dark:text-emerald-400">
                        सही उत्तर: {letters[mcq.correctIndex] || mcq.correctIndex + 1}.{' '}
                        {mcq.options[mcq.correctIndex]}
                      </p>
                      <RedPlayPill
                        videoId={data.videoId}
                        sec={mcq.timestamp}
                        interactive={!forPrint}
                        onOpenVideo={onOpenVideo}
                      />
                    </div>
                    {mcq.explanation && (
                      <p className="mt-1.5 rounded-lg bg-[#F0FDF4]/90 dark:bg-emerald-950/30 px-2.5 py-1.5 font-hindi text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                        <span className="font-bold text-[#15803D] dark:text-emerald-400">व्याख्या: </span>
                        {mcq.explanation}
                      </p>
                    )}
                  </div>
                )
              })}
            </div>
          </section>
        ) : null

        const topicSections = data.sections.map((section, i) => (
          <SectionBlock
            key={i}
            section={section}
            videoId={data.videoId}
            index={i}
            forPrint={forPrint}
            onOpenVideo={onOpenVideo}
          />
        ))

        const summarySection = data.summary.length > 0 ? (
          <section
            id="note-sec-summary"
            className={`mt-7 rounded-xl border border-[#BBF7D0] border-l-4 border-l-[#15803D] bg-[#F0FDF4] px-5 py-4 dark:border-emerald-800/60 dark:border-l-emerald-400 dark:bg-emerald-950/30 ${
              forPrint ? 'ai-print-card break-inside-avoid' : ''
            }`}
          >
            <p className={`${textFont} inline-flex items-center gap-1.5 ${forPrint ? 'text-sm' : 'text-base'} font-bold text-[#15803D] dark:text-emerald-300`}>
              <AppIcon name="star-badge" size={16} /> त्वरित दोहराव / Summary Notes
            </p>
            <ul className="mt-2 space-y-1.5">
              {data.summary.map((line, i) => (
                <li
                  key={i}
                  className={`flex items-start gap-2 ${textFont} ${forPrint ? 'text-sm' : 'text-base'} leading-[1.6] text-slate-900 dark:text-emerald-100`}
                >
                  <span aria-hidden className="font-sans font-bold text-[#15803D] dark:text-emerald-400">→</span>
                  <span className="min-w-0 flex-1 break-words">{line}</span>
                </li>
              ))}
            </ul>
          </section>
        ) : null

        return (
          <>
            {mcqFirst ? mcqSection : topicSections}
            {mcqFirst ? topicSections : mcqSection}
            {summarySection}
          </>
        )
      })()}

      {/* Footer (shown on screen; in print, CSS @page running footer handles every page + page numbers) */}
      <footer
        className={`${
          forPrint ? 'ai-print-footer-inline' : ''
        } mt-8 border-t border-slate-200 pt-3 text-center font-sans text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400`}
      >
        DishaPYQ · dishapyq.online · AI Video Notes
      </footer>
    </div>
  )
}

const PRINT_FONT_LOAD_SPECS: ReadonlyArray<readonly [string, string]> = [
  ['400 12pt "Kalam"', 'कखगपृष्ठ'],
  ['400 12pt "Kalam"', 'AB12'],
  ['700 12pt "Kalam"', 'कखगपृष्ठ'],
  ['700 12pt "Kalam"', 'AB12'],
  ['400 11pt "IBM Plex Sans Devanagari"', 'कखगपृष्ठ'],
  ['400 11pt "IBM Plex Sans Devanagari"', 'AB12'],
  ['500 9pt "IBM Plex Sans Devanagari"', 'पृष्ठ / 12'],
  ['600 11pt "IBM Plex Sans Devanagari"', 'कखगपृष्ठ'],
  ['700 11pt "IBM Plex Sans Devanagari"', 'कखगपृष्ठ'],
  ['600 8pt "IBM Plex Sans"', 'DishaPYQ · Study Notes'],
]

export async function waitForPrintFonts(timeoutMs = 2500): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document) || !document.fonts) return
  try {
    const loaders: Promise<unknown>[] = []
    if (typeof document.fonts.load === 'function') {
      for (const [font, sample] of PRINT_FONT_LOAD_SPECS) {
        loaders.push(document.fonts.load(font, sample).catch(() => undefined))
      }
    }
    if (document.fonts.ready) {
      loaders.push(document.fonts.ready.catch(() => undefined))
    }
    if (loaders.length === 0) return
    await Promise.race([
      Promise.all(loaders),
      new Promise<void>((resolve) => {
        window.setTimeout(resolve, timeoutMs)
      }),
    ])
  } catch {
    // Proceed even if fonts API throws
  }
}

export async function printNotes(record: NoteRecord): Promise<boolean> {
  const jobTitle = cleanPrintTitle(record.data.title || 'DishaPYQ Study Notes', record.data.channel)
  const prevTitle = typeof document !== 'undefined' ? document.title : ''
  const restoreTitle = () => {
    if (typeof document !== 'undefined') document.title = prevTitle
  }

  await waitForPrintFonts(2500)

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
  const [feedback, setFeedback] = React.useState<AIFeedbackRating | null>(() =>
    getAIFeedback('video_notes', record.id)
  )

  React.useEffect(() => {
    setFeedback(getAIFeedback('video_notes', record.id))
  }, [record.id])

  const handleFeedback = (rating: AIFeedbackRating) => {
    triggerHaptic('light')
    const next = feedback === rating ? null : rating
    setAIFeedback('video_notes', record.id, next)
    setFeedback(next)
    if (next === 'up') {
      showAppToast('Shukriya! Isse Video Notes aur behtar honge.', 'success', 'Feedback Saved')
    } else if (next === 'down') {
      showAppToast('Feedback noted! Hum notes quality improve karenge.', 'info', 'Feedback Saved')
    }
  }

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
          aria-label="Back"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 dark:border-ink-600 dark:bg-ink-800 dark:text-slate-200 cursor-pointer"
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
          className="flex min-h-[50px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-disha-purple to-disha-purple-deep px-3 font-hindi text-sm font-bold text-white shadow-[0_12px_28px_-10px_rgba(112,69,216,0.7)] transition-ui active:scale-[0.98] cursor-pointer"
        >
          <Play className="h-4.5 w-4.5" /> MCQ Practice
        </button>
        <button
          type="button"
          onClick={onPrint}
          className="flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 font-hindi text-sm font-bold text-slate-800 shadow-card transition-ui active:scale-[0.98] dark:border-ink-600 dark:bg-ink-800 dark:text-slate-100 cursor-pointer"
        >
          <FileDown className="h-4.5 w-4.5" /> PDF / Print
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

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--disha-border-subtle)] dark:border-ink-600 bg-white dark:bg-ink-800 px-3.5 py-2">
        <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
          Kya yeh notes helpful rahe?
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleFeedback('up')}
            aria-label="Helpful notes"
            aria-pressed={feedback === 'up'}
            className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
              feedback === 'up'
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                : 'bg-slate-100 dark:bg-ink-700 text-slate-600 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-400'
            }`}
          >
            <ThumbsUp className={`h-3.5 w-3.5 ${feedback === 'up' ? 'fill-current' : ''}`} />
            <span>Helpful</span>
          </button>
          <button
            type="button"
            onClick={() => handleFeedback('down')}
            aria-label="Notes need improvement"
            aria-pressed={feedback === 'down'}
            className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
              feedback === 'down'
                ? 'bg-rose-500/15 text-rose-700 dark:text-rose-400'
                : 'bg-slate-100 dark:bg-ink-700 text-slate-600 dark:text-slate-300 hover:text-rose-700 dark:hover:text-rose-400'
            }`}
          >
            <ThumbsDown className={`h-3.5 w-3.5 ${feedback === 'down' ? 'fill-current' : ''}`} />
            <span>Improve</span>
          </button>
        </div>
      </div>

      <p className="px-1 text-center text-xs text-slate-400 dark:text-slate-500">
        Saved offline on your device · tap timestamp to open video here
      </p>

      <InAppVideoModal
        videoId={data.videoId}
        startSec={videoAt ?? 0}
        title={data.title}
        isOpen={videoAt !== null}
        onClose={() => setVideoAt(null)}
      />
    </div>
  )
}

export function NotesPrintSheet({
  record,
  options,
}: {
  record: NoteRecord
  options?: Partial<NotesPrintOptions>
}) {
  const merged: NotesPrintOptions = {
    ...DEFAULT_PRINT_OPTIONS,
    ...(options || {}),
  }
  React.useEffect(() => {
    void waitForPrintFonts(2500)
  }, [])
  return (
    <div
      data-pdf-style={merged.style}
      data-pdf-paper={merged.paper}
      data-pdf-layout={merged.layout}
      className="ai-notes-print-sheet mx-auto w-full max-w-[840px] overflow-hidden print:overflow-visible rounded-lg border border-[#D1D5DB] bg-white text-[#111827] shadow-card"
    >
      <DishaNotesDocument
        data={record.data}
        forPrint={true}
        createdAt={record.createdAt}
        printOptions={merged}
      />
    </div>
  )
}
