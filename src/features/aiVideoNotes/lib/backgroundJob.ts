/**
 * Module-level background runner for AI Video Notes generation.
 *
 * Keeps generation, AbortController, wall-clock timers, IndexedDB save,
 * coin deduction, Screen Wake Lock, and completion notifications completely
 * outside React component state so switching in-app tabs, minimizing the
 * browser, or locking the screen never cancels or loses progress.
 */

import { calculateVideoCoinCost, getVideoNotesCoinRules, spendVideoNotesCoinsAsync } from './coins'
import { buildDemoNotes, generateNotesViaGateway, saveNote } from './engine'
import { sleep } from './format'
import { kvGet, kvRemove, kvSet } from './localdb'
import type { GenerateOptions, NoteRecord } from './types'

export const ACTIVE_JOB_STORAGE_KEY = 'disha_video_notes_active_job_v1'
export const PARTIAL_CHUNKS_KV_KEY = 'active_job_chunks_v1'
export const VIDEO_NOTES_JOB_EVENT = 'disha_video_notes_job_event'

const INTERRUPTED_MAX_AGE_MS = 30 * 60 * 1000
const MAX_STEP_INDEX = 3
// Realistic wall-clock thresholds so the UI doesn't rush to the final step in 8s
const STEP_THRESHOLDS_SEC = [0, 3, 12, 28] as const

export type VideoNotesJobStatus = 'idle' | 'running' | 'completed' | 'error'

export interface SavedPartialChunks {
  videoId: string
  language: GenerateOptions['language']
  style: GenerateOptions['style']
  mcqCount: GenerateOptions['mcqCount']
  chunkMode?: 'transcript' | 'video_slice' | 'probe_slice' | 'full'
  sliceSeconds?: number
  totalChunks: number
  chunks: Record<number, Record<string, unknown>>
  updatedAt: number
}

export interface VideoNotesJobSnapshot {
  status: VideoNotesJobStatus
  jobId: string | null
  videoId?: string
  url?: string
  title?: string
  channel?: string
  options?: GenerateOptions
  isDemo: boolean
  startedAt: number | null
  elapsedSec: number
  step: number
  doneChunks: number
  totalChunks: number
  resumedChunks: number
  chunkProgress: string | null
  record: NoteRecord | null
  notice: string | null
  error: string | null
}

export interface PersistedVideoNotesJob {
  videoId: string
  url: string
  title?: string
  channel?: string
  options: GenerateOptions
  startedAt: number
  doneChunks: number
  totalChunks: number
}

export interface StartVideoNotesJobParams {
  videoId: string
  url: string
  title?: string
  channel?: string
  options: GenerateOptions
  userId: string
  isPro: boolean
  personalKey?: string
  isDemo?: boolean
  resumeFromPartial?: boolean
  estimatedDurationSec?: number
}

type Listener = (snapshot: VideoNotesJobSnapshot) => void

const IDLE_SNAPSHOT: VideoNotesJobSnapshot = {
  status: 'idle',
  jobId: null,
  isDemo: false,
  startedAt: null,
  elapsedSec: 0,
  step: 0,
  doneChunks: 0,
  totalChunks: 0,
  resumedChunks: 0,
  chunkProgress: null,
  record: null,
  notice: null,
  error: null,
}

let state: VideoNotesJobSnapshot = { ...IDLE_SNAPSHOT }
let abortController: AbortController | null = null
let tickTimer: number | null = null
let wakeLockSentinel: { release: () => Promise<void> } | null = null
let listenersInitialized = false
const listeners = new Set<Listener>()

function emit() {
  const snap = getVideoNotesJobSnapshot()
  for (const listener of listeners) {
    try {
      listener(snap)
    } catch {
      /* ignore subscriber errors */
    }
  }
}

function computeElapsedAndStep(startedAt: number | null, currentStep: number, doneChunks: number, totalChunks: number) {
  if (!startedAt) return { elapsedSec: 0, step: currentStep }
  const elapsedSec = Math.max(0, Math.floor((Date.now() - startedAt) / 1000))
  let timedStep = 0
  for (let i = STEP_THRESHOLDS_SEC.length - 1; i >= 0; i--) {
    if (elapsedSec >= STEP_THRESHOLDS_SEC[i]) {
      timedStep = i
      break
    }
  }
  let nextStep = Math.max(currentStep, timedStep)
  if (totalChunks > 1 && doneChunks > 0) {
    const ratio = doneChunks / totalChunks
    const chunkStep = ratio >= 0.85 ? 3 : ratio >= 0.45 ? 2 : 1
    nextStep = Math.max(nextStep, chunkStep)
  }
  return { elapsedSec, step: Math.min(MAX_STEP_INDEX, nextStep) }
}

