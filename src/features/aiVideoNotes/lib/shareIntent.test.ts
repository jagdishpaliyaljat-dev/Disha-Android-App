// @vitest-environment jsdom
import { describe, expect, it, beforeEach } from 'vitest'
import {
  checkWebShareTargetParams,
  consumePendingSharedYouTube,
  extractYouTubeUrlFromText,
} from './shareIntent'
import { estimateProcessingSeconds, findCachedNote, saveNote } from './engine'
import { kvClearAll } from './localdb'

describe('AI Video Notes Share Intent & Estimates', () => {
  beforeEach(() => {
    sessionStorage.clear()
    window.history.replaceState({}, '', '/')
  })

  it('extracts YouTube URLs from typical Android YouTube share strings', () => {
    const shared = extractYouTubeUrlFromText('Rajasthan History Marathon https://youtu.be/dQw4w9WgXcQ?si=abc123')
    expect(shared?.videoId).toBe('dQw4w9WgXcQ')
    expect(shared?.url).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ')
    expect(shared?.title).toBe('Rajasthan History Marathon')
  })

  it('extracts Shorts and watch URLs with trailing punctuation stripped', () => {
    const shorts = extractYouTubeUrlFromText('Check this: https://youtube.com/shorts/abcDE_12345!')
    expect(shorts?.videoId).toBe('abcDE_12345')
    expect(shorts?.url).toBe('https://www.youtube.com/watch?v=abcDE_12345')
  })

  it('returns null for non-YouTube shared text', () => {
    expect(extractYouTubeUrlFromText('Hello world https://example.com/page')).toBeNull()
    expect(extractYouTubeUrlFromText('')).toBeNull()
  })

  it('reads and cleans PWA share_target query parameters', () => {
    window.history.replaceState(
      {},
      '',
      '/?shared=1&text=RAS%20Class%20https%3A%2F%2Fyoutu.be%2FdQw4w9WgXcQ&title=RAS'
    )
    const result = checkWebShareTargetParams()
    expect(result?.videoId).toBe('dQw4w9WgXcQ')
    expect(window.location.search).toBe('')
    expect(consumePendingSharedYouTube()).toBeNull()
  })

  it('computes sensible time estimates scaling with duration, chunks, style, and MCQs', () => {
    const shortEst = estimateProcessingSeconds({ durationSec: 600, style: 'short', mcqCount: 10 })
    const longEst = estimateProcessingSeconds({ durationSec: 3600, chunkCount: 5, style: 'detailed', mcqCount: 30 })
    expect(shortEst.minSec).toBeGreaterThanOrEqual(12)
    expect(shortEst.maxSec).toBeGreaterThan(shortEst.minSec)
    expect(longEst.maxSec).toBeGreaterThan(shortEst.maxSec)
  })

  it('matches cached notes accurately by requested MCQ count', async () => {
    await kvClearAll()
    await saveNote({
      schemaVersion: 1,
      videoId: 'dQw4w9WgXcQ',
      title: 'Test Lecture',
      language: 'hi',
      style: 'detailed',
      overview: 'Overview text for test lecture.',
      sections: [{ heading: 'Sec 1', startTime: 0, points: ['Point 1'] }],
      summary: ['Summary line 1'],
      mcqs: Array.from({ length: 10 }, (_, i) => ({
        question: `Question ${i + 1}?`,
        options: ['A', 'B', 'C', 'D'],
        correctIndex: 0,
        explanation: 'Explanation text.',
        timestamp: i * 10,
      })),
    })

    expect(await findCachedNote('dQw4w9WgXcQ', 'hi', 'detailed', 10)).not.toBeNull()
    expect(await findCachedNote('dQw4w9WgXcQ', 'hi', 'detailed', 'auto')).not.toBeNull()
    expect(await findCachedNote('dQw4w9WgXcQ', 'hi', 'detailed', 30)).toBeNull()
    await kvClearAll()
  })
})
