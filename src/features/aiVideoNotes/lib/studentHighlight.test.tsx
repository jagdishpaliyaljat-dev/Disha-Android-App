import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import React from 'react'
import {
  findStudentHighlights,
  getTopicPenTheme,
  renderStudentHighlightedText,
} from './studentHighlight'

describe('studentHighlight engine', () => {
  it('highlights Hindi dates, numbers, and parenthetical notes without overlap', () => {
    const line =
      'एकीकरण से पूर्व राजस्थान में 19 रियासतें, 3 ठिकाने (लावा, कुशलगढ़, नीमराणा) तथा प्रथम चरण 18 मार्च 1948 को मत्स्य संघ बना।'
    const spans = findStudentHighlights(line)
    expect(spans.some((s) => s.kind === 'date' && s.text === '18 मार्च 1948')).toBe(true)
    expect(spans.some((s) => s.kind === 'number' && s.text === '19 रियासतें')).toBe(true)
    expect(spans.some((s) => s.kind === 'number' && s.text === '3 ठिकाने')).toBe(true)
    expect(spans.some((s) => s.kind === 'paren' && s.text.includes('लावा'))).toBe(true)

    // Verify strictly non-overlapping & ordered
    for (let i = 1; i < spans.length; i += 1) {
      expect(spans[i].start).toBeGreaterThanOrEqual(spans[i - 1].end)
    }
  })

  it('detects articles, amendments, and lead colon terms', () => {
    const line = 'संविधान आधार: अनुच्छेद 370 और 7वाँ संशोधन परीक्षा में प्रमुख विषय है।'
    const spans = findStudentHighlights(line, { maxHighlights: 5 })
    expect(spans.some((s) => s.kind === 'lead' && s.text === 'संविधान आधार:')).toBe(true)
    expect(spans.some((s) => s.kind === 'article' && s.text === 'अनुच्छेद 370')).toBe(true)
    expect(spans.some((s) => s.kind === 'article' && s.text === '7वाँ संशोधन')).toBe(true)
    expect(spans.some((s) => s.kind === 'keyword' && s.text === 'प्रमुख')).toBe(true)
  })

  it('respects human restraint maxHighlights cap on crowded lines', () => {
    const line = '1947, 1948, 1949, 1950, 1952, 1956, 1960 और 1971 के प्रमुख वर्ष।'
    const spans = findStudentHighlights(line, { maxHighlights: 3 })
    const colored = spans.filter((s) => s.kind !== 'paren' && s.kind !== 'lead')
    expect(colored.length).toBeLessThanOrEqual(3)
  })

  it('escapes raw HTML safely without dangerouslySetInnerHTML', () => {
    const raw = '18 मार्च 1948 <script>alert(1)</script>'
    const html = renderToStaticMarkup(<span>{renderStudentHighlightedText(raw)}</span>)
    expect(html).toContain('hm-hl-yellow')
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(html).not.toContain('<script>')
  })

  it('rotates 4 distinct student pen themes cleanly', () => {
    expect(getTopicPenTheme(0).id).toBe('blue')
    expect(getTopicPenTheme(1).id).toBe('violet')
    expect(getTopicPenTheme(2).id).toBe('teal')
    expect(getTopicPenTheme(3).id).toBe('maroon')
    expect(getTopicPenTheme(4).id).toBe('blue')
  })
})
