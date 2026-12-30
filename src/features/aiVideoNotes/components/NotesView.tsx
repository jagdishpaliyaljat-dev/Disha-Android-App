import * as React from 'react'
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  FileDown,
  Lightbulb,
  Moon,
  Play,
  RotateCcw,
  Search,
  Sun,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react'
import { formatDate, formatDuration, formatTime } from '../lib/format'
import type { NoteRecord, NotesData, Section } from '../lib/types'
import { getTopicPenTheme } from '../lib/studentHighlight'
import {
  HandCircleBadge,
  HandmadeStickyBox,
  HandmadeTable,
  HandmadeVisualDiagram,
  HandStarMark,
  HandUnderlineSvg,
} from './HandmadeNotesCore'
import { InAppVideoModal, isRealYouTubeId } from './InAppVideoModal'
import { NotesMathText, StructuredExplanation } from './NotesMathText'
import {
  getAIFeedback,
  setAIFeedback,
  type AIFeedbackRating,
} from '../../../utils/aiFeedbackStorage'
import { showAppToast } from '../../../utils/adminToast'
import { triggerHaptic } from '../../../utils/audioFeedback'

export type NotesFontMode = 'hybrid' | 'handwritten' | 'clean'
export type NotesPaperMode = 'ruled' | 'plain'
export type NotesPaperTheme = 'white' | 'sepia' | 'dark'
type ReadingScale = 'sm' | 'md' | 'lg'

export interface NotesPrintOptions {
  style: NotesFontMode
  paper: NotesPaperMode
  layout: 'topic-pages' | 'compact'
  answerMode: 'key-at-end' | 'inline'
}

export const DEFAULT_PRINT_OPTIONS: NotesPrintOptions = {
  style: 'hybrid',
  paper: 'ruled',
  layout: 'compact',
  answerMode: 'key-at-end',
}

const PRINT_PREFS_STORAGE_KEY = 'disha_video_notes_print_prefs_v3'
const DIGITAL_SCALE_KEY = 'disha_handmade_notes_scale_v1'
const DIGITAL_FONT_KEY = 'disha_handmade_notes_font_v1'
const DIGITAL_PAPER_KEY = 'disha_handmade_notes_paper_v1'
const DIGITAL_THEME_KEY = 'disha_handmade_notes_theme_v1'
const PAPER_THEME_ORDER: readonly NotesPaperTheme[] = ['white', 'sepia', 'dark']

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
    body: 'text-[14.5px] leading-[1.78]',
    sub: 'text-[13.5px] leading-[1.7]',
    subHeading: 'text-[15px] leading-[1.48]',
    heading: 'text-[18px] sm:text-[19.5px] leading-[1.4]',
    h1: 'text-[22px] sm:text-[26px] leading-[1.36]',
  },
  md: {
    label: 'A',
    body: 'text-[15.5px] leading-[1.82]',
    sub: 'text-[14px] leading-[1.74]',
    subHeading: 'text-[16px] leading-[1.48]',
    heading: 'text-[19.5px] sm:text-[21.5px] leading-[1.38]',
    h1: 'text-[24px] sm:text-[29px] leading-[1.36]',
  },
  lg: {
    label: 'A+',
    body: 'text-[17px] leading-[1.86]',
    sub: 'text-[15px] leading-[1.78]',
    subHeading: 'text-[17.5px] leading-[1.48]',
    heading: 'text-[21.5px] sm:text-[23px] leading-[1.38]',
    h1: 'text-[26px] sm:text-[31px] leading-[1.36]',
  },
}

const SCALE_ORDER: readonly ReadingScale[] = ['sm', 'md', 'lg']
const FONT_CYCLE: readonly NotesFontMode[] = ['hybrid', 'handwritten', 'clean']
const FONT_LABEL: Record<NotesFontMode, string> = {
  hybrid: 'Hybrid Hand',
  handwritten: 'Full Kalam',
  clean: 'Clean Pen',
}

function readLocal<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  if (typeof localStorage === 'undefined') return fallback
  try {
    const val = localStorage.getItem(key) as T | null
    return val && allowed.includes(val) ? val : fallback
  } catch {
    return fallback
  }
}

function writeLocal(key: string, val: string): void {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(key, val)
  } catch {
    // Ignore storage quota errors
  }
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

/**
 * Strips YouTube/video framing & trailing channel suffixes strictly inside the
 * printable PDF sheet so the output reads like standalone handmade student notes.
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
      style:
        parsed?.style === 'handwritten' || parsed?.style === 'clean' || parsed?.style === 'hybrid'
          ? parsed.style
          : 'hybrid',
      paper: parsed?.paper === 'plain' ? 'plain' : 'ruled',
      layout: parsed?.layout === 'topic-pages' ? 'topic-pages' : 'compact',
      answerMode: parsed?.answerMode === 'inline' ? 'inline' : 'key-at-end',
    }
  } catch {
    return { ...DEFAULT_PRINT_OPTIONS }
  }
}

export function savePrintOptions(options: NotesPrintOptions): void {
  writeLocal(PRINT_PREFS_STORAGE_KEY, JSON.stringify(options))
}

function isMcqHeavyNotes(data: NotesData): boolean {
  return data.mcqs.length >= 5 && data.mcqs.length >= Math.max(1, data.sections.length) * 2
}

/**
 * Interactive timestamp button rendered ONLY in Digital Notes (never in PDF).
 */
