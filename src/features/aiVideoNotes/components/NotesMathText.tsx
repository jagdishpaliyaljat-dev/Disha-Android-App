import * as React from 'react'
import { preloadKaTeX } from '../../../components/RichText'
import {
  renderStudentHighlightedText,
  type HighlightOptions,
} from '../lib/studentHighlight'

interface MathSegment {
  type: 'text' | 'inline-math' | 'display-math'
  content: string
}

const HAS_MATH_RE =
  /\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\\ce\{[^}]+\}|\\(?:frac|sqrt|sum|int|theta|pi|alpha|beta|gamma|Delta|omega|leq|geq|neq|approx|times|div|pm|rightarrow|to|cdot)\b|(?<!\\)\$(?!\s)[^$\n]{1,220}?(?<!\s)\$/

const BARE_LATEX_RE =
  /\\(?:ce|frac|sqrt|sum|int|theta|pi|alpha|beta|gamma|Delta|omega|leq|geq|neq|approx|times|div|pm|rightarrow|cdot)\b/

let cachedRenderer: ((math: string, displayMode: boolean) => string | null) | null = null
let loadingPromise: Promise<void> | null = null
const readyListeners = new Set<() => void>()

function ensureKaTeXLoaded(): void {
  if (cachedRenderer || loadingPromise || typeof window === 'undefined') return
  loadingPromise = preloadKaTeX()
    .then((mod) => {
      cachedRenderer = mod.renderKaTeXHtml
      for (const cb of readyListeners) {
        try {
          cb()
        } catch {
          /* ignore */
        }
      }
      readyListeners.clear()
    })
    .catch(() => {
      loadingPromise = null
    })
}

function useKaTeXReady(needed: boolean): boolean {
  const [ready, setReady] = React.useState(() => Boolean(cachedRenderer))
  React.useEffect(() => {
    if (!needed) return
    if (cachedRenderer) {
      setReady(true)
      return
    }
    const listener = () => setReady(true)
    readyListeners.add(listener)
    ensureKaTeXLoaded()
    return () => {
      readyListeners.delete(listener)
    }
  }, [needed])
  return ready || Boolean(cachedRenderer)
}

function isLikelyCurrency(inner: string): boolean {
  if (!inner) return true
  if (/[\\^_{}=<>±×÷√∑∫≤≥≠≈]/.test(inner)) return false
  if (/^\s|\s$/.test(inner)) return true
  if (/^\d+(?:[.,]\d+)?\s+[a-zA-Z\u0900-\u097F]{2,}/.test(inner)) return true
  return false
}

/**
 * Splits text into plain text, inline math ($...$ / \(...\)), display math ($$...$$ / \[...\]),
 * and bare \ce{...} chemical equations without touching currency values.
 */
export function splitNotesMathSegments(raw: string): MathSegment[] {
  const input = String(raw || '')
  if (!input) return []

  const re =
    /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\\ce\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}|(?<!\\)\$(?!\$)([^$\n]+?)(?<!\\)\$)/g
  const out: MathSegment[] = []
  let lastIdx = 0
  let m: RegExpExecArray | null

  while ((m = re.exec(input)) !== null) {
    const token = m[0]
    let seg: MathSegment | null = null

    if (token.startsWith('$$') && token.endsWith('$$')) {
      seg = { type: 'display-math', content: token.slice(2, -2).trim() }
    } else if (token.startsWith('\\[') && token.endsWith('\\]')) {
      seg = { type: 'display-math', content: token.slice(2, -2).trim() }
    } else if (token.startsWith('\\(') && token.endsWith('\\)')) {
      seg = { type: 'inline-math', content: token.slice(2, -2).trim() }
    } else if (token.startsWith('\\ce{')) {
      seg = { type: 'inline-math', content: token.trim() }
    } else if (token.startsWith('$') && token.endsWith('$')) {
      const inner = token.slice(1, -1)
      if (!isLikelyCurrency(inner)) {
        seg = { type: 'inline-math', content: inner.trim() }
      }
    }

    if (!seg || !seg.content) {
      // Keep as plain text
      continue
    }

    if (m.index > lastIdx) {
      out.push({ type: 'text', content: input.slice(lastIdx, m.index) })
    }
    out.push(seg)
    lastIdx = m.index + token.length
  }

  if (lastIdx < input.length) {
    out.push({ type: 'text', content: input.slice(lastIdx) })
  }
  return out.length ? out : [{ type: 'text', content: input }]
}

