import * as React from 'react'
import {
  ArrowLeft,
  Bookmark,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  FileDown,
  Lightbulb,
  Play,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react'
import { formatDate, formatDuration, formatTime } from '../lib/format'
import type { NoteRecord, NotesData, Section, SectionVisual } from '../lib/types'
import { InAppVideoModal, isRealYouTubeId } from './InAppVideoModal'
import { getAIFeedback, setAIFeedback, type AIFeedbackRating } from '../../../utils/aiFeedbackStorage'
import { showAppToast } from '../../../utils/adminToast'
import { triggerHaptic } from '../../../utils/audioFeedback'

type ReadingScale = 'sm' | 'md' | 'lg'

const READING_SCALE_STORAGE_KEY = 'disha_digital_notes_scale_v1'

const READING_SCALE_CONFIG: Record<
  ReadingScale,
  {
    label: string
    body: string
    sub: string
    subHeading: string
    heading: string
    h1: string
  }
> = {
  sm: {
    label: 'A-',
    body: 'text-[15px] leading-[1.76]',
    sub: 'text-[13.5px] leading-[1.68]',
    subHeading: 'text-[15px] sm:text-[16px] leading-[1.52]',
    heading: 'text-[18px] sm:text-[19px] leading-[1.48]',
    h1: 'text-[22px] sm:text-[26px] leading-[1.38]',
  },
  md: {
    label: 'A',
    body: 'text-[16px] leading-[1.8]',
    sub: 'text-[14.5px] leading-[1.72]',
    subHeading: 'text-[16px] sm:text-[17px] leading-[1.52]',
    heading: 'text-[19px] sm:text-[21px] leading-[1.46]',
    h1: 'text-[24px] sm:text-[29px] leading-[1.38]',
  },
  lg: {
    label: 'A+',
    body: 'text-[18px] leading-[1.84]',
    sub: 'text-[15.5px] leading-[1.75]',
    subHeading: 'text-[17.5px] sm:text-[18.5px] leading-[1.5]',
    heading: 'text-[21px] sm:text-[23px] leading-[1.46]',
    h1: 'text-[26px] sm:text-[31px] leading-[1.38]',
  },
}

const SCALE_ORDER: readonly ReadingScale[] = ['sm', 'md', 'lg']

function loadReadingScale(): ReadingScale {
  if (typeof localStorage === 'undefined') return 'md'
  try {
    const val = localStorage.getItem(READING_SCALE_STORAGE_KEY)
    if (val === 'sm' || val === 'md' || val === 'lg') return val
    return 'md'
  } catch {
    return 'md'
  }
}

function saveReadingScale(scale: ReadingScale): void {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(READING_SCALE_STORAGE_KEY, scale)
  } catch {
    // Ignore storage errors
  }
}

function estimateReadMinutes(data: NotesData): number {
  let words = 0
  const count = (s?: string) => {
    if (!s) return
    words += s.trim().split(/\s+/).filter(Boolean).length
  }
  count(data.title)
  count(data.overview)
  for (const sec of data.sections) {
    count(sec.heading)
    sec.points.forEach(count)
    sec.subsections?.forEach((sub) => {
      count(sub.heading)
      sub.points.forEach(count)
    })
    sec.definitions?.forEach((d) => {
      count(d.term)
      count(d.meaning)
    })
    sec.questions?.forEach((q) => {
      count(q.question)
      count(q.answer)
    })
    sec.yaadRakho?.forEach(count)
    count(sec.examTip)
  }
  for (const mcq of data.mcqs) {
    count(mcq.question)
    mcq.options.forEach(count)
    count(mcq.explanation)
  }
  data.summary.forEach(count)
  return Math.max(1, Math.round(words / 160))
}

