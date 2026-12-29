// @vitest-environment jsdom
import React from 'react'
import fs from 'node:fs'
import path from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import {
  NotesPrintSheet,
  NotesView,
  cleanPrintTitle,
  inferExamLabel,
  loadPrintOptions,
  savePrintOptions,
  stripVideoReferences,
  waitForPrintFonts,
} from '../src/features/aiVideoNotes/components/NotesView'
import type { NoteRecord } from '../src/features/aiVideoNotes/lib/types'

const sampleRecord: NoteRecord = {
  id: 'note_sample_1',
  videoId: 'dQw4w9WgXcQ',
  origin: 'local',
  createdAt: '2026-12-24T06:00:00.000Z',
  data: {
    schemaVersion: 1,
    videoId: 'dQw4w9WgXcQ',
    title: 'राजस्थान का एकीकरण (RPSC RAS & CET विशेष) — Disha Classes',
    channel: 'Disha Classes',
    durationSec: 1845,
    language: 'hi',
    style: 'detailed',
    overview: 'इस वीडियो में बताया गया है कि राजस्थान के सात चरणों के एकीकरण का संपूर्ण अध्ययन।',
    sections: [
      {
        heading: 'एकीकरण की पृष्ठभूमि',
        startTime: 65,
        points: [
          'आज़ादी के समय राजस्थान में 19 रियासतें और 3 ठिकाने थे।',
          'सरदार वल्लभभाई पटेल के नेतृत्व में रियासती विभाग का गठन हुआ।',
        ],
        visual: {
          kind: 'compare',
          title: 'प्रमुख इकाइयाँ',
          steps: ['19 देशी रियासतें', '3 ठिकाने (लावा, कुशलगढ़, नीमराणा)', '1 केंद्र शासित प्रदेश (अजमेर-मेरवाड़ा)'],
        },
        definitions: [
          { term: 'रियासती विभाग', meaning: 'देशी रियासतों के विलय हेतु 5 जुलाई 1947 को गठित विभाग।' },
        ],
        tables: [
          {
            title: 'प्रथम दो चरण',
            headers: ['चरण', 'तिथि', 'राजधानी'],
            rows: [
              ['मत्स्य संघ', '18 मार्च 1948', 'अलवर'],
              ['पूर्व राजस्थान', '25 मार्च 1948', 'कोटा'],
            ],
          },
        ],
        questions: [
          { question: 'रियासती विभाग के सचिव कौन थे?', answer: 'वी. पी. मेनन।' },
        ],
        yaadRakho: ['एकीकरण कुल 7 चरणों में पूरा हुआ।', 'कुल समय 8 वर्ष, 7 माह और 14 दिन लगा।'],
        examTip: 'तिथि और राजप्रमुख से जुड़ा मिलान प्रश्न बार-बार पूछा जाता है।',
      },
      {
        heading: 'संयुक्त एवं बृहद् राजस्थान',
        startTime: 610,
        points: ['चौथे चरण में जयपुर, जोधपुर, जैसलमेर और बीकानेर का विलय हुआ।'],
        subsections: [
          {
            heading: 'प्रमुख नेता',
            startTime: 690,
            points: ['हीरालाल शास्त्री प्रथम मनोनीत मुख्यमंत्री बने।'],
          },
        ],
        yaadRakho: ['30 मार्च को राजस्थान दिवस मनाया जाता है।'],
      },
    ],
    mcqs: [
      {
        question: 'वीडियो में किसके लिए मत्स्य संघ का गठन बताया गया है?',
        options: ['18 मार्च 1948', '25 मार्च 1948', '18 अप्रैल 1948', '30 मार्च 1949'],
        correctIndex: 0,
        explanation: 'वीडियो में स्पष्ट रूप से प्रथम चरण के रूप में 18 मार्च 1948 को मत्स्य संघ बना।',
        timestamp: 120,
      },
      {
        question: 'राजस्थान का एकीकरण कितने चरणों में पूरा हुआ?',
        options: ['5 चरण', '6 चरण', '7 चरण', '8 चरण'],
        correctIndex: 2,
        explanation: '1 नवम्बर 1956 को सातवाँ चरण पूर्ण हुआ।',
        timestamp: 800,
      },
    ],
    summary: [
      'कुल 7 चरणों में एकीकरण 1 नवम्बर 1956 को पूर्ण हुआ।',
      'मत्स्य संघ की राजधानी अलवर और बृहद् राजस्थान की राजधानी जयपुर थी।',
    ],
  },
}