/**
 * Renders text safely with:
 * - Lazy KaTeX + mhchem for Maths equations and Chemistry reactions
 * - Optional student marker highlights ONLY on non-math prose spans
 * - Zero Suspense errors during SSR / print static rendering
 */
export function NotesMathText({
  text,
  highlight,
  displayFormula = false,
  className = '',
}: {
  text: string
  highlight?: HighlightOptions
  displayFormula?: boolean
  className?: string
}) {
  const raw = String(text || '')
  const hasMath = HAS_MATH_RE.test(raw) || (displayFormula && BARE_LATEX_RE.test(raw))
  const ready = useKaTeXReady(hasMath)

  if (!raw) return null

  // Fast path: pure prose (no LaTeX/chemistry) — zero KaTeX overhead
  if (!hasMath) {
    const content = highlight ? renderStudentHighlightedText(raw, highlight) : raw
    return className ? <span className={className}>{content}</span> : <>{content}</>
  }

  // Dedicated formula-card display rendering (handles both "$...$" and bare "\frac{...}")
  if (displayFormula && !raw.includes('$') && !raw.includes('\\(') && !raw.includes('\\[')) {
    const html = ready && cachedRenderer ? cachedRenderer(raw, true) : null
    if (html) {
      return (
        <span
          className={`hm-katex-block block overflow-x-auto py-0.5 ${className}`}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      )
    }
    return <span className={className}>{raw}</span>
  }

  const segments = splitNotesMathSegments(raw)

  return (
    <span className={className || undefined}>
      {segments.map((seg, i) => {
        if (seg.type === 'text') {
          return (
            <React.Fragment key={i}>
              {highlight ? renderStudentHighlightedText(seg.content, highlight) : seg.content}
            </React.Fragment>
          )
        }
        const isDisplay = seg.type === 'display-math'
        const html = ready && cachedRenderer ? cachedRenderer(seg.content, isDisplay) : null
        if (html) {
          return isDisplay ? (
            <span
              key={i}
              className="hm-katex-block my-1.5 block overflow-x-auto"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          ) : (
            <span
              key={i}
              className="hm-katex-inline inline-block align-middle"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          )
        }
        return (
          <span key={i} className="font-medium tabular-nums">
            {seg.content}
          </span>
        )
      })}
    </span>
  )
}

type ExplanationTone = 'correct' | 'wrong' | 'given' | 'formula' | 'step' | 'tip' | 'plain'

interface ParsedExplanationLine {
  tone: ExplanationTone
  label?: string
  body: string
}

const LABEL_PATTERNS: ReadonlyArray<{ tone: ExplanationTone; regex: RegExp }> = [
  {
    tone: 'correct',
    regex: /^(सही\s*(?:कारण|उत्तर)|मुख्य\s*कारण|Why\s*correct|Correct\s*reason|Sahi\s*(?:kaaran|uttar))\s*[:：]\s*(.+)$/i,
  },
  {
    tone: 'wrong',
    regex: /^(गलत\s*(?:विकल्प|ऑप्शन)|अन्य\s*विकल्प|बाकी\s*विकल्प|Why\s*(?:wrong|others?\s*fail)|Other\s*options?|Galat\s*(?:option|vikalp))\s*[:：]\s*(.+)$/i,
  },
  {
    tone: 'given',
    regex: /^(दिया\s*है|Given|Diya\s*hai)\s*[:：]\s*(.+)$/i,
  },
  {
    tone: 'formula',
    regex: /^(सूत्र|फ़ॉर्मूला|Formula|Sutra)\s*[:：]\s*(.+)$/i,
  },
  {
    tone: 'step',
    regex: /^(हल|गणना|Step\s*\d+|चरण\s*\d+|Solution|Hal|उत्तर|Answer|Uttar)\s*[:：]\s*(.+)$/i,
  },
  {
    tone: 'tip',
    regex: /^(शॉर्ट\s*ट्रिक|ट्रिक|याद\s*रखें|याद\s*रखो|टिप|Shortcut|Short\s*Trick|Tip|Trick|Yaad\s*Rakho)\s*[:：]\s*(.+)$/i,
  },
]