function persistActiveJob(job: PersistedVideoNotesJob | null) {
  if (typeof localStorage === 'undefined') return
  try {
    if (!job) {
      localStorage.removeItem(ACTIVE_JOB_STORAGE_KEY)
    } else {
      localStorage.setItem(ACTIVE_JOB_STORAGE_KEY, JSON.stringify(job))
    }
  } catch {
    /* ignore storage quota errors */
  }
}

export function getInterruptedVideoNotesJob(): PersistedVideoNotesJob | null {
  if (state.status === 'running') return null
  if (typeof localStorage === 'undefined') return null
  try {
    const raw = localStorage.getItem(ACTIVE_JOB_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as PersistedVideoNotesJob
    if (!parsed?.videoId || !parsed?.url || !parsed?.options || !parsed?.startedAt) {
      localStorage.removeItem(ACTIVE_JOB_STORAGE_KEY)
      return null
    }
    if (Date.now() - parsed.startedAt > INTERRUPTED_MAX_AGE_MS) {
      localStorage.removeItem(ACTIVE_JOB_STORAGE_KEY)
      return null
    }
    return parsed
  } catch {
    return null
  }
}

export async function getSavedPartialChunks(
  videoId: string,
  options: GenerateOptions
): Promise<SavedPartialChunks | null> {
  try {
    const saved = await kvGet<SavedPartialChunks | null>(PARTIAL_CHUNKS_KV_KEY, null)
    if (!saved || !saved.chunks || typeof saved.chunks !== 'object') return null
    if (saved.videoId !== videoId) return null
    if (
      saved.language !== options.language ||
      saved.style !== options.style ||
      saved.mcqCount !== options.mcqCount
    ) {
      return null
    }
    if (!saved.updatedAt || Date.now() - saved.updatedAt > INTERRUPTED_MAX_AGE_MS) {
      await kvRemove(PARTIAL_CHUNKS_KV_KEY)
      return null
    }
    return saved
  } catch {
    return null
  }
}

export async function clearSavedPartialChunks(): Promise<void> {
  try {
    await kvRemove(PARTIAL_CHUNKS_KV_KEY)
  } catch {
    /* ignore */
  }
}

export function clearInterruptedVideoNotesJob() {
  persistActiveJob(null)
  void clearSavedPartialChunks()
}

async function acquireWakeLock() {
  if (typeof navigator === 'undefined') return
  try {
    const wl = (navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> }
    }).wakeLock
    if (!wl || wakeLockSentinel) return
    if (typeof document !== 'undefined' && document.hidden) return
    wakeLockSentinel = await wl.request('screen')
  } catch {
    /* Wake Lock is optional / unsupported on some WebViews */
  }
}

async function releaseWakeLock() {
  const sentinel = wakeLockSentinel
  wakeLockSentinel = null
  if (!sentinel) return
  try {
    await sentinel.release()
  } catch {
    /* ignore */
  }
}

function stopTicker() {
  if (tickTimer !== null && typeof window !== 'undefined') {
    window.clearInterval(tickTimer)
  }
  tickTimer = null
}

function syncWallClock() {
  if (state.status !== 'running' || !state.startedAt) return
  const { elapsedSec, step } = computeElapsedAndStep(
    state.startedAt,
    state.step,
    state.doneChunks,
    state.totalChunks
  )
  if (elapsedSec !== state.elapsedSec || step !== state.step) {
    state = { ...state, elapsedSec, step }
    emit()
  }
}

function startTicker() {
  stopTicker()
  if (typeof window === 'undefined') return
  tickTimer = window.setInterval(syncWallClock, 1000)
}

function ensureLifecycleListeners() {
  if (listenersInitialized || typeof window === 'undefined' || typeof document === 'undefined') return
  listenersInitialized = true
  const onResume = () => {
    syncWallClock()
    if (!document.hidden && state.status === 'running') {
      void acquireWakeLock()
    }
  }
  document.addEventListener('visibilitychange', onResume)
  window.addEventListener('focus', onResume)
  window.addEventListener('pageshow', onResume)
}

function dispatchJobEvent(detail: { type: 'completed' | 'error'; title: string; message: string; videoId?: string }) {
  if (typeof window === 'undefined') return
  try {
    window.dispatchEvent(new CustomEvent(VIDEO_NOTES_JOB_EVENT, { detail }))
  } catch {
    /* ignore */
  }
  // If the tab is hidden and notification permission is already granted, show a quiet OS alert.
  try {
    if (
      typeof document !== 'undefined' &&
      document.hidden &&
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted'
    ) {
      new Notification(detail.title, {
        body: detail.message,
        icon: '/brand-logo.png',
        tag: 'disha-video-notes-job',
      })
    }
  } catch {
    /* ignore */
  }
}

