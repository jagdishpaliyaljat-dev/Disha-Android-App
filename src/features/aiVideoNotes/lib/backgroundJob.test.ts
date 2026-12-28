// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ACTIVE_JOB_STORAGE_KEY,
  cancelBackgroundVideoNotesJob,
  clearFinishedVideoNotesJob,
  clearInterruptedVideoNotesJob,
  getInterruptedVideoNotesJob,
  getVideoNotesJobSnapshot,
  startBackgroundVideoNotesJob,
  subscribeVideoNotesJob,
} from './backgroundJob'

vi.mock('./engine', async () => {
  const actual = await vi.importActual<typeof import('./engine')>('./engine')
  return {
    ...actual,
    saveNote: vi.fn(async (data) => ({
      id: 'note_bg_1',
      videoId: data.videoId,
      data,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      origin: 'local' as const,
    })),
    generateNotesViaGateway: vi.fn(
      (_input, onProgress?: (done: number, total: number) => void) =>
        new Promise((resolve, reject) => {
          onProgress?.(0, 3)
          const t1 = setTimeout(() => onProgress?.(1, 3), 20)
          const t2 = setTimeout(
            () =>
              resolve({
                schemaVersion: 1,
                videoId: 'dQw4w9WgXcQ',
                title: 'Background Lecture',
                channel: 'Disha',
                thumbnail: '',
                durationSec: 600,
                language: 'hi',
                style: 'detailed',
                overview: 'Test',
                sections: [{ heading: 'Sec 1', startTime: 0, points: ['Point 1'] }],
                summary: ['Line 1'],
                mcqs: [],
                transcriptSource: 'mock',
                createdAt: new Date().toISOString(),
              }),
            50
          )
          _input.signal?.addEventListener('abort', () => {
            clearTimeout(t1)
            clearTimeout(t2)
            reject(new Error('Generation cancelled'))
          })
        })
    ),
  }
})

describe('AI Video Notes background job runner', () => {
  beforeEach(() => {
    localStorage.clear()
    clearFinishedVideoNotesJob()
  })

  afterEach(() => {
    cancelBackgroundVideoNotesJob()
    clearFinishedVideoNotesJob()
    localStorage.clear()
  })

  it('keeps running after subscriber unmounts and delivers completed record on resubscribe', async () => {
    const snapshots: string[] = []
    const unsub1 = subscribeVideoNotesJob((s) => snapshots.push(s.status))

    startBackgroundVideoNotesJob({
      videoId: 'dQw4w9WgXcQ',
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      title: 'Background Lecture',
      options: { language: 'hi', style: 'detailed', mcqCount: 10 },
      userId: 'u1',
      isPro: true,
    })

    expect(getVideoNotesJobSnapshot().status).toBe('running')
    // Simulate leaving the Video Notes tab (React unmount)
    unsub1()

    await new Promise((r) => setTimeout(r, 90))

    // Resubscribe after returning to the Video Notes tab
    let latest = getVideoNotesJobSnapshot()
    const unsub2 = subscribeVideoNotesJob((s) => {
      latest = s
    })
    unsub2()

    expect(latest.status).toBe('completed')
    expect(latest.record?.id).toBe('note_bg_1')
    expect(localStorage.getItem(ACTIVE_JOB_STORAGE_KEY)).toBeNull()
  })

  it('persists active job metadata and recovers fresh interrupted jobs', () => {
    localStorage.setItem(
      ACTIVE_JOB_STORAGE_KEY,
      JSON.stringify({
        videoId: 'dQw4w9WgXcQ',
        url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        title: 'Saved Lecture',
        options: { language: 'hi', style: 'detailed', mcqCount: 10 },
        startedAt: Date.now() - 60_000,
        doneChunks: 1,
        totalChunks: 3,
      })
    )

    const interrupted = getInterruptedVideoNotesJob()
    expect(interrupted?.videoId).toBe('dQw4w9WgXcQ')
    expect(interrupted?.doneChunks).toBe(1)

    clearInterruptedVideoNotesJob()
    expect(getInterruptedVideoNotesJob()).toBeNull()
  })

  it('cancels an active job and clears persisted metadata cleanly', () => {
    startBackgroundVideoNotesJob({
      videoId: 'dQw4w9WgXcQ',
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      options: { language: 'hi', style: 'short', mcqCount: 10 },
      userId: 'u1',
      isPro: true,
    })

    expect(localStorage.getItem(ACTIVE_JOB_STORAGE_KEY)).not.toBeNull()
    cancelBackgroundVideoNotesJob('Stopped')
    expect(getVideoNotesJobSnapshot().status).toBe('error')
    expect(getVideoNotesJobSnapshot().error).toBe('Stopped')
    expect(localStorage.getItem(ACTIVE_JOB_STORAGE_KEY)).toBeNull()
  })
})
