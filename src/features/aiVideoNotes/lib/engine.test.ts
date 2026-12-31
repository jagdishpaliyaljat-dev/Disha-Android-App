import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('../../../lib/supabase', () => ({
  SUPABASE_URL: 'https://test.supabase.co',
  SUPABASE_ANON_KEY: 'test-anon-key',
  supabase: {
    auth: {
      getSession: vi.fn(async () => ({ data: { session: { access_token: 'tok-123' } } })),
    },
  },
}))

import { generateNotesViaGateway } from './engine'

function makeChunkJson(tag: string, startTime: number) {
  return JSON.stringify({
    title: `Lecture ${tag}`,
    overview: `Overview ${tag}`,
    sections: [
      {
        heading: `Topic ${tag}`,
        startTime,
        points: [`Fact ${tag}`],
      },
    ],
    summary: [`Summary ${tag}`],
    mcqs: [
      {
        question: `Question ${tag}?`,
        options: ['A', 'B', 'C', 'D'],
        correctIndex: 0,
        explanation: `Because ${tag}`,
        timestamp: startTime,
        difficulty: 'easy',
      },
    ],
  })
}

function okJson(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('generateNotesViaGateway — any-length adaptive slicing', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    vi.restoreAllMocks()
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('slices captionless long video into parallel video_slice windows and merges results', async () => {
    const calls: Record<string, unknown>[] = []
    globalThis.fetch = vi.fn(async (input, init) => {
      const url = String(input)
      if (url.includes('youtube.com/oembed')) {
        return okJson({ title: 'Marathon Lecture', author_name: 'Disha Classes' })
      }
      const body = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>
      calls.push(body)
      if (body.mode === 'plan') {
        return okJson({
          hasCaptions: false,
          chunkMode: 'video_slice',
          sliceSeconds: 480,
          chunkCount: 3,
          durationSec: 1200,
          geminiAvailable: true,
        })
      }
      if (body.mode === 'video_slice') {
        const start = Number(body.startSec)
        return okJson({ text: makeChunkJson(`S${start}`, start), model: 'gemini-3.5-flash-lite' })
      }
      return okJson({ error: 'unexpected mode' }, 400)
    }) as typeof fetch

    const saved: number[] = []
    const notes = await generateNotesViaGateway(
      {
        videoId: 'vidSlice001',
        url: 'https://www.youtube.com/watch?v=vidSlice001',
        options: { language: 'hi', style: 'detailed', mcqCount: 20 },
      },
      undefined,
      undefined,
      { onChunkComplete: (idx) => saved.push(idx) }
    )

    const sliceCalls = calls.filter((c) => c.mode === 'video_slice')
    expect(sliceCalls).toHaveLength(3)
    expect(sliceCalls.map((c) => [c.startSec, c.endSec])).toEqual([
      [0, 480],
      [480, 960],
      [960, 1200],
    ])
    expect(notes.sections).toHaveLength(3)
    expect(notes.mcqs).toHaveLength(3)
    expect(saved.sort((a, b) => a - b)).toEqual([0, 1, 2])
  })

  it('auto-halves a timed-out video_slice (0-480s -> 0-240s + 240-480s) without error', async () => {
    const sliceRanges: [number, number][] = []
    globalThis.fetch = vi.fn(async (input, init) => {
      const url = String(input)
      if (url.includes('youtube.com/oembed')) {
        return okJson({ title: 'Dense Lecture', author_name: 'Disha' })
      }
      const body = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>
      if (body.mode === 'plan') {
        return okJson({
          hasCaptions: false,
          chunkMode: 'video_slice',
          sliceSeconds: 480,
          chunkCount: 1,
          durationSec: 480,
          geminiAvailable: true,
        })
      }
      if (body.mode === 'video_slice') {
        const s = Number(body.startSec)
        const e = Number(body.endSec)
        sliceRanges.push([s, e])
        if (s === 0 && e === 480) {
          return okJson({ code: 'SLICE_TIMEOUT', retrySmaller: true, error: 'timeout' }, 504)
        }
        return okJson({ text: makeChunkJson(`H${s}-${e}`, s) })
      }
      return okJson({ error: 'unexpected' }, 400)
    }) as typeof fetch

    const notes = await generateNotesViaGateway({
      videoId: 'vidSplit002',
      url: 'https://www.youtube.com/watch?v=vidSplit002',
      options: { language: 'hi', style: 'detailed', mcqCount: 20 },
    })

    expect(sliceRanges).toEqual([
      [0, 480],
      [0, 240],
      [240, 480],
    ])
    expect(notes.sections).toHaveLength(2)
    expect(notes.mcqs).toHaveLength(2)
  })

  it('probes slices progressively when duration is unknown and stops cleanly at endReached', async () => {
    const sliceRanges: [number, number][] = []
    globalThis.fetch = vi.fn(async (input, init) => {
      const url = String(input)
      if (url.includes('youtube.com/oembed')) {
        return okJson({ title: 'Unknown Length Video', author_name: 'Disha' })
      }
      const body = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>
      if (body.mode === 'plan') {
        return okJson({
          hasCaptions: false,
          chunkMode: 'probe_slice',
          sliceSeconds: 480,
          chunkCount: 0,
          durationSec: 0,
          geminiAvailable: true,
        })
      }
      if (body.mode === 'video_slice') {
        const s = Number(body.startSec)
        const e = Number(body.endSec)
        sliceRanges.push([s, e])
        if (s >= 960) return okJson({ endReached: true, startSec: s, endSec: e })
        return okJson({ text: makeChunkJson(`P${s}`, s) })
      }
      return okJson({ error: 'unexpected' }, 400)
    }) as typeof fetch

    const notes = await generateNotesViaGateway({
      videoId: 'vidProbe003',
      url: 'https://www.youtube.com/watch?v=vidProbe003',
      options: { language: 'hinglish', style: 'short', mcqCount: 'auto' },
    })

    expect(sliceRanges).toEqual([
      [0, 480],
      [480, 960],
      [960, 1440],
    ])
    expect(notes.sections).toHaveLength(2)
    expect(notes.mcqs).toHaveLength(2)
    expect(notes.durationSec).toBe(0)
  })

  it('auto-halves a truncated transcript chunk into subIndex 0 and 1', async () => {
    const chunkCalls: Array<{ idx: number; subIndex?: number; subTotal?: number }> = []
    globalThis.fetch = vi.fn(async (input, init) => {
      const url = String(input)
      if (url.includes('youtube.com/oembed')) {
        return okJson({ title: 'Long Captioned Class', author_name: 'Disha' })
      }
      const body = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>
      if (body.mode === 'plan') {
        return okJson({
          hasCaptions: true,
          chunkMode: 'transcript',
          chunkCount: 1,
          chunkMinutes: 10,
          durationSec: 600,
          geminiAvailable: true,
        })
      }
      if (body.mode === 'chunk') {
        const idx = Number(body.chunkIndex)
        const subIndex = body.subIndex as number | undefined
        const subTotal = body.subTotal as number | undefined
        chunkCalls.push({ idx, subIndex, subTotal })
        if (!subTotal || subTotal === 1) {
          return okJson({ code: 'OUTPUT_TRUNCATED', retrySmaller: true, error: 'cut' }, 502)
        }
        return okJson({ text: makeChunkJson(`T${idx}_${subIndex}`, (subIndex || 0) * 300) })
      }
      return okJson({ error: 'unexpected' }, 400)
    }) as typeof fetch

    const notes = await generateNotesViaGateway({
      videoId: 'vidTrans004',
      url: 'https://www.youtube.com/watch?v=vidTrans004',
      options: { language: 'hi', style: 'detailed', mcqCount: 20 },
    })

    expect(chunkCalls).toEqual([
      { idx: 0, subIndex: undefined, subTotal: undefined },
      { idx: 0, subIndex: 0, subTotal: 2 },
      { idx: 0, subIndex: 1, subTotal: 2 },
    ])
    expect(notes.sections).toHaveLength(2)
    expect(notes.mcqs).toHaveLength(2)
  })

  it('falls back cleanly to full mode with afterSliceFallback and aborts sibling slices on VIDEO_SLICE_UNSUPPORTED', async () => {
    const calls: Record<string, unknown>[] = []
    let savedCount = 0
    globalThis.fetch = vi.fn(async (input, init) => {
      const url = String(input)
      if (url.includes('youtube.com/oembed')) {
        return okJson({ title: 'Fallback Video', author_name: 'Disha' })
      }
      const body = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>
      calls.push(body)
      if (body.mode === 'plan') {
        return okJson({
          hasCaptions: false,
          chunkMode: 'video_slice',
          sliceSeconds: 480,
          chunkCount: 2,
          durationSec: 900,
          geminiAvailable: true,
        })
      }
      if (body.mode === 'video_slice') {
        if (body.startSec === 0) {
          return okJson({ code: 'VIDEO_SLICE_UNSUPPORTED', error: 'videoMetadata unsupported' }, 422)
        }
        await new Promise((r) => setTimeout(r, 30))
        return okJson({ text: makeChunkJson('SLOW', 480) })
      }
      return okJson({ text: makeChunkJson('FULL', 0) })
    }) as typeof fetch

    const notes = await generateNotesViaGateway(
      {
        videoId: 'vidFallb005',
        url: 'https://www.youtube.com/watch?v=vidFallb005',
        options: { language: 'hi', style: 'short', mcqCount: 10 },
      },
      undefined,
      undefined,
      { onChunkComplete: () => { savedCount++ } }
    )

    const sliceCalls = calls.filter((c) => c.mode === 'video_slice')
    expect(sliceCalls.every((c) => !c.allowEndReached)).toBe(true)
    const fullCall = calls.find((c) => !c.mode || c.mode === 'full')
    expect(fullCall).toBeDefined()
    expect(fullCall?.afterSliceFallback).toBe(true)
    expect(savedCount).toBe(0)
    expect(notes.sections).toHaveLength(1)
    expect(notes.mcqs).toHaveLength(1)
  })

  it('ignores saved partial chunks when initialChunkMode does not match current mode', async () => {
    const calledSlices: number[] = []
    globalThis.fetch = vi.fn(async (input, init) => {
      const url = String(input)
      if (url.includes('youtube.com/oembed')) {
        return okJson({ title: 'Resume Mismatch', author_name: 'Disha' })
      }
      const body = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>
      if (body.mode === 'plan') {
        return okJson({
          hasCaptions: false,
          chunkMode: 'video_slice',
          sliceSeconds: 480,
          chunkCount: 2,
          durationSec: 900,
          geminiAvailable: true,
        })
      }
      if (body.mode === 'video_slice') {
        calledSlices.push(Number(body.startSec))
        return okJson({ text: makeChunkJson(`V${body.startSec}`, Number(body.startSec)) })
      }
      return okJson({ error: 'unexpected' }, 400)
    }) as typeof fetch

    const notes = await generateNotesViaGateway(
      {
        videoId: 'vidMismatch006',
        url: 'https://www.youtube.com/watch?v=vidMismatch006',
        options: { language: 'hi', style: 'detailed', mcqCount: 20 },
      },
      undefined,
      undefined,
      {
        initialChunks: { 0: JSON.parse(makeChunkJson('STALE_TRANSCRIPT', 0)) },
        initialChunkMode: 'transcript',
      }
    )

    expect(calledSlices.sort((a, b) => a - b)).toEqual([0, 480])
    expect(notes.sections).toHaveLength(2)
  })

  it('sends allowEndReached=true only in probe_slice mode', async () => {
    const allowFlags: boolean[] = []
    globalThis.fetch = vi.fn(async (input, init) => {
      const url = String(input)
      if (url.includes('youtube.com/oembed')) {
        return okJson({ title: 'Probe Flag', author_name: 'Disha' })
      }
      const body = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>
      if (body.mode === 'plan') {
        return okJson({
          hasCaptions: false,
          chunkMode: 'probe_slice',
          sliceSeconds: 480,
          chunkCount: 0,
          durationSec: 0,
          geminiAvailable: true,
        })
      }
      if (body.mode === 'video_slice') {
        allowFlags.push(Boolean(body.allowEndReached))
        if (Number(body.startSec) >= 480) return okJson({ endReached: true })
        return okJson({ text: makeChunkJson('ONLY', 0) })
      }
      return okJson({ error: 'unexpected' }, 400)
    }) as typeof fetch

    await generateNotesViaGateway({
      videoId: 'vidFlag007',
      url: 'https://www.youtube.com/watch?v=vidFlag007',
      options: { language: 'hi', style: 'short', mcqCount: 10 },
    })

    expect(allowFlags).toEqual([true, true])
  })
})