export function getVideoNotesJobSnapshot(): VideoNotesJobSnapshot {
  if (state.status === 'running' && state.startedAt) {
    const { elapsedSec, step } = computeElapsedAndStep(
      state.startedAt,
      state.step,
      state.doneChunks,
      state.totalChunks
    )
    return { ...state, elapsedSec, step }
  }
  return { ...state }
}

export function subscribeVideoNotesJob(listener: Listener): () => void {
  ensureLifecycleListeners()
  listeners.add(listener)
  listener(getVideoNotesJobSnapshot())
  return () => {
    listeners.delete(listener)
  }
}

export function cancelBackgroundVideoNotesJob(message = 'नोट्स बनाना रोक दिया गया।') {
  if (state.status !== 'running') return
  abortController?.abort()
  abortController = null
  stopTicker()
  void releaseWakeLock()
  persistActiveJob(null)
  void clearSavedPartialChunks()
  state = {
    ...state,
    status: 'error',
    error: message,
    chunkProgress: null,
  }
  emit()
}

export function clearFinishedVideoNotesJob() {
  if (state.status === 'running') return
  state = { ...IDLE_SNAPSHOT }
  emit()
}

export function startBackgroundVideoNotesJob(params: StartVideoNotesJobParams): void {
  ensureLifecycleListeners()
  if (state.status === 'running') {
    abortController?.abort()
  }

  const controller = new AbortController()
  abortController = controller
  const startedAt = Date.now()
  const jobId = `vnj_${startedAt}_${Math.random().toString(36).slice(2, 7)}`
  const isDemo = Boolean(params.isDemo)

  state = {
    status: 'running',
    jobId,
    videoId: isDemo ? undefined : params.videoId,
    url: params.url,
    title: params.title,
    channel: params.channel,
    options: params.options,
    isDemo,
    startedAt,
    elapsedSec: 0,
    step: 0,
    doneChunks: 0,
    totalChunks: 0,
    resumedChunks: 0,
    chunkProgress: null,
    record: null,
    notice: null,
    error: null,
  }

  if (!isDemo) {
    persistActiveJob({
      videoId: params.videoId,
      url: params.url,
      title: params.title,
      channel: params.channel,
      options: params.options,
      startedAt,
      doneChunks: 0,
      totalChunks: 0,
    })
  }

  startTicker()
  void acquireWakeLock()
  emit()

  const run = async () => {
    try {
      let saved: NoteRecord
      let notice: string | null = null

      if (isDemo) {
        await sleep(900)
        if (controller.signal.aborted || state.jobId !== jobId) return
        saved = await saveNote(buildDemoNotes(params.options.language))
      } else {
        let partialNotice: string | null = null
        let recoveredChunks: Record<number, Record<string, unknown>> = {}
        let recoveredChunkMode: SavedPartialChunks['chunkMode']
        let recoveredSliceSeconds: number | undefined
        if (params.resumeFromPartial) {
          const existing = await getSavedPartialChunks(params.videoId, params.options)
          if (existing?.chunks && Object.keys(existing.chunks).length > 0) {
            recoveredChunks = { ...existing.chunks }
            recoveredChunkMode = existing.chunkMode
            recoveredSliceSeconds = existing.sliceSeconds
            const recoveredCount = Object.keys(recoveredChunks).length
            state = {
              ...state,
              resumedChunks: recoveredCount,
              doneChunks: recoveredCount,
              totalChunks: Math.max(existing.totalChunks || 0, recoveredCount),
              chunkProgress: `पिछले ${recoveredCount} हिस्से सेव हैं — वहीं से जारी हो रहा है…`,
            }
            emit()
          }
        } else {
          // Fresh run clears any stale partial chunks for another video/options.
          await clearSavedPartialChunks()
        }

        let activeBufferMode: SavedPartialChunks['chunkMode'] = recoveredChunkMode
        let activeBufferSliceSec: number | undefined = recoveredSliceSeconds
        let chunkBuffer: Record<number, Record<string, unknown>> = { ...recoveredChunks }
        const notes = await generateNotesViaGateway(
          {
            videoId: params.videoId,
            url: params.url,
            options: params.options,
            signal: controller.signal,
            personalKey: params.personalKey,
            initialMeta: params.title ? { title: params.title, channel: params.channel || '' } : undefined,
          },
          (done, total) => {
            if (controller.signal.aborted || state.jobId !== jobId) return
            const chunkText =
              total > 1
                ? done === 0
                  ? `AI ${total} हिस्से एक साथ पढ़ रहा है…`
                  : `AI हिस्सा ${done}/${total} तैयार`
                : total === 0
                  ? `AI वीडियो का हिस्सा ${done} पढ़ रहा है…`
                  : 'AI नोट्स और MCQs लिख रहा है…'
            const { elapsedSec, step } = computeElapsedAndStep(startedAt, state.step, done, total)
            state = {
              ...state,
              doneChunks: done,
              totalChunks: total,
              chunkProgress: chunkText,
              elapsedSec,
              step,
            }
            persistActiveJob({
              videoId: params.videoId,
              url: params.url,
              title: params.title,
              channel: params.channel,
              options: params.options,
              startedAt,
              doneChunks: done,
              totalChunks: total,
            })
            emit()
          },
          (msg) => {
            partialNotice = msg
          },
          {
            initialChunks: Object.keys(recoveredChunks).length > 0 ? recoveredChunks : undefined,
            initialChunkMode: recoveredChunkMode,
            initialSliceSeconds: recoveredSliceSeconds,
            estimatedDurationSec: params.estimatedDurationSec,
            onChunkComplete: (chunkIndex, totalChunks, raw, meta) => {
              if (
                meta?.chunkMode &&
                ((activeBufferMode && activeBufferMode !== meta.chunkMode) ||
                  (activeBufferSliceSec && meta.sliceSeconds && activeBufferSliceSec !== meta.sliceSeconds))
              ) {
                chunkBuffer = {}
              }
              if (meta?.chunkMode) activeBufferMode = meta.chunkMode
              if (meta?.sliceSeconds) activeBufferSliceSec = meta.sliceSeconds
              chunkBuffer[chunkIndex] = raw
              void kvSet(PARTIAL_CHUNKS_KV_KEY, {
                videoId: params.videoId,
                language: params.options.language,
                style: params.options.style,
                mcqCount: params.options.mcqCount,
                chunkMode: activeBufferMode,
                sliceSeconds: activeBufferSliceSec,
                totalChunks,
                chunks: { ...chunkBuffer },
                updatedAt: Date.now(),
              } satisfies SavedPartialChunks)
            },
          }
        )

        if (controller.signal.aborted || state.jobId !== jobId) return
        saved = await saveNote(notes)
        if (!params.isPro && !params.personalKey?.trim() && getVideoNotesCoinRules().requireCoins) {
          const cost = calculateVideoCoinCost(saved.data.durationSec)
          const { spent, remaining } = await spendVideoNotesCoinsAsync(cost, params.userId, saved.videoId)
          notice = partialNotice
            ? `${partialNotice} • ${spent} coin used (Balance: ${remaining})`
            : `Notes ready! ${spent} coin used • Balance: ${remaining} coins`
        } else {
          notice = partialNotice || 'Notes ready — saved offline on your device.'
        }
      }

      if (state.jobId !== jobId) return
      abortController = null
      stopTicker()
      void releaseWakeLock()
      persistActiveJob(null)
      void clearSavedPartialChunks()
      state = {
        ...state,
        status: 'completed',
        step: MAX_STEP_INDEX,
        elapsedSec: Math.max(0, Math.floor((Date.now() - startedAt) / 1000)),
        record: saved,
        notice,
        error: null,
        chunkProgress: null,
      }
      emit()
      dispatchJobEvent({
        type: 'completed',
        title: 'Video Notes तैयार!',
        message: saved.data.title || 'आपके नोट्स और MCQ पढ़ने के लिए तैयार हैं।',
        videoId: saved.videoId,
      })
    } catch (err) {
      if (state.jobId !== jobId || controller.signal.aborted) return
      abortController = null
      stopTicker()
      void releaseWakeLock()
      // Preserve ACTIVE_JOB_STORAGE_KEY + partial chunks when chunks were already saved
      // so the user can resume seamlessly without re-generating completed parts!
      const savedCount = state.doneChunks
      if (state.totalChunks <= 1 || savedCount <= 0) {
        persistActiveJob(null)
      }
      const msg = err instanceof Error ? err.message : 'कुछ गलत हो गया। दोबारा कोशिश करो।'
      state = {
        ...state,
        status: 'error',
        error: msg,
        chunkProgress: null,
      }
      emit()
      dispatchJobEvent({
        type: 'error',
        title: 'Video Notes रुक गया',
        message: msg,
        videoId: params.videoId,
      })
    }
  }

  void run()
}
