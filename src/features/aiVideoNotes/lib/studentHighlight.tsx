import * as React from 'react'

export type HighlightKind = 'date' | 'article' | 'number' | 'keyword' | 'lead' | 'paren'

export interface HighlightSpan {
  start: number
  end: number
  kind: HighlightKind
  text: string
}

export interface TopicPenTheme {
  id: 'blue' | 'violet' | 'teal' | 'maroon'
  ink: string
  inkHex: string
  softBg: string
  border: string
  underlineHex: string
  badgeBg: string
  badgeText: string
  hlClass: string
  tableHeaderBg: string
  tableHeaderText: string
}

export const TOPIC_PEN_THEMES: readonly TopicPenTheme[] = [
  {
    id: 'blue',
    ink: 'text-[#1D4ED8]',
    inkHex: '#1D4ED8',
    softBg: '#EFF6FF',
    border: '#93C5FD',
    underlineHex: '#2563EB',
    badgeBg: '#DBEAFE',
    badgeText: '#1E40AF',
    hlClass: 'hm-hl-blue',
    tableHeaderBg: '#DBEAFE',
    tableHeaderText: '#1E3A8A',
  },
  {
    id: 'violet',
    ink: 'text-[#6D28D9]',
    inkHex: '#6D28D9',
    softBg: '#F5F3FF',
    border: '#C4B5FD',
    underlineHex: '#7C3AED',
    badgeBg: '#EDE9FE',
    badgeText: '#5B21B6',
    hlClass: 'hm-hl-yellow',
    tableHeaderBg: '#EDE9FE',
    tableHeaderText: '#4C1D95',
  },
  {
    id: 'teal',
    ink: 'text-[#0F766E]',
    inkHex: '#0F766E',
    softBg: '#F0FDFA',
    border: '#99F6E4',
    underlineHex: '#0D9488',
    badgeBg: '#CCFBF1',
    badgeText: '#115E59',
    hlClass: 'hm-hl-green',
    tableHeaderBg: '#CCFBF1',
    tableHeaderText: '#134E4A',
  },
  {
    id: 'maroon',
    ink: 'text-[#9F1239]',
    inkHex: '#9F1239',
    softBg: '#FFF1F2',
    border: '#FECDD3',
    underlineHex: '#DC2626',
    badgeBg: '#FFE4E6',
    badgeText: '#9F1239',
    hlClass: 'hm-hl-pink',
    tableHeaderBg: '#FEF9C3',
    tableHeaderText: '#713F12',
  },
] as const

export function getTopicPenTheme(index: number): TopicPenTheme {
  const safe = Math.abs(Math.floor(index)) % TOPIC_PEN_THEMES.length
  return TOPIC_PEN_THEMES[safe]
}

const HINDI_MONTHS =
  'जनवरी|फ़रवरी|फरवरी|मार्च|अप्रैल|मई|जून|जुलाई|अगस्त|सितम्बर|सितंबर|अक्टूबर|अक्तूबर|नवम्बर|नवंबर|दिसम्बर|दिसंबर'
const ENG_MONTHS =
  'January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec'

const HIGHLIGHT_RULES: ReadonlyArray<{ kind: HighlightKind; regex: RegExp; priority: number }> = [
  // 1. Lead term before colon (short meaningful term at start of line: "मत्स्य संघ:", "राजप्रमुख:")
  {
    kind: 'lead',
    priority: 1,
    regex: /^([^\n:।!?()]{2,28}:)(?=\s|$)/gu,
  },
  // 2. Full Hindi / English dates ("18 मार्च 1948", "1 नवम्बर 1956", "5 July 1947", "30 मार्च")
  {
    kind: 'date',
    priority: 2,
    regex: new RegExp(
      `(?<![\\p{L}\\p{N}])(?:\\d{1,2}\\s+(?:${HINDI_MONTHS}|${ENG_MONTHS})(?:[ ,]+\\d{4})?|(?:1[5-9]\\d{2}|20\\d{2})(?:\\s*(?:ई\\.?|ईस्वी|AD|BC|ई\\.पू\\.))?)(?![\\p{L}\\p{N}])`,
      'giu',
    ),
  },
  // 3. Articles, amendments, acts, sections ("अनुच्छेद 370", "7वाँ संशोधन", "धारा 144", "Article 21")
  {
    kind: 'article',
    priority: 3,
    regex:
      /(?<![\p{L}\p{N}])(?:(?:अनुच्छेद|धारा|संविधान\s*संशोधन|संशोधन|अधिनियम|अनुसूची|भाग|Article|Articles|Section|Amendment|Schedule|Act)\s*[–—-]?\s*(?:\d+[A-Za-zक-ह]?|[IVX]+)(?:\s*(?:से|तथा|एवं|,)\s*\d+[A-Za-zक-ह]?)?|\d+(?:वाँ|वां|वें|वीं|st|nd|rd|th)\s+(?:संशोधन|चरण|अनुसूची|संविधान\s*संशोधन|Amendment|Schedule|Plan|पञ्चवर्षीय|पंचवर्षीय))(?![\p{L}\p{N}])/giu,
  },
  // 4. Key exam numbers with Hindi/English units ("19 रियासतें", "3 ठिकाने", "8 वर्ष 7 माह 14 दिन", "7 चरणों", "100%")
  {
    kind: 'number',
    priority: 4,
    regex:
      /(?<![\p{L}\p{N}])\d+(?:[.,]\d+)?\s*(?:%|वर्ष(?:\s+\d+\s+माह(?:\s+\d+\s+दिन)?)?|साल|माह|महीने|दिन|घंटे|मिनट|सेकंड|रियासतें|रियासत|ठिकाने|ठिकाना|चरणों|चरण|जिले|जिला|संभाग|सीटें|सदस्य|राज्य|किमी|किलोमीटर|मीटर|सेमी|मिलीमीटर|किलो|किग्रा|ग्राम|रुपये|करोड़|लाख|हज़ार|हजार|डिग्री|°C|km|kg|cm|mm|m|Hz|V|W|J|N)(?![\p{L}\p{N}])/giu,
  },
  // 5. High-value exam signal words (underlined subtly in red/blue pen)
  {
    kind: 'keyword',
    priority: 5,
    regex:
      /(?<![\p{L}\p{N}])(?:सर्वप्रथम|प्रथम|पहला|पहली|अंतिम|आखिरी|सर्वाधिक|न्यूनतम|सबसे\s+बड़ा|सबसे\s+बड़ी|सबसे\s+छोटा|सबसे\s+छोटी|सबसे\s+प्राचीन|सबसे\s+नवीन|सबसे\s+अधिक|सबसे\s+कम|महत्वपूर्ण|प्रमुख|एकमात्र|अपवाद|अर्थात्|मुख्यतः)(?![\p{L}\p{N}])/gu,
  },
  // 6. Short parenthetical clarifications "(लावा, कुशलगढ़, नीमराणा)" — subtle note styling
  {
    kind: 'paren',
    priority: 6,
    regex: /\([^()\n]{2,42}\)/gu,
  },
]