function DigitalTimestampPill({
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
    'hm-timestamp-pill inline-flex shrink-0 items-center gap-1 rounded-full border border-[#FCA5A5] bg-[#FEF2F2] px-2 py-0.5 font-sans tabular-nums text-xs font-bold leading-none text-[#B91C1C] transition-colors'

  if (!isRealYouTubeId(videoId)) {
    return (
      <span className={cls}>
        <Play className="h-2.5 w-2.5 fill-current" aria-hidden />
        {label}
      </span>
    )
  }

  return (
    <button
      type="button"
      onClick={() => onOpenVideo?.(sec)}
      title={`वीडियो ${label} से देखें`}
      className={`${cls} cursor-pointer hover:bg-[#FEE2E2] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626]`}
    >
      <Play className="h-2.5 w-2.5 fill-current" aria-hidden />
      <span>{label}</span>
    </button>
  )
}

/**
 * Shared student-style topic section used by both Digital Notes and A4 PDF Notes.
 * Adds clickable timestamps ONLY when mode === 'digital'.
 */
function HandmadeSectionBlock({
  section,
  videoId,
  index,
  mode,
  scale,
  channel,
  onOpenVideo,
}: {
  section: Section
  videoId: string
  index: number
  mode: 'digital' | 'print'
  scale: (typeof READING_SCALE_CONFIG)[ReadingScale]
  channel?: string
  onOpenVideo?: (sec: number) => void
}) {
  const isPrint = mode === 'print'
  const clean = React.useCallback(
    (s: string) => (isPrint ? stripVideoReferences(s, channel) : s),
    [isPrint, channel],
  )
  const theme = getTopicPenTheme(index)
  const visual = section.visual && section.visual.steps.length > 1 ? section.visual : null
  const numLabel = String(index + 1).padStart(2, '0')
  const sectionId = isPrint ? `note-print-sec-${index}` : `note-sec-${index}`

  return (
    <>
      {isPrint && (
        <div className="hm-page-divider" aria-hidden>
          पृष्ठ · विषय {index + 1}
        </div>
      )}
      <section
        id={sectionId}
        className={isPrint ? 'hm-topic-page scroll-mt-24' : 'scroll-mt-24 pt-7 first:pt-1'}
      >
        {/* Topic Header with hand-drawn circle badge & organic marker underline */}
        <div className="hm-keep-with-next">
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <HandCircleBadge
                value={numLabel}
                color={theme.inkHex}
                fill={theme.badgeBg}
              />
              <h3
                className={`hm-hand min-w-0 flex-1 font-bold ${scale.heading}`}
                style={{ color: theme.inkHex }}
              >
                {clean(section.heading)}
              </h3>
            </div>
            {!isPrint && (
              <div className="shrink-0 pt-1">
                <DigitalTimestampPill
                  videoId={videoId}
                  sec={section.startTime}
                  onOpenVideo={onOpenVideo}
                />
              </div>
            )}
          </div>
          <HandUnderlineSvg color={theme.underlineHex} className="mt-1 max-w-[92%]" />
        </div>

        {/* Main Blue-Pen Bullet Points with Automatic Student Highlighting */}
        {section.points.length > 0 && (
          <div className="mt-3.5">
            <h4
              className="hm-hand hm-keep-with-next mb-2 flex items-center gap-1.5 text-[13.5px] font-bold"
              style={{ color: theme.inkHex }}
            >
              <span aria-hidden>▸</span>
              <span>मुख्य बिंदु</span>
            </h4>
            <ul className="space-y-2.5 pl-0.5">
              {section.points.map((point, i) => (
                <li
                  key={i}
                  className={`hm-body hm-ink-body flex items-start gap-2.5 text-[#1E3A8A] ${scale.body}`}
                >
                  <span
                    aria-hidden
                    className="mt-[2px] shrink-0 font-bold"
                    style={{ color: theme.underlineHex }}
                  >
                    →
                  </span>
                  <span className="min-w-0 flex-1 break-words">
                    <NotesMathText text={clean(point)} highlight={{ maxHighlights: 4 }} />
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Colourful Student Flow / Cycle / Compare Diagram */}
        {visual && (
          <HandmadeVisualDiagram
            visual={visual}
            theme={theme}
            sanitize={clean}
          />
        )}

        {/* Subsections with coloured vertical pen guide */}
        {section.subsections && section.subsections.length > 0 && (
          <div
            className="mt-5 space-y-4 border-l-[2.5px] pl-3.5 sm:pl-4"
            style={{ borderLeftColor: theme.border }}
          >
            {section.subsections.map((sub, si) => (
              <div key={si} className="hm-avoid-break">
                <div className="hm-keep-with-next flex items-start justify-between gap-2">
                  <h4
                    className={`hm-hand min-w-0 flex-1 font-bold underline decoration-[1.5px] underline-offset-4 ${scale.subHeading}`}
                    style={{
                      color: theme.inkHex,
                      textDecorationColor: theme.border,
                    }}
                  >
                    {clean(sub.heading)}
                  </h4>
                  {!isPrint && typeof sub.startTime === 'number' && (
                    <DigitalTimestampPill
                      videoId={videoId}
                      sec={sub.startTime}
                      onOpenVideo={onOpenVideo}
                    />
                  )}
                </div>
                {sub.points.length > 0 && (
                  <ul className="mt-2 space-y-2">
                    {sub.points.map((pt, pi) => (
                      <li
                        key={pi}
                        className={`hm-body hm-ink-body flex items-start gap-2 text-[#1E3A8A] ${scale.sub}`}
                      >
                        <span
                          aria-hidden
                          className="mt-[2px] shrink-0 font-bold text-[#64748B]"
                        >
                          –
                        </span>
                        <span className="min-w-0 flex-1 break-words">
                          <NotesMathText text={clean(pt)} highlight={{ maxHighlights: 3 }} />
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Definitions — soft purple/lavender notebook box */}
        {section.definitions && section.definitions.length > 0 && (
          <div className="hm-card hm-def-box mt-5 rounded-lg border-[1.4px] border-l-[4px] border-[#C4B5FD] border-l-[#6D28D9] bg-[#F5F3FF] px-4 py-3">
            <p className="hm-hand hm-keep-with-next mb-2 flex items-center gap-1.5 text-[13.5px] font-bold text-[#6D28D9]">
              <span aria-hidden>❖</span>
              <span>परिभाषाएँ</span>
            </p>
            <dl className="space-y-2">
              {section.definitions.map((def, i) => (
                <div key={i} className={`hm-body ${scale.sub}`}>
                  <dt className="hm-ink-strong inline font-bold text-[#4C1D95] underline decoration-[#C4B5FD] decoration-[1.5px] underline-offset-[3px]">
                    {clean(def.term)}:{' '}
                  </dt>
                  <dd className="hm-ink-body inline text-[#1E3A8A]">
                    <NotesMathText text={clean(def.meaning)} highlight={{ maxHighlights: 3 }} />
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        )}

        {/* Formulas — sky-blue hand-boxed cards with red star & KaTeX display math */}
        {section.formulas && section.formulas.length > 0 && (
          <div className="hm-avoid-break mt-5 space-y-2">
            <p className="hm-hand hm-keep-with-next flex items-center gap-1.5 text-[13.5px] font-bold text-[#0369A1]">
              <HandStarMark color="#DC2626" fill="#FEF08A" />
              <span>प्रमुख सूत्र एवं समीकरण</span>
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {section.formulas.map((f, i) => (
                <div
                  key={i}
                  className="hm-card hm-formula-card rounded-lg border-[1.5px] border-[#38BDF8] bg-[#F0F9FF] px-3.5 py-2.5"
                >
                  {f.name && (
                    <p className="hm-hand text-[12.5px] font-bold text-[#0369A1]">
                      {clean(f.name)}
                    </p>
                  )}
                  <div className="hm-body hm-ink-strong mt-1 break-words text-[15px] font-bold leading-[1.6] text-[#0F172A] tabular-nums">
                    <NotesMathText text={clean(f.formula)} displayFormula />
                  </div>
                  {f.note && (
                    <p className="hm-body hm-ink-muted mt-1 whitespace-pre-line text-[12.5px] leading-[1.55] text-[#334155]">
                      <NotesMathText text={clean(f.note)} />
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tables — pastel header ruled notebook tables */}
        {section.tables &&
          section.tables.length > 0 &&
          section.tables.map((table, ti) => (
            <HandmadeTable
              key={ti}
              table={table}
              theme={theme}
              sanitize={clean}
            />
          ))}

        {/* Q&A Pairs — purple Q / green A hand badges with step-by-step math support */}
        {section.questions && section.questions.length > 0 && (
          <div className="hm-card hm-qa-box mt-5 rounded-lg border-[1.4px] border-dashed border-disha-purple-light bg-[#FAF5FF] px-4 py-3">
            <p className="hm-hand hm-keep-with-next mb-2.5 text-[13.5px] font-bold text-[#6D28D9]">
              {isPrint ? 'महत्वपूर्ण प्रश्नोत्तर' : 'वीडियो के महत्वपूर्ण प्रश्नोत्तर एवं हल'}
            </p>
            <div className="space-y-3 divide-y divide-dashed divide-[#DDD6FE]">
              {section.questions.map((qa, i) => (
                <div key={i} className="space-y-1.5 pt-2.5 first:pt-0">
                  <p className={`hm-body hm-ink-strong flex items-start gap-2 font-bold text-[#0F172A] ${scale.sub}`}>
                    <span className="hm-hand mt-[2px] inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#EDE9FE] text-xs font-bold text-[#6D28D9]">
                      Q
                    </span>
                    <span className="min-w-0 flex-1 break-words">
                      <NotesMathText text={clean(qa.question)} />
                    </span>
                  </p>
                  <div className={`hm-body hm-ink-body flex items-start gap-2 text-[#1E3A8A] ${scale.sub}`}>
                    <span className="hm-hand mt-[2px] inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#DCFCE7] text-xs font-bold text-[#15803D]">
                      A
                    </span>
                    <div className="min-w-0 flex-1 break-words">
                      <StructuredExplanation
                        text={clean(qa.answer)}
                        compact
                        highlight={{ maxHighlights: 3 }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* याद रखो — realistic pale-yellow pasted sticky note with tape */}
        {section.yaadRakho && section.yaadRakho.length > 0 && (
          <HandmadeStickyBox
            tone="yellow"
            title="याद रखो (Must Remember)"
            icon={<HandStarMark color="#DC2626" fill="#FEF08A" />}
            tilted
          >
            <ul className="space-y-1.5">
              {section.yaadRakho.map((tip, i) => (
                <li
                  key={i}
                  className={`hm-body flex items-start gap-2 font-medium text-[#713F12] ${scale.sub}`}
                >
                  <span aria-hidden className="mt-[2px] shrink-0 font-bold text-[#DC2626]">
                    ★
                  </span>
                  <span className="min-w-0 flex-1 break-words">
                    <NotesMathText text={clean(tip)} highlight={{ maxHighlights: 3 }} />
                  </span>
                </li>
              ))}
            </ul>
          </HandmadeStickyBox>
        )}

        {/* एग्जाम टिप — red-pen IMP alert box */}
        {section.examTip && (
          <HandmadeStickyBox
            tone="rose"
            title="IMP · एग्जाम टिप"
            icon={<Lightbulb className="h-4 w-4 shrink-0 text-[#DC2626]" aria-hidden />}
          >
            <p className={`hm-body font-medium text-[#7F1D1D] ${scale.sub}`}>
              <NotesMathText text={clean(section.examTip)} highlight={{ maxHighlights: 3 }} />
            </p>
          </HandmadeStickyBox>
        )}
      </section>
    </>
  )
}

/**
 * Unified student handmade notebook document rendered identically on screen
 * (Digital Notes, WITH timestamps) and on A4 PDF (Print Notes, ZERO timestamps).
 */
function HandmadeNotebookDocument({
  data,
  createdAt,
  mode,
  scaleKey = 'md',
  answerMode = 'key-at-end',
  onSelectSection,
  onOpenVideo,
}: {
  data: NotesData
  createdAt?: string
  mode: 'digital' | 'print'
  scaleKey?: ReadingScale
  answerMode?: NotesPrintOptions['answerMode']
  onSelectSection?: (targetId: string) => void
  onOpenVideo?: (sec: number) => void
}) {
  const isPrint = mode === 'print'
  const clean = React.useCallback(
    (s: string) => (isPrint ? stripVideoReferences(s, data.channel) : s),
    [isPrint, data.channel],
  )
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

  const dateSource = createdAt || data.createdAt || ''
  const dateLabel = dateSource ? formatDate(dateSource, 'hi') : ''
  const displayTitle = isPrint ? cleanPrintTitle(data.title, data.channel) : data.title
  const examLabel = inferExamLabel(displayTitle)
  const langLabel =
    data.language === 'hi' ? 'हिंदी' : data.language === 'en' ? 'English' : 'Hinglish'
  const mcqFirst = isMcqHeavyNotes(data)
  const letters = ['A', 'B', 'C', 'D']

  const mcqSection =
    data.mcqs.length > 0 ? (
      <>
        {isPrint && (
          <div className="hm-page-divider" aria-hidden>
            अभ्यास प्रश्न
          </div>
        )}
        <section
          id={isPrint ? 'note-print-mcqs' : 'note-sec-mcqs'}
          className={isPrint ? 'hm-topic-page scroll-mt-24' : 'scroll-mt-24 pt-7'}
        >
          <div className="hm-keep-with-next">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5">
                <HandCircleBadge value="Q" color="#6D28D9" fill="#EDE9FE" />
                <div>
                  <h2 className={`hm-hand font-bold text-[#6D28D9] ${scale.heading}`}>
                    {mcqFirst ? 'सभी अभ्यास प्रश्न व हल' : 'अभ्यास प्रश्न (Practice MCQs)'}
                  </h2>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="hm-hand rounded-full border border-[#C4B5FD] bg-[#F5F3FF] px-2.5 py-0.5 text-[12px] font-bold text-[#5B21B6] tabular-nums">
                  {data.mcqs.length} प्रश्न
                  {isPrint && answerMode === 'key-at-end' ? ' · उत्तर अंत में' : ''}
                </span>
                {!isPrint && (
                  <button
                    type="button"
                    onClick={toggleHideAll}
                    className={`inline-flex min-h-[32px] items-center gap-1 rounded-full border px-2.5 text-[11.5px] font-bold transition-colors cursor-pointer ${
                      hideAnswers
                        ? 'border-[#6D28D9] bg-[#EDE9FE] text-[#4C1D95]'
                        : 'border-[#CBD5E1] bg-[#FFFFFF] text-[#334155] hover:border-[#6D28D9]'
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
                )}
              </div>
            </div>
            <HandUnderlineSvg color="#7C3AED" className="mt-1" />
          </div>

          <div className="mt-4 space-y-3.5">
            {data.mcqs.map((mcq, i) => {
              const showAnswer = isPrint
                ? answerMode === 'inline'
                : !hideAnswers || Boolean(revealedSet[i])

              return (
                <div
                  key={i}
                  className="hm-card hm-mcq-card rounded-lg border-[1.2px] border-dashed border-[#CBD5E1] bg-[#FFFFFF] px-3.5 py-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className={`hm-body hm-ink-strong min-w-0 flex-1 font-bold text-[#0F172A] ${scale.sub}`}>
                      <span className="hm-hand mr-1.5 font-bold text-[#6D28D9] tabular-nums">
                        प्रश्न {i + 1}.
                      </span>
                      <NotesMathText text={clean(mcq.question)} />
                    </p>
                    {!isPrint && (
                      <DigitalTimestampPill
                        videoId={data.videoId}
                        sec={mcq.timestamp}
                        onOpenVideo={onOpenVideo}
                      />
                    )}
                  </div>

                  <ol className="mt-2.5 space-y-1.5 pl-1">
                    {mcq.options.map((opt, oi) => {
                      const isCorrect = showAnswer && oi === mcq.correctIndex
                      return (
                        <li
                          key={oi}
                          className={`hm-body flex items-start gap-2 rounded-md px-2 py-1 ${scale.sub} ${
                            isCorrect
                              ? 'hm-mcq-opt-correct bg-[#DCFCE7] font-bold text-[#14532D]'
                              : 'hm-ink-body text-[#1E3A8A]'
                          }`}
                        >
                          <span className="hm-omr" aria-hidden />
                          <span className="hm-ink-strong shrink-0 font-bold text-[#0F172A]">
                            {letters[oi] || oi + 1}.
                          </span>
                          <span className="min-w-0 flex-1 break-words">
                            <NotesMathText text={clean(opt)} />
                          </span>
                        </li>
                      )
                    })}
                  </ol>

                  {showAnswer ? (
                    <div className="hm-mcq-answer-box mt-2.5 space-y-1.5 rounded-md border-l-[3px] border-[#15803D] bg-[#F0FDF4] px-3 py-2">
                      <p className="hm-body flex items-start gap-1.5 text-[13px] font-bold text-[#15803D]">
                        <CheckCircle2 className="mt-[3px] h-3.5 w-3.5 shrink-0" aria-hidden />
                        <span>
                          उत्तर: {letters[mcq.correctIndex] || mcq.correctIndex + 1}.{' '}
                          <NotesMathText text={clean(mcq.options[mcq.correctIndex])} />
                        </span>
                      </p>
                      {mcq.explanation && (
                        <div className="hm-body hm-ink-body text-[12.5px] leading-[1.6] text-[#1E3A8A]">
                          <span className="mb-0.5 inline-block font-bold text-[#15803D]">व्याख्या / हल:</span>
                          <StructuredExplanation
                            text={clean(mcq.explanation)}
                            compact
                            highlight={{ maxHighlights: 2 }}
                          />
                        </div>
                      )}
                    </div>
                  ) : !isPrint ? (
                    <button
                      type="button"
                      onClick={() => toggleReveal(i)}
                      className="mt-2.5 inline-flex min-h-[36px] items-center gap-1 rounded-full border border-[#93C5FD] bg-[#EFF6FF] px-3 text-[12px] font-bold text-[#1D4ED8] hover:bg-[#DBEAFE] cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden />
                      <span>उत्तर देखें</span>
                    </button>
                  ) : null}
                </div>
              )
            })}
          </div>

          {/* Print-only Answer Key Box at end */}
          {isPrint && answerMode === 'key-at-end' && (
            <div
              id="note-print-answer-key"
              className="hm-card mt-5 rounded-lg border-[1.6px] border-[#15803D] bg-[#F0FDF4] px-4 py-3"
            >
              <h3 className="hm-hand hm-keep-with-next mb-2.5 text-[14px] font-bold text-[#15803D]">
                ✓ उत्तर कुंजी व हल (Answer Key)
              </h3>
              <div className="flex flex-wrap gap-1.5 border-b border-dashed border-[#86EFAC] pb-2.5">
                {data.mcqs.map((mcq, i) => (
                  <span
                    key={i}
                    className="hm-body inline-flex items-center gap-1 rounded border border-[#22C55E] bg-[#FFFFFF] px-2 py-0.5 text-[11.5px] font-bold text-[#14532D] tabular-nums"
                  >
                    <span className="text-[#64748B]">{i + 1}.</span>
                    <span>{letters[mcq.correctIndex] || mcq.correctIndex + 1}</span>
                  </span>
                ))}
              </div>
              <div className="mt-2.5 space-y-2">
                {data.mcqs.map((mcq, i) => (
                  <div key={i} className="hm-body text-[12px] leading-[1.58] text-[#1E3A8A]">
                    <p>
                      <span className="mr-1 font-bold text-[#15803D] tabular-nums">{i + 1}.</span>
                      <span className="font-bold text-[#0F172A]">
                        {letters[mcq.correctIndex] || mcq.correctIndex + 1}.{' '}
                        <NotesMathText text={clean(mcq.options[mcq.correctIndex])} />
                      </span>
                    </p>
                    {mcq.explanation && (
                      <div className="ml-4 mt-0.5">
                        <StructuredExplanation text={clean(mcq.explanation)} compact />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </>
    ) : null

  const quickRevisionSection =
    data.summary.length > 0 ? (
      <>
        {isPrint && (
          <div className="hm-page-divider" aria-hidden>
            Quick Revision
          </div>
        )}
        <section
          id={isPrint ? 'note-print-revision' : 'note-sec-summary'}
          className={isPrint ? 'hm-topic-page scroll-mt-24' : 'scroll-mt-24 pt-7'}
        >
          <HandmadeStickyBox
            tone="mint"
            title="Quick Revision · त्वरित दोहराव (परीक्षा से पहले ज़रूर पढ़ें)"
            icon={<Check className="h-4 w-4 stroke-[3] text-[#15803D]" aria-hidden />}
          >
            <ul className="space-y-2">
              {data.summary.map((line, i) => (
                <li
                  key={i}
                  className={`hm-body flex items-start gap-2.5 font-medium text-[#14532D] ${scale.sub}`}
                >
                  <span className="hm-check" aria-hidden />
                  <span className="min-w-0 flex-1 break-words">
                    <NotesMathText text={clean(line)} highlight={{ maxHighlights: 3 }} />
                  </span>
                </li>
              ))}
            </ul>
          </HandmadeStickyBox>
        </section>
      </>
    ) : null

  const topicBlocks = data.sections.map((section, i) => (
    <HandmadeSectionBlock
      key={i}
      section={section}
      videoId={data.videoId}
      index={i}
      mode={mode}
      scale={scale}
      channel={data.channel}
      onOpenVideo={onOpenVideo}
    />
  ))

  return (
    <div className="hm-paper-body py-6 pl-[44px] pr-4 sm:py-8 sm:pl-[68px] sm:pr-8 print:py-2 print:pl-[14mm] print:pr-[3mm]">
      {/* Authentic Topper Register Cover Header */}
      <header className="hm-cover-header pb-4">
        <div className="flex flex-wrap items-start justify-between gap-2 pb-2.5 border-b border-dashed border-[#93C5FD]">
          <div className="flex flex-wrap items-center gap-2">
            {dateLabel && (
              <span className="hm-hand rounded border border-[#FCA5A5] bg-[#FEF2F2] px-2 py-0.5 text-[12px] font-bold text-[#DC2626] tabular-nums">
                दिनांक: {dateLabel}
              </span>
            )}
            <span className="hm-hand text-[12px] font-bold text-[#64748B]">
              DishaPYQ · हस्तलिखित नोट्स
            </span>
          </div>
          <div className="hm-hand rounded-md border-[1.4px] border-[#93C5FD] bg-[#EFF6FF] px-2.5 py-0.5 text-[12px] font-bold text-[#1D4ED8] tabular-nums">
            {examLabel} · {langLabel} · {data.sections.length} विषय
          </div>
        </div>

        {/* Centered Title with thick Yellow Highlighter Swash + Hand-drawn Double Underline */}
        <div className="mt-4 text-center">
          <h1 className={`hm-hand hm-ink-strong mx-auto max-w-[96%] font-bold text-[#0F172A] ${scale.h1}`}>
            <span className="hm-title-swash">{displayTitle}</span>
          </h1>
          <HandUnderlineSvg color="#DC2626" double className="mx-auto mt-1.5 max-w-[78%]" />
        </div>

        {/* Overview pasted note */}
        {data.overview && (
          <HandmadeStickyBox
            tone="blue"
            title="एक झलक (सार)"
            icon={<HandStarMark color="#1D4ED8" fill="#BAE6FD" />}
          >
            <p className={`hm-body hm-ink-body text-[#1E3A8A] ${scale.sub}`}>
              <NotesMathText text={clean(data.overview)} highlight={{ maxHighlights: 4 }} />
            </p>
          </HandmadeStickyBox>
        )}
      </header>

      {/* Notebook Index ("एक नज़र में / विषय सूची") */}
      {(data.sections.length > 0 || data.mcqs.length > 0 || data.summary.length > 0) && (
        <nav
          aria-label="विषय सूची"
          className="hm-card hm-index-box mt-5 rounded-lg border-[1.4px] border-[#93C5FD] bg-[#F8FAFC] px-4 py-3"
        >
          <div className="hm-keep-with-next mb-2 flex items-baseline justify-between border-b-[1.5px] border-dashed border-[#93C5FD] pb-1.5">
            <h2 className="hm-hand text-[15px] font-bold text-[#1D4ED8]">
              एक नज़र में (विषय सूची)
            </h2>
            <span className="hm-eyebrow hm-hand text-xs font-bold uppercase text-[#DC2626]">
              INDEX
            </span>
          </div>
          <ol className="space-y-1.5 pl-0">
            {data.sections.map((sec, idx) => {
              const t = getTopicPenTheme(idx)
              const href = isPrint ? `#note-print-sec-${idx}` : `#note-sec-${idx}`
              return (
                <li key={idx} className="flex items-center justify-between gap-2 py-0.5">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <HandCircleBadge
                      value={String(idx + 1).padStart(2, '0')}
                      color={t.inkHex}
                      fill={t.badgeBg}
                      size="sm"
                    />
                    {isPrint ? (
                      <a
                        href={href}
                        className="hm-toc-link hm-hand min-w-0 truncate text-[13.5px] font-bold"
                        style={{ color: '#0F172A' }}
                      >
                        {clean(sec.heading)}
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSelectSection?.(`note-sec-${idx}`)}
                        className="hm-toc-link hm-hand min-w-0 truncate text-left text-[13.5px] font-bold cursor-pointer"
                        style={{ color: '#0F172A' }}
                      >
                        {clean(sec.heading)}
                      </button>
                    )}
                    <span
                      aria-hidden
                      className="hidden sm:block min-w-[12px] flex-1 border-b border-dotted border-[#94A3B8]"
                    />
                  </div>
                  {!isPrint && (
                    <DigitalTimestampPill
                      videoId={data.videoId}
                      sec={sec.startTime}
                      onOpenVideo={onOpenVideo}
                    />
                  )}
                </li>
              )
            })}
            {data.mcqs.length > 0 && (
              <li className="flex items-center gap-2 border-t border-dashed border-[#CBD5E1] pt-1.5">
                <HandCircleBadge value="Q" color="#6D28D9" fill="#EDE9FE" size="sm" />
                {isPrint ? (
                  <a
                    href="#note-print-mcqs"
                    className="hm-toc-link hm-hand min-w-0 font-bold text-[#6D28D9] text-[13.5px]"
                  >
                    अभ्यास प्रश्न
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSelectSection?.('note-sec-mcqs')}
                    className="hm-toc-link hm-hand min-w-0 font-bold text-[#6D28D9] text-[13.5px] cursor-pointer"
                  >
                    अभ्यास प्रश्न
                  </button>
                )}
                <span aria-hidden className="min-w-[12px] flex-1 border-b border-dotted border-[#CBD5E1]" />
                <span className="hm-hand shrink-0 text-[12px] font-bold text-[#64748B] tabular-nums">
                  {data.mcqs.length} प्रश्न
                </span>
              </li>
            )}
            {data.summary.length > 0 && (
              <li className="flex items-center gap-2 pt-0.5">
                <HandCircleBadge value="✓" color="#15803D" fill="#DCFCE7" size="sm" />
                {isPrint ? (
                  <a
                    href="#note-print-revision"
                    className="hm-toc-link hm-hand min-w-0 font-bold text-[#15803D] text-[13.5px]"
                  >
                    Quick Revision
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSelectSection?.('note-sec-summary')}
                    className="hm-toc-link hm-hand min-w-0 font-bold text-[#15803D] text-[13.5px] cursor-pointer"
                  >
                    Quick Revision
                  </button>
                )}
                <span aria-hidden className="min-w-[12px] flex-1 border-b border-dotted border-[#CBD5E1]" />
                <span className="hm-hand shrink-0 text-[12px] font-bold text-[#64748B] tabular-nums">
                  {data.summary.length} बिंदु
                </span>
              </li>
            )}
          </ol>
        </nav>
      )}

      {/* Main Content Flow */}
      <div className={isPrint ? 'mt-3' : 'mt-2 space-y-6'}>
        {mcqFirst ? mcqSection : topicBlocks}
        {mcqFirst ? topicBlocks : mcqSection}
        {quickRevisionSection}
      </div>

      {/* Inline Sheet Footer */}
      <footer className="hm-footer-inline mt-9 border-t border-dashed border-[#93C5FD] pt-3 text-center">
        <p className="hm-hand text-[12px] font-bold text-[#64748B]">
          DishaPYQ · dishapyq.online · {isPrint ? 'Study Notes' : 'हस्तलिखित डिजिटल नोट्स'}
        </p>
      </footer>
    </div>
  )
}

const FONT_LOAD_SPECS: ReadonlyArray<readonly [string, string]> = [
  ['400 12pt "Kalam"', 'कखगपृष्ठ'],
  ['400 12pt "Kalam"', 'AB12'],
  ['700 12pt "Kalam"', 'कखगपृष्ठ'],
  ['700 12pt "Kalam"', 'AB12'],
  ['400 16px "IBM Plex Sans Devanagari"', 'कखगघचछजझतथदधनपफबभमयरलवशषसह'],
  ['500 9pt "IBM Plex Sans Devanagari"', 'पृष्ठ / 12'],
  ['600 16px "IBM Plex Sans Devanagari"', 'राजस्थान एकीकरण परिभाषाएँ'],
  ['700 18px "IBM Plex Sans Devanagari"', 'महत्वपूर्ण परीक्षा नोट्स'],
  ['600 8pt "IBM Plex Sans"', 'DishaPYQ · Study Notes'],
]

export async function waitForPrintFonts(timeoutMs = 2500): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document) || !document.fonts) return
  try {
    const loaders: Promise<unknown>[] = []
    if (typeof document.fonts.load === 'function') {
      for (const [font, sample] of FONT_LOAD_SPECS) {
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
  const jobTitle = cleanPrintTitle(record.data.title || 'Disha Study Notes', record.data.channel)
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

/**
 * Digital Notes on-screen view — White A4 Student Handmade Notebook with
 * interactive timestamps ONLY here, font mode switcher, ruled/plain switch,
 * A-/A/A+ scale stepper, and quick-jump topic chips.
 */
const FEEDBACK_REASONS_KEY = 'disha_video_notes_fb_reasons_v1'
const FEEDBACK_REASON_OPTIONS = [
  'गलत तथ्य',
  'अधूरे नोट्स',
  'व्याख्या कमज़ोर',
  'कम MCQ',
  'गलत टाइमस्टैम्प',
  'गणित/फ़ॉर्मूला',
] as const

export function NotesView({
  record,
  onBack,
  onPractice,
  onPrint,
  onRegenerate,
}: {
  record: NoteRecord
  onBack: () => void
  onPractice: () => void
  onPrint: () => void
  onRegenerate?: () => void
}) {
  const data: NotesData = record.data
  const [videoAt, setVideoAt] = React.useState<number | null>(null)
  const [scaleKey, setScaleKey] = React.useState<ReadingScale>(() =>
    readLocal(DIGITAL_SCALE_KEY, SCALE_ORDER, 'md'),
  )
  const [fontMode, setFontMode] = React.useState<NotesFontMode>(() =>
    readLocal(DIGITAL_FONT_KEY, FONT_CYCLE, 'hybrid'),
  )
  const [paperMode, setPaperMode] = React.useState<NotesPaperMode>(() =>
    readLocal(DIGITAL_PAPER_KEY, ['ruled', 'plain'] as const, 'ruled'),
  )
  const [paperTheme, setPaperTheme] = React.useState<NotesPaperTheme>(() =>
    readLocal(DIGITAL_THEME_KEY, PAPER_THEME_ORDER, 'white'),
  )
  const [readProgress, setReadProgress] = React.useState(0)
  const [activeNavId, setActiveNavId] = React.useState<string>(() =>
    data.sections.length > 0
      ? 'note-sec-0'
      : data.mcqs.length > 0
        ? 'note-sec-mcqs'
        : 'note-sec-summary',
  )
  const [showSearch, setShowSearch] = React.useState(false)
  const [inNoteQuery, setInNoteQuery] = React.useState('')
  const chipRailRef = React.useRef<HTMLDivElement | null>(null)
  const [feedback, setFeedback] = React.useState<AIFeedbackRating | null>(() =>
    getAIFeedback('video_notes', record.id),
  )
  const [selectedReasons, setSelectedReasons] = React.useState<string[]>(() => {
    if (typeof localStorage === 'undefined') return []
    try {
      const map = JSON.parse(localStorage.getItem(FEEDBACK_REASONS_KEY) || '{}') as Record<string, string[]>
      return Array.isArray(map[record.id]) ? map[record.id] : []
    } catch {
      return []
    }
  })

  React.useEffect(() => {
    setFeedback(getAIFeedback('video_notes', record.id))
    setShowSearch(false)
    setInNoteQuery('')
  }, [record.id])

  React.useEffect(() => {
    void waitForPrintFonts(2500)
  }, [])

  React.useEffect(() => {
    let rafId: number | null = null
    const onScroll = () => {
      if (rafId !== null) return
      rafId = window.requestAnimationFrame(() => {
        rafId = null
        const doc = document.documentElement
        const scrollable = Math.max(1, doc.scrollHeight - window.innerHeight)
        const pct = Math.min(100, Math.max(0, (window.scrollY / scrollable) * 100))
        setReadProgress(pct)
      })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (rafId !== null) window.cancelAnimationFrame(rafId)
    }
  }, [])

  // Auto-highlight active topic chip as student scrolls through long notes
  React.useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return
    const ids = [
      ...data.sections.map((_, idx) => `note-sec-${idx}`),
      ...(data.mcqs.length > 0 ? ['note-sec-mcqs'] : []),
      ...(data.summary.length > 0 ? ['note-sec-summary'] : []),
    ]
    const elements = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => Boolean(el))
    if (elements.length === 0) return

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
        if (visible[0]?.target?.id) {
          setActiveNavId(visible[0].target.id)
        }
      },
      { rootMargin: '-18% 0px -65% 0px', threshold: [0, 0.1] },
    )
    for (const el of elements) observer.observe(el)
    return () => observer.disconnect()
  }, [record.id, data.sections.length, data.mcqs.length, data.summary.length])

  // Keep the active topic chip gently scrolled into view horizontally
  React.useEffect(() => {
    const rail = chipRailRef.current
    if (!rail) return
    const activeBtn = rail.querySelector(`[data-chip-id="${activeNavId}"]`) as HTMLElement | null
    if (!activeBtn) return
    const targetLeft = activeBtn.offsetLeft - rail.clientWidth / 2 + activeBtn.offsetWidth / 2
    if (typeof rail.scrollTo === 'function') {
      rail.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' })
    }
  }, [activeNavId])

  const inNoteMatches = React.useMemo(() => {
    const q = inNoteQuery.trim().toLowerCase()
    if (q.length < 2) return []
    const hits: Array<{ id: string; label: string; snippet: string }> = []
    data.sections.forEach((sec, idx) => {
      const secId = `note-sec-${idx}`
      const haystack: string[] = [
        sec.heading,
        ...sec.points,
        ...(sec.definitions || []).map((d) => `${d.term}: ${d.meaning}`),
        ...(sec.formulas || []).map((f) => `${f.name || ''} ${f.formula} ${f.note || ''}`),
        ...(sec.questions || []).map((qa) => `${qa.question} ${qa.answer}`),
        ...(sec.yaadRakho || []),
        sec.examTip || '',
      ]
      const found = haystack.find((s) => s.toLowerCase().includes(q))
      if (found) {
        hits.push({
          id: secId,
          label: `${String(idx + 1).padStart(2, '0')} · ${sec.heading}`,
          snippet: found.length > 90 ? `${found.slice(0, 88)}…` : found,
        })
      }
    })
    const mcqMatch = data.mcqs.find(
      (m) =>
        m.question.toLowerCase().includes(q) ||
        m.explanation.toLowerCase().includes(q) ||
        m.options.some((o) => o.toLowerCase().includes(q)),
    )
    if (mcqMatch) {
      hits.push({
        id: 'note-sec-mcqs',
        label: 'अभ्यास प्रश्न (MCQs)',
        snippet: mcqMatch.question.length > 90 ? `${mcqMatch.question.slice(0, 88)}…` : mcqMatch.question,
      })
    }
    const sumMatch = data.summary.find((s) => s.toLowerCase().includes(q))
    if (sumMatch) {
      hits.push({
        id: 'note-sec-summary',
        label: 'Quick Revision',
        snippet: sumMatch.length > 90 ? `${sumMatch.slice(0, 88)}…` : sumMatch,
      })
    }
    return hits
  }, [inNoteQuery, data])

  const toggleFeedbackReason = (reason: string) => {
    triggerHaptic('light')
    setSelectedReasons((prev) => {
      const next = prev.includes(reason) ? prev.filter((r) => r !== reason) : [...prev, reason]
      if (typeof localStorage !== 'undefined') {
        try {
          const map = JSON.parse(localStorage.getItem(FEEDBACK_REASONS_KEY) || '{}') as Record<string, string[]>
          map[record.id] = next
          localStorage.setItem(FEEDBACK_REASONS_KEY, JSON.stringify(map))
        } catch {
          /* ignore */
        }
      }
      return next
    })
    showAppToast('धन्यवाद! आपका कारण सेव हो गया।', 'info', 'Feedback Saved')
  }

  const cycleScale = (dir: -1 | 1) => {
    triggerHaptic('light')
    setScaleKey((prev) => {
      const idx = SCALE_ORDER.indexOf(prev)
      const next = SCALE_ORDER[Math.min(SCALE_ORDER.length - 1, Math.max(0, idx + dir))]
      writeLocal(DIGITAL_SCALE_KEY, next)
      return next
    })
  }

  const cycleFont = () => {
    triggerHaptic('light')
    setFontMode((prev) => {
      const next = FONT_CYCLE[(FONT_CYCLE.indexOf(prev) + 1) % FONT_CYCLE.length]
      writeLocal(DIGITAL_FONT_KEY, next)
      return next
    })
  }

  const togglePaper = () => {
    triggerHaptic('light')
    setPaperMode((prev) => {
      const next = prev === 'ruled' ? 'plain' : 'ruled'
      writeLocal(DIGITAL_PAPER_KEY, next)
      return next
    })
  }

  const selectPaperTheme = (next: NotesPaperTheme) => {
    triggerHaptic('light')
    setPaperTheme(next)
    writeLocal(DIGITAL_THEME_KEY, next)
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

  const jumpChips: Array<{ id: string; label: string }> = [
    ...data.sections.map((sec, idx) => ({
      id: `note-sec-${idx}`,
      label: `${String(idx + 1).padStart(2, '0')} · ${sec.heading}`,
    })),
    ...(data.mcqs.length > 0 ? [{ id: 'note-sec-mcqs', label: `MCQs (${data.mcqs.length})` }] : []),
    ...(data.summary.length > 0 ? [{ id: 'note-sec-summary', label: 'दोहराव' }] : []),
  ]

  const metaLine = [
    data.channel,
    data.durationSec ? formatDuration(data.durationSec, 'hi') : '',
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <div className="mx-auto w-full max-w-[820px] space-y-3 pb-8">
      {/* Compact Sticky App Toolbar (theme-aware outside the white notebook sheet) */}
      <div className="sticky top-0 z-20 -mx-3.5 sm:mx-0 border-b border-slate-200/80 bg-white/95 backdrop-blur-md dark:border-white/10 dark:bg-ink-900/95">
        <div className="flex min-h-[52px] items-center justify-between gap-2 px-3 sm:px-2 py-1">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-700 transition-colors hover:bg-slate-100 active:scale-95 cursor-pointer dark:text-slate-200 dark:hover:bg-white/10"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13.5px] font-bold text-slate-900 dark:text-white">
                {data.title}
              </p>
              <p className="truncate text-xs font-medium text-slate-500 dark:text-slate-400">
                Handmade Digital Notes{metaLine ? ` · ${metaLine}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic('light')
              setShowSearch((prev) => !prev)
            }}
            aria-expanded={showSearch}
            aria-label="नोट्स में खोजें"
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-colors cursor-pointer ${
              showSearch
                ? 'border-disha-purple bg-disha-purple text-white'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-white dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-200'
            }`}
          >
            {showSearch ? <X className="h-4 w-4" /> : <Search className="h-4 w-4" />}
          </button>

          <div
            role="group"
            aria-label="Reading font size"
            className="flex shrink-0 items-center rounded-full border border-slate-200 bg-slate-50 p-0.5 dark:border-white/15 dark:bg-white/[0.06]"
          >
            <button
              type="button"
              onClick={() => cycleScale(-1)}
              disabled={scaleKey === 'sm'}
              aria-label="Decrease font size"
              className="flex h-9 w-9 items-center justify-center rounded-full text-[12px] font-bold text-slate-700 hover:bg-white disabled:opacity-35 cursor-pointer dark:text-slate-200 dark:hover:bg-white/10"
            >
              A−
            </button>
            <span className="min-w-[20px] text-center text-xs font-bold text-blue-700 dark:text-sky-300">
              {READING_SCALE_CONFIG[scaleKey].label}
            </span>
            <button
              type="button"
              onClick={() => cycleScale(1)}
              disabled={scaleKey === 'lg'}
              aria-label="Increase font size"
              className="flex h-9 w-9 items-center justify-center rounded-full text-[12px] font-bold text-slate-700 hover:bg-white disabled:opacity-35 cursor-pointer dark:text-slate-200 dark:hover:bg-white/10"
            >
              A+
            </button>
          </div>
        </div>
        {showSearch && (
          <div className="border-t border-slate-200/70 bg-slate-50/95 px-3 py-2 dark:border-white/10 dark:bg-ink-900">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={inNoteQuery}
                onChange={(e) => setInNoteQuery(e.target.value)}
                placeholder="नोट्स में शब्द, सूत्र, तारीख या प्रश्न खोजें…"
                autoFocus
                className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-white pl-9 pr-9 text-xs sm:text-sm text-slate-900 outline-none focus:border-disha-purple dark:border-white/15 dark:bg-ink-800 dark:text-white"
              />
              {inNoteQuery && (
                <button
                  type="button"
                  onClick={() => setInNoteQuery('')}
                  aria-label="खोज साफ़ करें"
                  className="absolute right-1 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            {inNoteQuery.trim().length >= 2 && (
              <div className="mt-2 max-h-52 space-y-1 overflow-y-auto">
                {inNoteMatches.length === 0 ? (
                  <p className="px-1 py-1.5 text-xs text-slate-500 dark:text-slate-400">
                    “{inNoteQuery}” से कोई परिणाम नहीं मिला।
                  </p>
                ) : (
                  inNoteMatches.map((hit) => (
                    <button
                      key={hit.id}
                      type="button"
                      onClick={() => {
                        scrollToTarget(hit.id)
                        setShowSearch(false)
                      }}
                      className="w-full rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-left hover:border-disha-purple/50 cursor-pointer dark:border-white/10 dark:bg-ink-800"
                    >
                      <p className="text-xs font-bold text-disha-purple-deep dark:text-disha-purple-light">
                        {hit.label}
                      </p>
                      <p className="mt-0.5 truncate text-[11.5px] text-slate-600 dark:text-slate-300">
                        {hit.snippet}
                      </p>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        )}
        <div aria-hidden className="h-[2px] w-full bg-transparent">
          <div
            className="h-full bg-gradient-to-r from-[#1D4ED8] via-[#7C3AED] to-[#DC2626] transition-[width] duration-150 ease-out"
            style={{ width: `${readProgress}%` }}
          />
        </div>
      </div>

      {/* Action & Notebook Controls Row (theme-aware) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onPractice}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-3.5 text-[12.5px] font-bold text-white shadow-sm hover:bg-[#1E40AF] active:scale-95 cursor-pointer"
          >
            <Play className="h-3.5 w-3.5 fill-current" aria-hidden />
            <span>MCQ Practice</span>
            {data.mcqs.length > 0 && (
              <span className="rounded bg-white/20 px-1.5 py-0.5 text-xs tabular-nums">
                {data.mcqs.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={onPrint}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-[12.5px] font-bold text-slate-800 hover:bg-slate-50 active:scale-95 cursor-pointer dark:border-white/15 dark:bg-white/[0.08] dark:text-white dark:hover:bg-white/[0.12]"
          >
            <FileDown className="h-4 w-4 text-[#DC2626] dark:text-rose-400" aria-hidden />
            <span>PDF / Print</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={cycleFont}
            className="min-h-[38px] rounded-full border border-slate-200 bg-white px-3 text-[11.5px] font-semibold text-slate-700 hover:border-blue-400 cursor-pointer dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-200"
          >
            {FONT_LABEL[fontMode]}
          </button>
          <button
            type="button"
            onClick={togglePaper}
            className="min-h-[38px] rounded-full border border-slate-200 bg-white px-3 text-[11.5px] font-semibold text-slate-700 hover:border-rose-300 cursor-pointer dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-200"
          >
            {paperMode === 'ruled' ? 'Ruled Copy' : 'Plain A4'}
          </button>
          <div
            role="group"
            aria-label="रीडिंग पेपर थीम"
            className="flex items-center gap-0.5 rounded-full border border-slate-200 bg-slate-100 p-0.5 dark:border-white/15 dark:bg-white/[0.06]"
          >
            {(
              [
                { id: 'white', label: 'सफ़ेद', icon: Sun },
                { id: 'sepia', label: 'सेपिया', icon: BookOpen },
                { id: 'dark', label: 'डार्क', icon: Moon },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon
              const active = paperTheme === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => selectPaperTheme(opt.id)}
                  aria-pressed={active}
                  title={`${opt.label} पेपर मोड`}
                  className={`inline-flex min-h-[34px] items-center gap-1 rounded-full px-2.5 text-[11px] font-bold transition-colors cursor-pointer ${
                    active
                      ? opt.id === 'sepia'
                        ? 'bg-[#FBF3E4] text-[#5C3D2E] shadow-2xs ring-1 ring-[#C9A66B]'
                        : opt.id === 'dark'
                          ? 'bg-[#1E293B] text-[#F1F5F9] shadow-2xs ring-1 ring-sky-400/50'
                          : 'bg-white text-slate-900 shadow-2xs ring-1 ring-slate-300'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  <span>{opt.label}</span>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Sticky Scroll-Synced Horizontal Topic Quick-Jump Chips */}
      {jumpChips.length > 1 && (
        <div
          ref={chipRailRef}
          className="sticky top-[54px] z-10 -mx-3.5 sm:mx-0 overflow-x-auto no-scrollbar bg-[var(--disha-bg-canvas)]/92 px-3.5 py-1.5 backdrop-blur-sm dark:bg-ink-900/92 sm:px-0"
        >
          <div className="flex w-max items-center gap-1.5">
            {jumpChips.map((chip) => {
              const isActive = activeNavId === chip.id
              return (
                <button
                  key={chip.id}
                  data-chip-id={chip.id}
                  type="button"
                  onClick={() => scrollToTarget(chip.id)}
                  className={`max-w-[190px] truncate rounded-full border px-3 py-1.5 text-[12px] font-semibold transition-colors cursor-pointer ${
                    isActive
                      ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300 dark:border-white/15 dark:bg-white/[0.05] dark:text-slate-300'
                  }`}
                >
                  {chip.label}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* A4 Handmade Notebook Sheet — supports White / Sepia / Dark Night Reading */}
      <article
        data-font-mode={fontMode}
        data-paper={paperMode}
        data-paper-theme={paperTheme}
        className="ai-handmade-sheet overflow-hidden rounded-xl border border-slate-300/90 shadow-[0_6px_28px_rgba(15,23,42,0.09)] dark:border-white/15"
      >
        <HandmadeNotebookDocument
          data={data}
          createdAt={record.createdAt}
          mode="digital"
          scaleKey={scaleKey}
          onSelectSection={scrollToTarget}
          onOpenVideo={(sec) => setVideoAt(sec)}
        />
      </article>

      {/* Theme-aware Feedback Bar with Actionable Reason Chips */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-white/10 dark:bg-ink-800">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
            क्या ये हैंडमेड नोट्स आपको पसंद आए?
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleFeedback('up')}
              aria-label="Helpful notes"
              aria-pressed={feedback === 'up'}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3.5 text-[12px] font-semibold cursor-pointer ${
                feedback === 'up'
                  ? 'border-emerald-400 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                  : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-300'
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
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3.5 text-[12px] font-semibold cursor-pointer ${
                feedback === 'down'
                  ? 'border-rose-400 bg-rose-50 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                  : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-300'
              }`}
            >
              <ThumbsDown className={`h-3.5 w-3.5 ${feedback === 'down' ? 'fill-current' : ''}`} />
              <span>Improve</span>
            </button>
          </div>
        </div>

        {feedback === 'down' && (
          <div className="space-y-2.5 border-t border-slate-100 pt-2.5 dark:border-white/10">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              क्या सुधारना चाहिए? (चुनें)
            </p>
            <div className="flex flex-wrap gap-1.5">
              {FEEDBACK_REASON_OPTIONS.map((reason) => {
                const picked = selectedReasons.includes(reason)
                return (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => toggleFeedbackReason(reason)}
                    aria-pressed={picked}
                    className={`min-h-[32px] rounded-full border px-3 text-[11.5px] font-semibold transition-colors cursor-pointer ${
                      picked
                        ? 'border-rose-500 bg-rose-500/12 text-rose-700 dark:text-rose-200'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-rose-300 dark:border-white/15 dark:bg-white/[0.05] dark:text-slate-300'
                    }`}
                  >
                    {reason}
                  </button>
                )
              })}
            </div>
            {onRegenerate && !data.videoId.startsWith('disha_') && (
              <div className="pt-0.5">
                <button
                  type="button"
                  onClick={onRegenerate}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-disha-purple hover:bg-disha-purple-deep px-3.5 text-xs font-bold text-white cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>नए सिरे से बनाएँ (Regenerate)</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <p className="px-1 text-center text-[12px] text-slate-500 dark:text-slate-400">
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

/**
 * Printable A4 Colourful Handmade Student Notes — ZERO timestamps, ZERO video references.
 */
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
      data-font-mode={merged.style}
      data-paper={merged.paper}
      data-paper-theme="white"
      data-layout={merged.layout}
      className="ai-handmade-sheet ai-notes-print-sheet mx-auto w-full max-w-[820px]"
    >
      <HandmadeNotebookDocument
        data={record.data}
        createdAt={record.createdAt}
        mode="print"
        scaleKey="sm"
        answerMode={merged.answerMode}
      />
    </div>
  )
}
