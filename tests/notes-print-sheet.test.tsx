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
          'सरदार वल्लभभाई पटेल के नेतृत्व में रियासती विभाग का गठन 5 जुलाई 1947 को हुआ।',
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
        yaadRakho: ['एकीकरण कुल 7 चरणों में पूरा हुआ।', 'कुल समय 8 वर्ष 7 माह 14 दिन लगा।'],
        examTip: 'तिथि और राजप्रमुख से जुड़ा मिलान प्रश्न बार-बार पूछा जाता है।',
      },
      {
        heading: 'संयुक्त एवं बृहद् राजस्थान',
        startTime: 610,
        points: ['चौथे चरण में जयपुर, जोधपुर, जैसलमेर और बीकानेर का विलय अनुच्छेद 1 के अंतर्गत हुआ।'],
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

describe('Unified Colourful Handmade Student Notes (Digital + A4 PDF)', () => {
  const printHtml = renderToStaticMarkup(<NotesPrintSheet record={sampleRecord} />)
  const digitalHtml = renderToStaticMarkup(
    <NotesView
      record={sampleRecord}
      onBack={() => {}}
      onPractice={() => {}}
      onPrint={() => {}}
    />,
  )

  it('infers exam labels from title and falls back to RPSC / RSSB', () => {
    expect(inferExamLabel('राजस्थान इतिहास — RPSC RAS Prelims')).toBe('RPSC RAS')
    expect(inferExamLabel('Rajasthan CET Geography Marathon')).toBe('RSSB CET')
    expect(inferExamLabel('REET Level 2 Science')).toBe('REET (RPSC / RSSB)')
    expect(inferExamLabel('राजस्थान की प्रमुख नदियाँ')).toBe('RPSC / RSSB')
  })

  it('strips trailing channel suffixes and video framing phrases strictly for PDF notes', () => {
    expect(cleanPrintTitle('15 Minutes to Reset Your Life — ABrainoConscious', 'ABrainoConscious')).toBe(
      '15 Minutes to Reset Your Life',
    )
    expect(stripVideoReferences('इस वीडियो में बताया गया है कि नींद आवश्यक है।', 'ABrainoConscious')).toBe(
      'नींद आवश्यक है।',
    )
    expect(stripVideoReferences('यस वीडियो में मुख्य नियम हैं — ABrainoConscious', 'ABrainoConscious')).toBe(
      'इन नोट्स में मुख्य नियम हैं',
    )
    expect(stripVideoReferences('वीडियो के प्रश्न', 'ABrainoConscious')).toBe('महत्वपूर्ण प्रश्नोत्तर')
    expect(stripVideoReferences('YouTube वीडियो देखें →', 'ABrainoConscious')).toBe('')
  })

  it('renders colourful handmade student cover, ruled paper, sticky notes, and highlights in PDF with ZERO video references', () => {
    expect(printHtml).toContain('ai-handmade-sheet')
    expect(printHtml).toContain('data-font-mode="hybrid"')
    expect(printHtml).toContain('data-paper="ruled"')
    expect(printHtml).toContain('data-layout="compact"')
    expect(printHtml).toContain('hm-title-swash')
    expect(printHtml).toContain('hm-sticky')
    expect(printHtml).toContain('hm-tape')
    expect(printHtml).toContain('hm-hl-yellow')
    expect(printHtml).toContain('hm-hl-green')
    expect(printHtml).toContain('hm-hl-pink')
    expect(printHtml).toContain('DishaPYQ · हस्तलिखित नोट्स')
    expect(printHtml).toContain('राजस्थान का एकीकरण (RPSC RAS &amp; CET विशेष)')
    expect(printHtml).toContain('महत्वपूर्ण प्रश्नोत्तर')
    expect(printHtml).toContain('RPSC RAS')
    expect(printHtml).toContain('2 विषय')
    expect(printHtml).toContain('एक नज़र में (विषय सूची)')
    expect(printHtml).toContain('href="#note-print-sec-0"')
    expect(printHtml).toContain('href="#note-print-mcqs"')
    expect(printHtml).toContain('href="#note-print-revision"')

    // Strictly ZERO video info or timestamps in PDF
    expect(printHtml).not.toContain('— Disha Classes')
    expect(printHtml).not.toContain('Disha Classes')
    expect(printHtml).not.toContain('YouTube')
    expect(printHtml).not.toContain('वीडियो के प्रश्न')
    expect(printHtml).not.toContain('इस वीडियो में बताया गया है')
    expect(printHtml).not.toContain('वीडियो में स्पष्ट रूप से')
    expect(printHtml).not.toContain('वीडियो में किसके लिए')
    expect(printHtml).not.toContain('hm-timestamp-pill')
    expect(printHtml).not.toContain('&amp;t=')
    expect(printHtml).not.toContain('1:05')
    expect(printHtml).not.toContain('10:10')
    expect(printHtml).not.toContain('11:30')
    expect(printHtml).not.toContain('2:00')
    expect(printHtml).not.toContain('13:20')
  })

  it('renders Digital Notes on the SAME colourful white handmade sheet WITH interactive timestamps', () => {
    expect(digitalHtml).toContain('ai-handmade-sheet')
    expect(digitalHtml).toContain('data-font-mode="hybrid"')
    expect(digitalHtml).toContain('data-paper="ruled"')
    expect(digitalHtml).toContain('hm-hl-yellow')
    expect(digitalHtml).toContain('hm-sticky')
    expect(digitalHtml).toContain('hm-timestamp-pill')
    expect(digitalHtml).toContain('1:05')
    expect(digitalHtml).toContain('10:10')
    expect(digitalHtml).toContain('11:30')
    expect(digitalHtml).toContain('tap timestamp to open video here')
    expect(digitalHtml).not.toContain('ai-digital-notes')
  })

  it('places Answer Key at end by default and supports inline/handwritten/plain/topic-pages modes', () => {
    expect(printHtml).toContain('hm-omr')
    expect(printHtml).toContain('hm-check')
    expect(printHtml).toContain('id="note-print-answer-key"')
    expect(printHtml.indexOf('id="note-print-answer-key"')).toBeGreaterThan(printHtml.indexOf('प्रश्न 2.'))

    const altHtml = renderToStaticMarkup(
      <NotesPrintSheet
        record={sampleRecord}
        options={{
          style: 'handwritten',
          paper: 'plain',
          layout: 'topic-pages',
          answerMode: 'inline',
        }}
      />,
    )
    expect(altHtml).toContain('data-font-mode="handwritten"')
    expect(altHtml).toContain('data-paper="plain"')
    expect(altHtml).toContain('data-layout="topic-pages"')
    expect(altHtml).not.toContain('id="note-print-answer-key"')
    expect(altHtml).toContain('उत्तर:')
    expect(altHtml).toContain('हल:')
    expect(altHtml).not.toContain('hm-timestamp-pill')
  })

  it('renders hand-drawn SVG arrow connectors for flow/cycle visual diagrams', () => {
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
    expect(flowHtml).toContain('L9 19.5 L14 13.2')
    expect((flowHtml.match(/L9 19\.5 L14 13\.2/g) ?? []).length).toBe(2)
  })

  it('configures unified white paper, pink margin line, highlighters, print-color-adjust, and page footer in src/index.css', () => {
    const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8')
    expect(css).toContain('.ai-handmade-sheet')
    expect(css).toContain('.dark .ai-handmade-sheet')
    expect(css).toContain('.hm-hl-yellow')
    expect(css).toContain('.hm-hl-pink')
    expect(css).toContain('.hm-hl-green')
    expect(css).toContain('.hm-hl-blue')
    expect(css).toContain('.hm-tape')
    expect(css).toContain('print-color-adjust: exact !important;')
    expect(css).toContain('content: "पृष्ठ " counter(page) " / " counter(pages);')
    expect(css).toContain("font-family: 'Kalam', 'IBM Plex Sans Devanagari'")
    expect(css).not.toContain('.ai-digital-notes')
  })

  it('precaches Kalam fonts offline in vite.config.ts', () => {
    const viteCfg = fs.readFileSync(path.resolve(process.cwd(), 'vite.config.ts'), 'utf8')
    expect(viteCfg).not.toContain('**/fonts/kalam-*.woff2')
  })

  it('preloads Kalam and IBM Plex Sans Devanagari weights before rendering/printing', async () => {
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
      expect(calls.some((c) => c.includes('700 18px "IBM Plex Sans Devanagari"'))).toBe(true)
    } finally {
      if (originalFonts) {
        Object.defineProperty(document, 'fonts', originalFonts)
      } else {
        delete (document as { fonts?: unknown }).fonts
      }
    }
  })

  it('persists print options cleanly in localStorage under v3 key with hybrid ruled defaults', () => {
    localStorage.clear()
    expect(loadPrintOptions()).toEqual({
      style: 'hybrid',
      paper: 'ruled',
      layout: 'compact',
      answerMode: 'key-at-end',
    })
    savePrintOptions({
      style: 'handwritten',
      paper: 'plain',
      layout: 'topic-pages',
      answerMode: 'inline',
    })
    expect(loadPrintOptions()).toEqual({
      style: 'handwritten',
      paper: 'plain',
      layout: 'topic-pages',
      answerMode: 'inline',
    })
  })
})