describe('NotesPrintSheet clean B&W topper PDF formatting', () => {
  const html = renderToStaticMarkup(<NotesPrintSheet record={sampleRecord} />)

  it('infers exam labels from title and falls back to RPSC / RSSB', () => {
    expect(inferExamLabel('राजस्थान इतिहास — RPSC RAS Prelims')).toBe('RPSC RAS')
    expect(inferExamLabel('Rajasthan CET Geography Marathon')).toBe('RSSB CET')
    expect(inferExamLabel('REET Level 2 Science')).toBe('REET (RPSC / RSSB)')
    expect(inferExamLabel('राजस्थान की प्रमुख नदियाँ')).toBe('RPSC / RSSB')
  })

  it('strips trailing channel suffixes and video framing phrases for PDF notes', () => {
    expect(cleanPrintTitle('15 Minutes to Reset Your Life — ABrainoConscious', 'ABrainoConscious')).toBe(
      '15 Minutes to Reset Your Life'
    )
    expect(stripVideoReferences('इस वीडियो में बताया गया है कि नींद आवश्यक है।', 'ABrainoConscious')).toBe(
      'नींद आवश्यक है।'
    )
    expect(stripVideoReferences('यस वीडियो में मुख्य नियम हैं — ABrainoConscious', 'ABrainoConscious')).toBe(
      'इन नोट्स में मुख्य नियम हैं'
    )
    expect(stripVideoReferences('वीडियो के प्रश्न', 'ABrainoConscious')).toBe('महत्वपूर्ण प्रश्नोत्तर')
    expect(stripVideoReferences('YouTube वीडियो देखें →', 'ABrainoConscious')).toBe('')
    expect(stripVideoReferences('वीडियो में किसके लिए दिया गया है?', 'ABrainoConscious')).toBe(
      'किसके लिए दिया गया है?'
    )
    expect(stripVideoReferences('In this video, learn focus habits.', 'ABrainoConscious')).toBe(
      'learn focus habits.'
    )
  })

  it('renders centered top-middle cover title, metadata strip, and "एक नज़र में" index with zero video info', () => {
    expect(html).toContain('DishaPYQ · Study Notes')
    expect(html).toContain('text-center')
    expect(html).toContain('border-double')
    expect(html).toContain('राजस्थान का एकीकरण (RPSC RAS &amp; CET विशेष)')
    expect(html).not.toContain('— Disha Classes')
    expect(html).not.toContain('Disha Classes')
    expect(html).not.toContain('YouTube')
    expect(html).not.toContain('30 मिनट')
    expect(html).not.toContain('31 मिनट')
    expect(html).not.toContain('वीडियो के प्रश्न')
    expect(html).not.toContain('AI Video Notes')
    expect(html).not.toContain('इस वीडियो में बताया गया है')
    expect(html).not.toContain('वीडियो में स्पष्ट रूप से')
    expect(html).not.toContain('वीडियो में किसके लिए')
    expect(html).toContain('महत्वपूर्ण प्रश्नोत्तर')
    expect(html).toContain('DishaPYQ · dishapyq.online · Study Notes')
    expect(html).toContain('तारीख:')
    expect(html).toContain('2026')
    expect(html).toContain('परीक्षा:')
    expect(html).toContain('RPSC RAS')
    expect(html).toContain('विषय-संख्या:')
    expect(html).toContain('2 विषय')
    expect(html).toContain('एक नज़र में')
    expect(html).toContain('href="#note-print-sec-0"')
    expect(html).toContain('href="#note-print-mcqs"')
    expect(html).toContain('href="#note-print-revision"')
  })

  it('renders every topic with uniform section structure and NO timestamps', () => {
    const topicMatches = html.match(/id="note-print-sec-\d+"/g) ?? []
    expect(topicMatches).toHaveLength(2)
    expect((html.match(/ai-print-topic-page/g) ?? []).length).toBe(4) // 2 topics + MCQs + Quick Revision
    expect(html).toContain('मुख्य बिंदु')
    expect(html).toContain('याद रखो')
    expect(html).not.toContain('ai-print-timestamp')
    expect(html).not.toContain('&amp;t=')
    expect(html).not.toContain('&t=')
    expect(html).not.toContain('1:05')
    expect(html).not.toContain('10:10')
    expect(html).not.toContain('11:30')
    expect(html).not.toContain('2:00')
    expect(html).not.toContain('13:20')
  })

  it('keeps interactive timestamps inside Digital Notes (NotesView)', () => {
    const digitalHtml = renderToStaticMarkup(
      <NotesView
        record={sampleRecord}
        onBack={() => {}}
        onPractice={() => {}}
        onPrint={() => {}}
      />
    )
    expect(digitalHtml).toContain('ai-print-pill')
    expect(digitalHtml).toContain('1:05')
    expect(digitalHtml).toContain('10:10')
    expect(digitalHtml).toContain('11:30')
    expect(digitalHtml).toContain('tap timestamp to open video here')
  })

  it('renders Practice MCQs in single-column A/B/C/D list and places Quick Revision at the very end', () => {
    const mcqsIndex = html.indexOf('id="note-print-mcqs"')
    const revisionIndex = html.indexOf('id="note-print-revision"')
    expect(mcqsIndex).toBeGreaterThan(-1)
    expect(revisionIndex).toBeGreaterThan(mcqsIndex)

    expect(html).toContain('प्रश्न 1.')
    expect(html).toContain('A.')
    expect(html).toContain('B.')
    expect(html).toContain('C.')
    expect(html).toContain('D.')
    expect(html).not.toContain('sm:grid-cols-2')
  })

  it('removes legacy colored, cream, navy, and brown styling from the print sheet', () => {
    const forbiddenTokens = [
      '#183153',
      '#7C5E3C',
      '#FFFDF7',
      '#F7F1E3',
      '#DDD5C7',
      '#DC2626',
      '#B91C1C',
      '#15803D',
      '#6D28D9',
      '#FEF9C3',
      '#FEF3C7',
      '#F0FDF4',
      '#F5F3FF',
      '#FEF2F2',
      '#DDD6FE',
      '#BBF7D0',
      'ai-print-pill',
      'bg-gradient-to-',
      'text-emerald-',
      'text-purple-',
      'text-red-',
    ]
    for (const token of forbiddenTokens) {
      expect(html, `Unexpected non-B&W/legacy token ${token} in print sheet`).not.toContain(token)
    }
    expect(html).toContain('#FFFFFF')
    expect(html).toContain('#000000')
  })

  it('configures 16mm/15mm A4 margins, pure white B&W print styles, Devanagari shaping rules, and centered "पृष्ठ X / Y" footer in src/index.css', () => {
    const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8')
    expect(css).toContain('margin: 16mm 15mm 16mm 15mm;')
    expect(css).toContain('overflow: visible !important;')
    expect(css).toContain('content: "DishaPYQ · Study Notes";')
    expect(css).toContain('@bottom-center')
    expect(css).toContain('content: "पृष्ठ " counter(page) " / " counter(pages);')
    expect(css).toContain('break-before: page !important;')
    expect(css).toContain('@bottom-left {\n      content: none;')
    expect(css).toContain('@bottom-right {\n      content: none;')
    expect(css).toContain("font-family: 'Kalam', 'IBM Plex Sans Devanagari'")
    expect(css).toContain('letter-spacing: 0;')
    expect(css).toContain('font-synthesis: none;')
    expect(css).toContain('letter-spacing: 0 !important;')
    expect(css).not.toContain('letter-spacing: 0.005em;')
    expect(css).not.toContain('ai-print-timestamp')
    expect(css).not.toContain('#FFFDF7')
    expect(css).toContain('data-pdf-paper="ruled"')
    expect(css).toContain('data-pdf-layout="compact"')
  })

  it('explicitly preloads Kalam and IBM Plex Sans Devanagari weights (including 500 for @page footer)', async () => {
    const loadSpy = vi.fn().mockResolvedValue([])
    const originalFonts = Object.getOwnPropertyDescriptor(document, 'fonts')
    Object.defineProperty(document, 'fonts', {
      configurable: true,
      value: { load: loadSpy, ready: Promise.resolve() },
    })
    try {
      await waitForPrintFonts(500)
      const calls = loadSpy.mock.calls.map(([font, sample]) => `${font}|${sample}`)
      expect(calls.some((c) => c.includes('400 12pt "Kalam"') && c.includes('कखग'))).toBe(true)
      expect(calls.some((c) => c.includes('700 12pt "Kalam"') && c.includes('कखग'))).toBe(true)
      expect(calls.some((c) => c.includes('500 9pt "IBM Plex Sans Devanagari"') && c.includes('पृष्ठ'))).toBe(true)
      expect(calls.some((c) => c.includes('700 11pt "IBM Plex Sans Devanagari"') && c.includes('कखग'))).toBe(true)
    } finally {
      if (originalFonts) {
        Object.defineProperty(document, 'fonts', originalFonts)
      } else {
        delete (document as { fonts?: unknown }).fonts
      }
    }
  })

  it('defaults to clean B&W style, plain white paper, compact flow layout, and end answer key', () => {
    expect(html).toContain('data-pdf-style="clean"')
    expect(html).toContain('data-pdf-paper="plain"')
    expect(html).toContain('data-pdf-layout="compact"')
    expect(html).toContain('ai-print-hand')
    expect(html).toContain('ai-print-sticky')
    expect(html).toContain('ai-print-omr')
    expect(html).toContain('ai-print-check')
    expect(html).toContain('id="note-print-answer-key"')
    expect(html.indexOf('id="note-print-answer-key"')).toBeGreaterThan(html.indexOf('प्रश्न 2.'))
  })

  it('supports inline MCQ answers, handwritten style, ruled B&W paper, and topic-pages layout without timestamps', () => {
    const altHtml = renderToStaticMarkup(
      <NotesPrintSheet
        record={sampleRecord}
        options={{
          style: 'handwritten',
          paper: 'ruled',
          layout: 'topic-pages',
          answerMode: 'inline',
        }}
      />
    )
    expect(altHtml).toContain('data-pdf-style="handwritten"')
    expect(altHtml).toContain('data-pdf-paper="ruled"')
    expect(altHtml).toContain('data-pdf-layout="topic-pages"')
    expect(altHtml).not.toContain('id="note-print-answer-key"')
    expect(altHtml).toContain('उत्तर:')
    expect(altHtml).toContain('हल:')
    expect(altHtml).not.toContain('ai-print-timestamp')
    expect(altHtml).not.toContain('&amp;t=')
    expect(altHtml).not.toContain('2:00')
    expect(altHtml).not.toContain('13:20')
    expect(altHtml).not.toContain('bg-gradient-to-')
    expect(altHtml).not.toContain('#183153')
    expect(altHtml).not.toContain('#7C5E3C')
  })

  it('renders vertical arrow connectors for flow/cycle visual diagrams', () => {
    const flowRecord: NoteRecord = {
      ...sampleRecord,
      data: {
        ...sampleRecord.data,
        sections: [
          {
            ...sampleRecord.data.sections[0],
            visual: {
              kind: 'flow',
              title: 'विलय क्रम',
              steps: ['मत्स्य संघ', 'पूर्व राजस्थान', 'संयुक्त राजस्थान'],
            },
          },
        ],
      },
    }
    const flowHtml = renderToStaticMarkup(<NotesPrintSheet record={flowRecord} />)
    expect(flowHtml).toContain('ai-print-flow-step')
    expect((flowHtml.match(/↓/g) ?? []).length).toBe(2)
  })

  it('persists print options cleanly in localStorage under v2 key with clean B&W defaults', () => {
    localStorage.clear()
    expect(loadPrintOptions()).toEqual({
      style: 'clean',
      paper: 'plain',
      layout: 'compact',
      answerMode: 'key-at-end',
    })
    savePrintOptions({
      style: 'handwritten',
      paper: 'ruled',
      layout: 'topic-pages',
      answerMode: 'inline',
    })
    expect(loadPrintOptions()).toEqual({
      style: 'handwritten',
      paper: 'ruled',
      layout: 'topic-pages',
      answerMode: 'inline',
    })
  })
})
