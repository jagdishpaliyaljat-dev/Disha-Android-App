// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import {
  parseExplanationLines,
  splitNotesMathSegments,
} from './NotesMathText'
import { normalizeMcqs } from '../lib/ai/schema'

describe('NotesMathText & StructuredExplanation', () => {
  it('splits inline math, display math, and chemical equations cleanly', () => {
    const segs = splitNotesMathSegments(
      'बल का सूत्र $F = ma$ तथा अभिक्रिया \\ce{6CO2 + 6H2O -> C6H12O6 + 6O2} है।'
    )
    expect(segs.some((s) => s.type === 'inline-math' && s.content === 'F = ma')).toBe(true)
    expect(
      segs.some((s) => s.type === 'inline-math' && s.content.includes('\\ce{6CO2'))
    ).toBe(true)
  })

  it('does not treat plain currency prose as LaTeX math', () => {
    const segs = splitNotesMathSegments('किताब का मूल्य $10 और दूसरी का $20 है।')
    expect(segs.every((s) => s.type === 'text')).toBe(true)
  })

  it('parses Hindi/English step-by-step Maths & Science explanations into semantic badges', () => {
    const lines = parseExplanationLines(
      'दिया है: u = 0, a = 4 m/s², t = 5 s\nसूत्र: $v = u + at$\nहल: $v = 0 + 4 \\times 5 = 20$ m/s\nउत्तर: 20 m/s\nशॉर्ट ट्रिक: शून्य से शुरू होने पर सीधा $a \\times t$ करें।'
    )
    expect(lines.map((l) => l.tone)).toEqual(['given', 'formula', 'step', 'step', 'tip'])
    expect(lines[1].label).toBe('सूत्र')
    expect(lines[4].label).toBe('शॉर्ट ट्रिक')
  })

  it('preserves multi-line step-by-step solutions and LaTeX \\neq inside schema normalization', () => {
    const [mcq] = normalizeMcqs(
      {
        mcqs: [
          {
            question: 'यदि $x \\neq 0$ हो तो $\\frac{x^2}{x}$ का मान क्या है?',
            options: ['$x$', '$x^2$', '1', '0'],
            correctIndex: 0,
            explanation:
              'दिया है: $x \\neq 0$\\nसूत्र: $\\frac{x^a}{x^b} = x^{a-b}$\\nहल: $\\frac{x^2}{x^1} = x^{2-1} = x$\\nगलत विकल्प: $x^2$ तब होता जब गुणा होता।',
            timestamp: 90,
          },
        ],
      },
      { count: 10, durationSec: 600, language: 'hi' }
    )

    expect(mcq.explanation).toContain('\\neq')
    expect(mcq.explanation.split('\n')).toHaveLength(4)
    expect(mcq.explanation).toContain('गलत विकल्प:')
  })

  it('uses Hindi fallback explanation when notes language is Hindi', () => {
    const [mcq] = normalizeMcqs(
      {
        mcqs: [
          {
            question: 'सूर्य के सबसे निकट ग्रह कौन सा है?',
            options: ['बुध', 'शुक्र', 'मंगल', 'पृथ्वी'],
            correctIndex: 0,
            explanation: 'बुध',
            timestamp: 12,
          },
        ],
      },
      { count: 10, durationSec: 600, language: 'hi' }
    )
    expect(mcq.explanation).toBe('सही उत्तर: बुध')
  })
})