export interface HighlightOptions {
  maxHighlights?: number
  includeParen?: boolean
  enabled?: boolean
}

const HIGHLIGHT_CLASS_MAP: Record<HighlightKind, string> = {
  lead: 'hm-lead-term',
  date: 'hm-hl-yellow',
  article: 'hm-hl-pink',
  number: 'hm-hl-green',
  keyword: 'hm-ul-red',
  paren: 'hm-paren-note',
}

/**
 * Pure, deterministic scanner returning non-overlapping student highlight spans
 * for Hindi, English, and Hinglish notes text. Safe against nested/overlapping ranges.
 */
export function findStudentHighlights(
  text: string,
  options: HighlightOptions = {},
): HighlightSpan[] {
  const input = String(text || '')
  if (!input || options.enabled === false) return []

  const maxHighlights = options.maxHighlights ?? 4
  const includeParen = options.includeParen !== false

  const candidates: Array<HighlightSpan & { priority: number }> = []

  for (const rule of HIGHLIGHT_RULES) {
    if (rule.kind === 'paren' && !includeParen) continue
    // Clone RegExp so concurrent calls never share lastIndex state
    const re = new RegExp(rule.regex.source, rule.regex.flags)
    let match: RegExpExecArray | null
    while ((match = re.exec(input)) !== null) {
      const value = match[0]
      if (!value || !value.trim()) {
        if (re.lastIndex === match.index) re.lastIndex += 1
        continue
      }
      const start = match.index
      const end = start + value.length
      candidates.push({ start, end, kind: rule.kind, text: value, priority: rule.priority })
      if (candidates.length > 48) break
    }
  }

  // Sort by priority (dates/articles/leads first), then earliest position, then longest span
  candidates.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority
    if (a.start !== b.start) return a.start - b.start
    return (b.end - b.start) - (a.end - a.start)
  })

  const accepted: HighlightSpan[] = []
  let coloredCount = 0

  for (const cand of candidates) {
    const isOverlapping = accepted.some((s) => cand.start < s.end && cand.end > s.start)
    if (isOverlapping) continue

    const countsTowardCap = cand.kind !== 'paren' && cand.kind !== 'lead'
    if (countsTowardCap && coloredCount >= maxHighlights) continue

    accepted.push({
      start: cand.start,
      end: cand.end,
      kind: cand.kind,
      text: cand.text,
    })
    if (countsTowardCap) coloredCount += 1
  }

  accepted.sort((a, b) => a.start - b.start)
  return accepted
}

/**
 * Renders text as safe React nodes with organic student marker highlights &
 * pen underlines (zero dangerouslySetInnerHTML).
 */
export function renderStudentHighlightedText(
  text: string,
  options: HighlightOptions = {},
): React.ReactNode {
  const input = String(text || '')
  if (!input) return ''
  const spans = findStudentHighlights(input, options)
  if (spans.length === 0) return input

  const nodes: React.ReactNode[] = []
  let cursor = 0

  for (let i = 0; i < spans.length; i += 1) {
    const span = spans[i]
    if (span.start > cursor) {
      nodes.push(input.slice(cursor, span.start))
    }
    const cls = HIGHLIGHT_CLASS_MAP[span.kind]
    if (span.kind === 'date' || span.kind === 'article' || span.kind === 'number') {
      nodes.push(
        <mark key={`${span.start}-${i}`} className={cls}>
          {span.text}
        </mark>,
      )
    } else {
      nodes.push(
        <span key={`${span.start}-${i}`} className={cls}>
          {span.text}
        </span>,
      )
    }
    cursor = span.end
  }

  if (cursor < input.length) {
    nodes.push(input.slice(cursor))
  }
  return nodes
}