export function parseExplanationLines(explanation: string): ParsedExplanationLine[] {
  const cleaned = String(explanation || '')
    .replace(/\r\n?/g, '\n')
    .replace(/\\n(?![a-zA-Z])/g, '\n')
    .trim()
  if (!cleaned) return []

  return cleaned
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      for (const rule of LABEL_PATTERNS) {
        const match = rule.regex.exec(line)
        if (match) {
          return {
            tone: rule.tone,
            label: match[1].trim(),
            body: match[2].trim(),
          }
        }
      }
      return { tone: 'plain' as const, body: line }
    })
}

const BADGE_CLASSES: Record<Exclude<ExplanationTone, 'plain'>, string> = {
  correct:
    'bg-emerald-500/15 text-emerald-800 border-emerald-500/30 dark:bg-emerald-500/20 dark:text-emerald-200',
  wrong:
    'bg-rose-500/12 text-rose-800 border-rose-500/25 dark:bg-rose-500/20 dark:text-rose-200',
  given:
    'bg-slate-500/12 text-slate-700 border-slate-400/30 dark:bg-slate-500/20 dark:text-slate-200',
  formula:
    'bg-sky-500/15 text-sky-800 border-sky-500/30 dark:bg-sky-500/20 dark:text-sky-200',
  step:
    'bg-indigo-500/12 text-indigo-800 border-indigo-500/25 dark:bg-indigo-500/20 dark:text-indigo-200',
  tip:
    'bg-amber-500/18 text-amber-900 border-amber-500/35 dark:bg-amber-500/20 dark:text-amber-200',
}

/**
 * Renders structured multi-line MCQ explanations and step-by-step Maths/Science
 * solutions with clear Hindi/English badges and KaTeX equation support.
 */
export function StructuredExplanation({
  text,
  compact = false,
  highlight,
  className = '',
}: {
  text: string
  compact?: boolean
  highlight?: HighlightOptions
  className?: string
}) {
  const lines = React.useMemo(() => parseExplanationLines(text), [text])
  if (lines.length === 0) return null

  if (lines.length === 1 && lines[0].tone === 'plain') {
    return (
      <p className={className || 'text-sm leading-relaxed text-slate-600 dark:text-slate-300'}>
        <NotesMathText text={lines[0].body} highlight={highlight} />
      </p>
    )
  }

  return (
    <div className={`${compact ? 'space-y-1.5' : 'space-y-2'} ${className}`}>
      {lines.map((line, i) => {
        if (line.tone === 'plain') {
          return (
            <p key={i} className={`${compact ? 'text-[12.5px] leading-[1.6]' : 'text-sm leading-relaxed'}`}>
              <NotesMathText text={line.body} highlight={highlight} />
            </p>
          )
        }
        return (
          <div
            key={i}
            className={`${
              line.tone === 'tip'
                ? 'rounded-lg border border-amber-400/40 bg-amber-50/75 px-2.5 py-1.5 dark:border-amber-500/30 dark:bg-amber-950/25'
                : line.tone === 'formula'
                  ? 'rounded-lg border border-sky-300/60 bg-sky-50/75 px-2.5 py-1.5 dark:border-sky-500/30 dark:bg-sky-950/25'
                  : ''
            } ${compact ? 'text-[12.5px] leading-[1.6]' : 'text-sm leading-relaxed'}`}
          >
            <span
              className={`mr-1.5 inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-bold leading-none align-middle ${BADGE_CLASSES[line.tone]}`}
            >
              {line.label}
            </span>
            <span className="align-middle break-words">
              <NotesMathText
                text={line.body}
                highlight={line.tone === 'formula' ? undefined : highlight}
              />
            </span>
          </div>
        )
      })}
    </div>
  )
}