function youtubeTimestampUrl(videoId: string, sec: number): string {
  const safeSec = Math.max(0, Math.floor(sec))
  return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}${safeSec > 0 ? `&t=${safeSec}s` : ''}`
}

function TimestampPill({
  videoId,
  sec,
  onOpenVideo,
}: {
  videoId: string
  sec: number
  onOpenVideo?: (sec: number) => void
}) {
  if (videoId.startsWith('disha_') && sec === 0) return null
  const label = formatTime(sec)
  const cls =
    'ai-print-pill inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200/90 bg-slate-50 px-2.5 py-1 font-sans tabular-nums text-[11.5px] font-semibold leading-none text-slate-600 transition-colors dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-300'

  if (!isRealYouTubeId(videoId)) {
    return (
      <span className={cls}>
        <Play className="h-2.5 w-2.5 fill-current text-rose-500" aria-hidden />
        {label}
      </span>
    )
  }

  return (
    <button
      type="button"
      onClick={() => onOpenVideo?.(sec)}
      title={`वीडियो ${label} से देखें`}
      className={`${cls} cursor-pointer hover:border-disha-purple/35 hover:bg-disha-purple/[0.06] hover:text-disha-purple-deep active:scale-95 dark:hover:border-disha-purple-light/40 dark:hover:bg-disha-purple-light/10 dark:hover:text-disha-purple-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple`}
    >
      <Play className="h-2.5 w-2.5 fill-current text-rose-500 dark:text-rose-400" aria-hidden />
      <span>{label}</span>
    </button>
  )
}

function MinimalVisualCard({
  visual,
  scale,
}: {
  visual: SectionVisual
  scale: (typeof READING_SCALE_CONFIG)[ReadingScale]
}) {
  const isFlow = visual.kind === 'flow' || visual.kind === 'cycle'

  return (
    <div className="mt-5 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 sm:p-5 dark:border-white/[0.08] dark:bg-white/[0.03]">
      {visual.title && (
        <p className="mb-3.5 text-[13px] font-semibold text-slate-500 dark:text-slate-400">
          {visual.title}
        </p>
      )}

      {isFlow ? (
        <ol className="relative space-y-2.5 pl-0">
          {visual.steps.map((step, i) => (
            <li key={i} className="relative flex items-stretch gap-3">
              <div className="flex flex-col items-center shrink-0 pt-2">
                <span className="relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-disha-purple/10 font-sans tabular-nums text-[11.5px] font-bold text-disha-purple dark:bg-disha-purple-light/15 dark:text-disha-purple-light">
                  {i + 1}
                </span>
                {i < visual.steps.length - 1 && (
                  <span
                    aria-hidden
                    className="mt-1 flex-1 min-h-[12px] -mb-4 w-[1.5px] rounded-full bg-slate-200 dark:bg-white/15"
                  />
                )}
              </div>
              <div className="min-w-0 flex-1 rounded-xl border border-slate-200/70 bg-white px-3.5 py-2.5 dark:border-white/[0.07] dark:bg-ink-900/70">
                <p className={`min-w-0 break-words font-medium text-slate-800 dark:text-slate-100 ${scale.sub}`}>
                  {step}
                </p>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {visual.steps.map((step, i) => (
            <div
              key={i}
              className="flex items-start gap-2.5 rounded-xl border border-slate-200/70 bg-white px-3.5 py-2.5 dark:border-white/[0.07] dark:bg-ink-900/70"
            >
              <span
                aria-hidden
                className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-disha-purple/75 dark:bg-disha-purple-light/80"
              />
              <span className={`min-w-0 flex-1 break-words font-medium text-slate-800 dark:text-slate-100 ${scale.sub}`}>
                {step}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function DigitalSectionBlock({
  section,
  videoId,
  index,
  scale,
  onOpenVideo,
}: {
  section: Section
  videoId: string
  index: number
  scale: (typeof READING_SCALE_CONFIG)[ReadingScale]
  onOpenVideo?: (sec: number) => void
}) {
  const visual = section.visual && section.visual.steps.length > 1 ? section.visual : null
  const numLabel = String(index + 1).padStart(2, '0')

  return (
    <section
      id={`note-sec-${index}`}
      className="scroll-mt-24 pt-9 first:pt-2 border-t border-slate-200/70 first:border-t-0 dark:border-white/[0.08]"
    >
      {/* Calm Editorial Section Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 mb-1.5">
            <span className="inline-flex items-center rounded-md bg-disha-purple/[0.08] px-2 py-0.5 font-sans tabular-nums text-[11.5px] font-bold text-disha-purple dark:bg-disha-purple-light/15 dark:text-disha-purple-light">
              {numLabel}
            </span>
          </div>
          <h3 className={`font-bold text-slate-950 dark:text-white ${scale.heading}`}>
            {section.heading}
          </h3>
        </div>
        <div className="pt-1 shrink-0">
          <TimestampPill
            videoId={videoId}
            sec={section.startTime}
            onOpenVideo={onOpenVideo}
          />
        </div>
      </div>

      {/* Primary Key Points */}
      {section.points.length > 0 && (
        <ul className="mt-4 space-y-3">
          {section.points.map((point, i) => (
            <li
              key={i}
              className={`flex items-start gap-3 text-slate-700 dark:text-slate-200 ${scale.body}`}
            >
              <span
                aria-hidden
                className="mt-[11px] h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400 dark:bg-slate-500"
              />
              <span className="min-w-0 flex-1 break-words">{point}</span>
            </li>
          ))}
        </ul>
      )}

      {/* Visual Diagram / Flow */}
      {visual && <MinimalVisualCard visual={visual} scale={scale} />}

      {/* Subsections with subtle hairline guide */}
      {section.subsections && section.subsections.length > 0 && (
        <div className="mt-6 space-y-6 border-l-2 border-slate-200/80 pl-4 sm:pl-5 dark:border-white/[0.1]">
          {section.subsections.map((sub, si) => (
            <div key={si}>
              <div className="flex items-start justify-between gap-2.5">
                <h4 className={`min-w-0 flex-1 font-semibold text-slate-900 dark:text-slate-50 ${scale.subHeading}`}>
                  {sub.heading}
                </h4>
                {typeof sub.startTime === 'number' && (
                  <TimestampPill
                    videoId={videoId}
                    sec={sub.startTime}
                    onOpenVideo={onOpenVideo}
                  />
                )}
              </div>
              {sub.points.length > 0 && (
                <ul className="mt-2.5 space-y-2.5">
                  {sub.points.map((pt, pi) => (
                    <li
                      key={pi}
                      className={`flex items-start gap-2.5 text-slate-700 dark:text-slate-200 ${scale.sub}`}
                    >
                      <span aria-hidden className="mt-[10px] h-1 w-2.5 shrink-0 rounded-full bg-slate-300 dark:bg-slate-600" />
                      <span className="min-w-0 flex-1 break-words">{pt}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Definitions — calm inset card */}
      {section.definitions && section.definitions.length > 0 && (
        <div className="mt-6 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 sm:p-5 dark:border-white/[0.08] dark:bg-white/[0.03]">
          <p className="mb-3 inline-flex items-center gap-1.5 text-[12px] font-semibold text-disha-purple dark:text-disha-purple-light">
            <Bookmark className="h-3.5 w-3.5" aria-hidden />
            परिभाषाएँ
          </p>
          <dl className="divide-y divide-slate-200/60 dark:divide-white/[0.07]">
            {section.definitions.map((def, i) => (
              <div key={i} className="py-2.5 first:pt-0 last:pb-0">
                <dt className={`font-semibold text-slate-900 dark:text-white ${scale.sub}`}>
                  {def.term}
                </dt>
                <dd className={`mt-0.5 text-slate-600 dark:text-slate-300 ${scale.sub}`}>
                  {def.meaning}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      {/* Formulas — crisp tabular equation tiles */}
      {section.formulas && section.formulas.length > 0 && (
        <div className="mt-5 space-y-2.5">
          <p className="text-[12px] font-semibold text-slate-500 dark:text-slate-400">
            प्रमुख सूत्र
          </p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {section.formulas.map((f, i) => (
              <div
                key={i}
                className="rounded-2xl border border-slate-200/80 bg-slate-50/60 px-4 py-3 dark:border-white/[0.08] dark:bg-white/[0.03]"
              >
                {f.name && (
                  <p className="text-[12px] font-semibold text-disha-purple dark:text-disha-purple-light">
                    {f.name}
                  </p>
                )}
                <p className="mt-1 font-sans tabular-nums text-[14.5px] font-semibold leading-[1.6] text-slate-900 dark:text-slate-50 break-words">
                  {f.formula}
                </p>
                {f.note && (
                  <p className="mt-1 text-[13px] leading-[1.6] text-slate-500 dark:text-slate-400">
                    {f.note}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tables — minimal editorial horizontal-rule design */}
      {section.tables &&
        section.tables.length > 0 &&
        section.tables.map((table, ti) => (
          <div
            key={ti}
            className="mt-6 overflow-hidden rounded-2xl border border-slate-200/80 bg-white dark:border-white/[0.09] dark:bg-ink-900/50"
          >
            {table.title && (
              <div className="border-b border-slate-200/70 bg-slate-50/80 px-4 py-2.5 dark:border-white/[0.07] dark:bg-white/[0.03]">
                <p className="text-[13px] font-semibold text-slate-800 dark:text-slate-100">
                  {table.title}
                </p>
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/40 dark:border-white/[0.08] dark:bg-white/[0.02]">
                    {table.headers.map((h, hi) => (
                      <th
                        key={hi}
                        className="px-4 py-2.5 text-[12.5px] font-semibold text-slate-500 whitespace-nowrap dark:text-slate-400"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                  {table.rows.map((row, ri) => (
                    <tr
                      key={ri}
                      className="transition-colors hover:bg-slate-50/60 dark:hover:bg-white/[0.02]"
                    >
                      {row.map((cell, ci) => (
                        <td
                          key={ci}
                          className={`px-4 py-3 tabular-nums align-top ${scale.sub} ${
                            ci === 0
                              ? 'font-semibold text-slate-900 dark:text-white'
                              : 'text-slate-700 dark:text-slate-200'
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
          </div>
        ))}

      {/* Video Q&A — clean minimal pairs */}
      {section.questions && section.questions.length > 0 && (
        <div className="mt-6 space-y-3 rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 sm:p-5 dark:border-white/[0.08] dark:bg-white/[0.03]">
          <p className="text-[12px] font-semibold text-slate-500 dark:text-slate-400">
            वीडियो के महत्वपूर्ण प्रश्न
          </p>
          <div className="divide-y divide-slate-200/60 dark:divide-white/[0.07]">
            {section.questions.map((qa, i) => (
              <div key={i} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
                <p className={`flex items-start gap-2.5 font-semibold text-slate-900 dark:text-white ${scale.sub}`}>
                  <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-disha-purple/10 font-sans text-[11px] font-bold text-disha-purple dark:bg-disha-purple-light/15 dark:text-disha-purple-light">
                    Q
                  </span>
                  <span className="min-w-0 flex-1 break-words">{qa.question}</span>
                </p>
                <p className={`flex items-start gap-2.5 text-slate-600 dark:text-slate-300 ${scale.sub}`}>
                  <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-emerald-500/12 font-sans text-[11px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                    A
                  </span>
                  <span className="min-w-0 flex-1 break-words">{qa.answer}</span>
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* याद रखो — subtle calm emerald note */}
      {section.yaadRakho && section.yaadRakho.length > 0 && (
        <div className="mt-5 rounded-2xl border border-emerald-200/80 bg-emerald-50/55 px-4 py-3.5 sm:px-5 dark:border-emerald-500/25 dark:bg-emerald-500/[0.07]">
          <p className="mb-2 inline-flex items-center gap-1.5 text-[12px] font-semibold text-emerald-800 dark:text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" aria-hidden />
            याद रखो
          </p>
          <ul className="space-y-2">
            {section.yaadRakho.map((tip, i) => (
              <li
                key={i}
                className={`flex items-start gap-2.5 text-emerald-950 dark:text-emerald-100 ${scale.sub}`}
              >
                <Check className="mt-[5px] h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
                <span className="min-w-0 flex-1 break-words">{tip}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* एग्जाम टिप — subtle warm amber callout */}
      {section.examTip && (
        <div className="mt-4 flex items-start gap-3 rounded-2xl border border-amber-200/80 bg-amber-50/60 px-4 py-3.5 sm:px-5 dark:border-amber-500/25 dark:bg-amber-500/[0.07]">
          <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
          <p className={`min-w-0 flex-1 break-words text-amber-950 dark:text-amber-100 ${scale.sub}`}>
            <span className="mr-1.5 font-semibold text-amber-800 dark:text-amber-300">
              एग्जाम टिप:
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

function DigitalNotesDocument({
  data,
  scaleKey,
  onSelectSection,
  onOpenVideo,
}: {
  data: NotesData
  scaleKey: ReadingScale
  onSelectSection: (targetId: string) => void
  onOpenVideo?: (sec: number) => void
}) {
  const scale = READING_SCALE_CONFIG[scaleKey]
  const [hideAnswers, setHideAnswers] = React.useState(false)
  const [revealedSet, setRevealedSet] = React.useState<Record<number, boolean>>({})

  const toggleReveal = (idx: number) => {
    triggerHaptic('light')
    setRevealedSet((prev) => ({ ...prev, [idx]: !prev[idx] }))
  }

  const toggleHideAll = () => {
    triggerHaptic('light')
    setHideAnswers((prev) => {
      setRevealedSet({})
      return !prev
    })
  }

  const mcqFirst = isMcqHeavyNotes(data)
  const letters = ['A', 'B', 'C', 'D']

  const mcqSection =
    data.mcqs.length > 0 ? (
      <section
        id="note-sec-mcqs"
        className="scroll-mt-24 pt-9 border-t border-slate-200/70 dark:border-white/[0.08]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="ai-notes-eyebrow font-sans text-[11px] font-bold uppercase text-disha-purple dark:text-disha-purple-light">
              {mcqFirst ? 'Complete MCQ Bank' : 'Practice Check'}
            </p>
            <h2 className={`mt-1 font-bold text-slate-950 dark:text-white ${scale.heading}`}>
              {mcqFirst ? 'सभी प्रश्न व हल' : 'अभ्यास प्रश्न'}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <span className="rounded-full bg-slate-100 px-2.5 py-1 font-sans tabular-nums text-[12px] font-semibold text-slate-600 dark:bg-white/[0.07] dark:text-slate-300">
              {data.mcqs.length} प्रश्न
            </span>
            <button
              type="button"
              onClick={toggleHideAll}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-3 text-[12px] font-semibold transition-colors cursor-pointer ${
                hideAnswers
                  ? 'border-disha-purple/40 bg-disha-purple/10 text-disha-purple-deep dark:border-disha-purple-light/40 dark:bg-disha-purple-light/15 dark:text-disha-purple-light'
                  : 'border-slate-200/90 bg-white text-slate-600 hover:border-slate-300 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300'
              }`}
            >
              {hideAnswers ? (
                <>
                  <Eye className="h-3.5 w-3.5" aria-hidden />
                  <span>उत्तर दिखाएँ</span>
                </>
              ) : (
                <>
                  <EyeOff className="h-3.5 w-3.5" aria-hidden />
                  <span>Self-Test</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="mt-5 space-y-4">
          {data.mcqs.map((mcq, i) => {
            const isAnswerVisible = !hideAnswers || Boolean(revealedSet[i])
            return (
              <div
                key={i}
                className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5 transition-colors dark:border-white/[0.08] dark:bg-white/[0.02]"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <p className={`min-w-0 flex-1 font-semibold text-slate-900 dark:text-white ${scale.sub} !leading-[1.68]`}>
                    <span className="mr-1.5 font-sans tabular-nums text-disha-purple dark:text-disha-purple-light">
                      {i + 1}.
                    </span>
                    {mcq.question}
                  </p>
                  <TimestampPill
                    videoId={data.videoId}
                    sec={mcq.timestamp}
                    onOpenVideo={onOpenVideo}
                  />
                </div>

                <ul className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {mcq.options.map((opt, oi) => {
                    const isCorrect = isAnswerVisible && oi === mcq.correctIndex
                    return (
                      <li
                        key={oi}
                        className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 transition-colors ${scale.sub} ${
                          isCorrect
                            ? 'border-emerald-300/90 bg-emerald-50/75 font-semibold text-emerald-950 dark:border-emerald-500/35 dark:bg-emerald-500/[0.12] dark:text-emerald-100'
                            : 'border-slate-100 bg-slate-50/60 text-slate-700 dark:border-white/[0.06] dark:bg-white/[0.03] dark:text-slate-200'
                        }`}
                      >
                        <span
                          className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md font-sans text-[11px] font-bold ${
                            isCorrect
                              ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                              : 'bg-white text-slate-500 border border-slate-200 dark:bg-ink-900 dark:text-slate-400 dark:border-white/10'
                          }`}
                        >
                          {letters[oi] || oi + 1}
                        </span>
                        <span className="min-w-0 flex-1 break-words">{opt}</span>
                      </li>
                    )
                  })}
                </ul>

                {isAnswerVisible ? (
                  <div className="mt-3.5 rounded-xl border border-emerald-200/70 bg-emerald-50/50 px-3.5 py-2.5 dark:border-emerald-500/20 dark:bg-emerald-500/[0.06]">
                    <p className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-emerald-800 dark:text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      <span>
                        सही उत्तर: {letters[mcq.correctIndex] || mcq.correctIndex + 1}. {mcq.options[mcq.correctIndex]}
                      </span>
                    </p>
                    {mcq.explanation && (
                      <p className="mt-1.5 text-[13.5px] leading-[1.7] text-slate-700 dark:text-slate-200">
                        {mcq.explanation}
                      </p>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => toggleReveal(i)}
                    className="mt-3.5 inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200/90 bg-slate-50 px-3.5 text-[12.5px] font-semibold text-slate-700 transition-colors hover:border-disha-purple/40 hover:text-disha-purple cursor-pointer dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:text-disha-purple-light"
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden />
                    <span>उत्तर देखें</span>
                  </button>
                )}
              </div>
            )
          })}
        </div>
      </section>
    ) : null

  const topicSections = data.sections.map((section, i) => (
    <DigitalSectionBlock
      key={i}
      section={section}
      videoId={data.videoId}
      index={i}
      scale={scale}
      onOpenVideo={onOpenVideo}
    />
  ))

  const summarySection =
    data.summary.length > 0 ? (
      <section
        id="note-sec-summary"
        className="scroll-mt-24 mt-9 rounded-2xl border border-emerald-200/80 bg-emerald-50/45 p-5 sm:p-6 dark:border-emerald-500/25 dark:bg-emerald-500/[0.06]"
      >
        <div className="mb-3.5 flex items-center justify-between gap-2">
          <div>
            <p className="ai-notes-eyebrow font-sans text-[11px] font-bold uppercase text-emerald-700 dark:text-emerald-400">
              Quick Revision
            </p>
            <h2 className={`mt-0.5 font-bold text-emerald-950 dark:text-emerald-100 ${scale.heading}`}>
              त्वरित दोहराव
            </h2>
          </div>
          <span className="rounded-full bg-white/80 px-2.5 py-1 font-sans tabular-nums text-[12px] font-semibold text-emerald-800 border border-emerald-200/70 dark:bg-emerald-500/15 dark:text-emerald-200 dark:border-emerald-500/30">
            {data.summary.length} बिंदु
          </span>
        </div>
        <ul className="space-y-2.5">
          {data.summary.map((line, i) => (
            <li
              key={i}
              className={`flex items-start gap-3 text-emerald-950 dark:text-emerald-100 ${scale.sub}`}
            >
              <span className="mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600/15 text-emerald-700 dark:bg-emerald-400/20 dark:text-emerald-300">
                <Check className="h-3 w-3 stroke-[2.5]" aria-hidden />
              </span>
              <span className="min-w-0 flex-1 break-words">{line}</span>
            </li>
          ))}
        </ul>
      </section>
    ) : null

  return (
    <div className="px-4 py-6 sm:px-8 sm:py-8">
      {/* Minimal Structured Index ("विषय सूची") */}
      {data.sections.length > 0 && (
        <nav
          aria-label="विषय सूची"
          className="mb-6 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 sm:p-5 dark:border-white/[0.08] dark:bg-white/[0.025]"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="text-[12.5px] font-semibold text-slate-600 dark:text-slate-300">
              विषय सूची
            </p>
            <span className="font-sans tabular-nums text-[11.5px] font-medium text-slate-400 dark:text-slate-500">
              {data.sections.length} विषय
            </span>
          </div>
          <ol className="divide-y divide-slate-200/60 dark:divide-white/[0.06]">
            {data.sections.map((sec, idx) => (
              <li key={idx} className="flex items-center justify-between gap-3 py-2.5 first:pt-0.5 last:pb-0.5">
                <button
                  type="button"
                  onClick={() => onSelectSection(`note-sec-${idx}`)}
                  className="group flex min-w-0 flex-1 items-baseline gap-3 text-left cursor-pointer"
                >
                  <span className="w-6 shrink-0 font-sans tabular-nums text-[12px] font-bold text-slate-400 group-hover:text-disha-purple dark:text-slate-500 dark:group-hover:text-disha-purple-light">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[14.5px] font-medium text-slate-800 group-hover:text-disha-purple-deep dark:text-slate-100 dark:group-hover:text-disha-purple-light">
                    {sec.heading}
                  </span>
                </button>
                <TimestampPill
                  videoId={data.videoId}
                  sec={sec.startTime}
                  onOpenVideo={onOpenVideo}
                />
              </li>
            ))}
          </ol>
        </nav>
      )}

      {/* Reading Body */}
      <div className="space-y-9">
        {mcqFirst ? mcqSection : topicSections}
        {mcqFirst ? topicSections : mcqSection}
        {summarySection}
      </div>

      <footer className="mt-10 border-t border-slate-200/70 pt-4 text-center font-sans text-[12px] text-slate-400 dark:border-white/[0.08] dark:text-slate-500">
        DishaPYQ · AI Digital Notes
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

async function ensureDigitalHindiFonts(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document) || !document.fonts) return
  if (typeof document.fonts.load !== 'function') return
  const specs: ReadonlyArray<readonly [string, string]> = [
    ['400 16px "IBM Plex Sans Devanagari"', 'कखगघङचछजझञतथदधनपफबभमयरलवशषसहअआइईउऊएऐओऔ'],
    ['500 16px "IBM Plex Sans Devanagari"', 'राजस्थान एकीकरण अभ्यास'],
    ['600 16px "IBM Plex Sans Devanagari"', 'विषय सूची परिभाषाएँ'],
    ['700 20px "IBM Plex Sans Devanagari"', 'महत्वपूर्ण परीक्षा नोट्स'],
  ]
  await Promise.all(specs.map(([font, sample]) => document.fonts.load(font, sample).catch(() => undefined)))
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
  const [scaleKey, setScaleKey] = React.useState<ReadingScale>(() => loadReadingScale())
  const [readProgress, setReadProgress] = React.useState(0)
  const [activeNavId, setActiveNavId] = React.useState<string>(() =>
    data.sections.length > 0 ? 'note-sec-0' : data.mcqs.length > 0 ? 'note-sec-mcqs' : 'note-sec-summary'
  )
  const [feedback, setFeedback] = React.useState<AIFeedbackRating | null>(() =>
    getAIFeedback('video_notes', record.id)
  )

  React.useEffect(() => {
    setFeedback(getAIFeedback('video_notes', record.id))
  }, [record.id])

  React.useEffect(() => {
    void ensureDigitalHindiFonts()
  }, [])

  React.useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement
      const scrollable = Math.max(1, doc.scrollHeight - window.innerHeight)
      const pct = Math.min(100, Math.max(0, (window.scrollY / scrollable) * 100))
      setReadProgress(pct)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const cycleScale = (dir: -1 | 1) => {
    triggerHaptic('light')
    setScaleKey((prev) => {
      const idx = SCALE_ORDER.indexOf(prev)
      const next = SCALE_ORDER[Math.min(SCALE_ORDER.length - 1, Math.max(0, idx + dir))]
      saveReadingScale(next)
      return next
    })
  }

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

  const scrollToTarget = (targetId: string) => {
    triggerHaptic('light')
    setActiveNavId(targetId)
    const el = document.getElementById(targetId)
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const scale = READING_SCALE_CONFIG[scaleKey]
  const readMins = React.useMemo(() => estimateReadMinutes(data), [data])
  const examLabel = React.useMemo(() => inferExamLabel(data.title), [data.title])
  const langLabel = data.language === 'hi' ? 'हिंदी' : data.language === 'en' ? 'English' : 'Hinglish'
  const metaParts = [
    data.channel,
    data.durationSec ? formatDuration(data.durationSec, 'hi') : '',
    `${readMins} min read`,
  ].filter(Boolean)

  const jumpChips: Array<{ id: string; label: string }> = [
    ...data.sections.map((sec, idx) => ({
      id: `note-sec-${idx}`,
      label: `${String(idx + 1).padStart(2, '0')} · ${sec.heading}`,
    })),
    ...(data.mcqs.length > 0 ? [{ id: 'note-sec-mcqs', label: `MCQs (${data.mcqs.length})` }] : []),
    ...(data.summary.length > 0 ? [{ id: 'note-sec-summary', label: 'दोहराव' }] : []),
  ]

  return (
    <div className="ai-digital-notes mx-auto w-full max-w-3xl space-y-4 pb-8">
      {/* Minimal Sticky Reading Bar */}
      <div className="sticky top-0 z-20 -mx-3.5 sm:mx-0 border-b border-slate-200/75 bg-white/95 backdrop-blur-md dark:border-white/[0.08] dark:bg-ink-900/95">
        <div className="flex min-h-[54px] items-center justify-between gap-2 px-3.5 sm:px-1 py-1.5">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-700 transition-colors hover:bg-slate-100 active:scale-95 cursor-pointer dark:text-slate-200 dark:hover:bg-white/[0.08]"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13.5px] font-semibold text-slate-900 dark:text-slate-100">
                {data.title}
              </p>
              <p className="truncate text-[11px] font-medium text-slate-400 dark:text-slate-500">
                Digital Notes · {langLabel}
              </p>
            </div>
          </div>

          {/* Minimal Font Size Stepper */}
          <div
            role="group"
            aria-label="Reading font size"
            className="flex shrink-0 items-center rounded-full border border-slate-200/90 bg-slate-50 p-0.5 dark:border-white/10 dark:bg-white/[0.05]"
          >
            <button
              type="button"
              onClick={() => cycleScale(-1)}
              disabled={scaleKey === 'sm'}
              aria-label="Decrease font size"
              className="flex h-7 w-7 items-center justify-center rounded-full font-sans text-[12px] font-bold text-slate-700 transition-colors hover:bg-white disabled:opacity-35 cursor-pointer dark:text-slate-200 dark:hover:bg-white/10"
            >
              A−
            </button>
            <span className="min-w-[20px] text-center font-sans text-[11px] font-bold text-disha-purple dark:text-disha-purple-light">
              {scale.label}
            </span>
            <button
              type="button"
              onClick={() => cycleScale(1)}
              disabled={scaleKey === 'lg'}
              aria-label="Increase font size"
              className="flex h-7 w-7 items-center justify-center rounded-full font-sans text-[12px] font-bold text-slate-700 transition-colors hover:bg-white disabled:opacity-35 cursor-pointer dark:text-slate-200 dark:hover:bg-white/10"
            >
              A+
            </button>
          </div>
        </div>
        {/* Subtle reading progress hairline */}
        <div aria-hidden className="h-[2px] w-full bg-transparent">
          <div
            className="h-full bg-gradient-to-r from-disha-purple to-disha-purple-light transition-[width] duration-150 ease-out"
            style={{ width: `${readProgress}%` }}
          />
        </div>
      </div>

      {/* Editorial Hero Cover Card */}
      <header className="rounded-[24px] border border-slate-200/80 bg-white p-5 sm:p-8 dark:border-white/[0.09] dark:bg-[#141026]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="ai-notes-eyebrow inline-flex items-center rounded-full bg-disha-purple/[0.08] px-2.5 py-1 font-sans text-[11px] font-bold uppercase text-disha-purple dark:bg-disha-purple-light/15 dark:text-disha-purple-light">
            {examLabel}
          </span>
          <span className="inline-flex items-center rounded-full border border-slate-200/80 bg-slate-50 px-2.5 py-1 text-[11.5px] font-medium text-slate-600 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300">
            {langLabel} · {data.style === 'short' ? 'संक्षिप्त' : 'विस्तृत'}
          </span>
        </div>

        <h1 className={`mt-4 font-bold text-slate-950 dark:text-white ${scale.h1}`}>
          {data.title}
        </h1>

        {data.overview && (
          <p className={`mt-3.5 border-l-2 border-disha-purple/50 pl-3.5 text-slate-600 dark:text-slate-300 ${scale.sub}`}>
            {data.overview}
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12.5px] font-medium text-slate-500 dark:text-slate-400">
          {metaParts.map((part, idx) => (
            <React.Fragment key={part}>
              {idx > 0 && <span aria-hidden className="text-slate-300 dark:text-slate-600">·</span>}
              <span className="inline-flex items-center gap-1 tabular-nums">
                {idx === metaParts.length - 1 && <Clock className="h-3.5 w-3.5 opacity-70" aria-hidden />}
                {part}
              </span>
            </React.Fragment>
          ))}
        </div>

        {/* Clean Action Pair */}
        <div className="mt-6 grid grid-cols-2 gap-2.5 sm:max-w-md">
          <button
            type="button"
            onClick={onPractice}
            className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-disha-purple px-4 text-[13.5px] font-semibold text-white transition-colors hover:bg-disha-purple-deep active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#141026]"
          >
            <Play className="h-4 w-4 fill-current" aria-hidden />
            <span>MCQ Practice</span>
            {data.mcqs.length > 0 && (
              <span className="rounded-md bg-white/20 px-1.5 py-0.5 font-sans tabular-nums text-[11px] font-bold">
                {data.mcqs.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={onPrint}
            className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-slate-200/90 bg-white px-4 text-[13.5px] font-semibold text-slate-800 transition-colors hover:bg-slate-50 active:scale-[0.98] cursor-pointer dark:border-white/15 dark:bg-white/[0.04] dark:text-slate-100 dark:hover:bg-white/[0.08]"
          >
            <FileDown className="h-4 w-4" aria-hidden />
            <span>PDF / Print</span>
          </button>
        </div>
      </header>

      {/* Smooth Horizontal Quick-Jump Chips */}
      {jumpChips.length > 1 && (
        <div className="-mx-3.5 sm:mx-0 overflow-x-auto no-scrollbar px-3.5 sm:px-0 py-0.5">
          <div className="flex items-center gap-2 w-max">
            {jumpChips.map((chip) => {
              const isActive = activeNavId === chip.id
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => scrollToTarget(chip.id)}
                  className={`max-w-[200px] truncate rounded-full border px-3.5 py-1.5 text-[12.5px] font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'border-disha-purple bg-disha-purple text-white dark:border-disha-purple-light dark:bg-disha-purple-light dark:text-slate-950'
                      : 'border-slate-200/80 bg-white text-slate-600 hover:border-slate-300 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300 dark:hover:bg-white/[0.07]'
                  }`}
                >
                  {chip.label}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Main Calm Reading Canvas */}
      <article className="overflow-hidden rounded-[24px] border border-slate-200/80 bg-white dark:border-white/[0.09] dark:bg-[#141026]">
        <DigitalNotesDocument
          data={data}
          scaleKey={scaleKey}
          onSelectSection={scrollToTarget}
          onOpenVideo={(sec) => setVideoAt(sec)}
        />
      </article>

      {/* Subtle Minimal Feedback Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 dark:border-white/[0.08] dark:bg-[#141026]">
        <span className="text-[13px] font-medium text-slate-600 dark:text-slate-300">
          क्या ये नोट्स आपके लिए उपयोगी रहे?
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleFeedback('up')}
            aria-label="Helpful notes"
            aria-pressed={feedback === 'up'}
            className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full border px-3.5 text-[12.5px] font-semibold transition-colors cursor-pointer ${
              feedback === 'up'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300'
                : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-emerald-300 hover:text-emerald-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300'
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
            className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full border px-3.5 text-[12.5px] font-semibold transition-colors cursor-pointer ${
              feedback === 'down'
                ? 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300'
                : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-rose-300 hover:text-rose-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300'
            }`}
          >
            <ThumbsDown className={`h-3.5 w-3.5 ${feedback === 'down' ? 'fill-current' : ''}`} />
            <span>Improve</span>
          </button>
        </div>
      </div>

      <p className="px-1 text-center text-[12px] text-slate-400 dark:text-slate-500">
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
      <PrintNotesDocument
        data={record.data}
        createdAt={record.createdAt}
        options={merged}
      />
    </div>
  )
}
