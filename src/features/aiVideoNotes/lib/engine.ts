/**
 * AI Video Notes engine (DISHA integration of NoteTube-AI).
 *
 * - Notes/attempts/usage live ONLY on the user's device (IndexedDB via localdb).
 * - Generation goes through the existing DISHA `ai-gateway` Supabase Edge
 *   Function (action "video_notes"): the server picks a key from the Admin
 *   AI key pool, so no API key ever reaches the student app.
 * - Demo mode produces a small built-in sample so every screen can be tried
 *   before the gateway action is deployed.
 */

import { supabase, SUPABASE_URL, SUPABASE_ANON_KEY } from '../../../lib/supabase'
import { buildNotesPrompt, NOTES_RESPONSE_SCHEMA, NOTES_SYSTEM } from './ai/prompts'
import { assertNotes, normalizeGeneratedNotes } from './ai/schema'
import { kvGet, kvSet } from './localdb'
import { youtubeThumb, uid } from './format'
import { AppError, type Attempt, type GenerateOptions, type NoteRecord, type NotesData } from './types'

const NOTES_KEY = 'notes'
const ATTEMPTS_KEY = 'attempts'

export interface VideoMetaLite {
  videoId: string
  title: string
  channel: string
  thumbnail: string
}

export async function fetchVideoMeta(videoId: string): Promise<VideoMetaLite> {
  const fallback: VideoMetaLite = { videoId, title: '', channel: '', thumbnail: youtubeThumb(videoId) }
  try {
    const res = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`
    )
    if (!res.ok) return fallback
    const data = (await res.json().catch(() => null)) as { title?: string; author_name?: string } | null
    return {
      videoId,
      title: typeof data?.title === 'string' ? data.title : '',
      channel: typeof data?.author_name === 'string' ? data.author_name : '',
      thumbnail: youtubeThumb(videoId)
    }
  } catch {
    return fallback
  }
}

function extractJson(text: string): string {
  const cleaned = text.replace(/```(?:json)?/gi, '').trim()
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  const sliced = start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned
  // Strip trailing commas before closing braces/brackets and illegal control chars
  return sliced
    .replace(/,\s*([}\]])/g, '$1')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ' ')
}

export interface GenerateInput {
  videoId: string
  url: string
  options: GenerateOptions
  signal?: AbortSignal
  /** Student's own Gemini key (ApiSettings personal_keys). When present,
   *  generation goes browser-direct (NoteTube design, 9-min timeout) so
   *  long lectures work; the Admin pool path is time-limited by the
   *  Edge Function wall clock and suits shorter videos. */
  personalKey?: string
  /** Optional pre-fetched oEmbed metadata from the preview card so we skip
   *  a duplicate network round-trip before starting generation. */
  initialMeta?: { title?: string; channel?: string }
}

export type VideoChunkMode = 'transcript' | 'video_slice' | 'probe_slice' | 'full'

interface GatewayPayload {
  text?: string
  error?: string
  code?: string
  retrySmaller?: boolean
  hasCaptions?: boolean
  chunkMode?: VideoChunkMode
  sliceSeconds?: number
  geminiAvailable?: boolean
  chunkCount?: number
  chunkMinutes?: number
  durationSec?: number
  estimatedSec?: number
  unlimitedByCoins?: boolean
  endReached?: boolean
  provider?: string
  model?: string
}

class RetryableSliceError extends AppError {
  readonly reason: 'timeout' | 'truncated'
  constructor(message: string, reason: 'timeout' | 'truncated') {
    super('AI_FAILED', message)
    this.name = 'RetryableSliceError'
    this.reason = reason
  }
}

export interface VideoNotesEstimate {
  videoId: string
  hasCaptions: boolean
  chunkMode?: VideoChunkMode
  sliceSeconds?: number
  chunkCount: number
  chunkMinutes: number
  durationSec: number
  estimatedSec: number
  geminiAvailable?: boolean
}

const DEFAULT_VIDEO_SLICE_SECONDS = 480
const MIN_VIDEO_SLICE_SECONDS = 120
const MAX_PROBE_SLICES = 120 // Up to 16 hours at 8 min/slice
const estimateCache = new Map<string, { value: VideoNotesEstimate; exp: number }>()
const ESTIMATE_CACHE_TTL_MS = 5 * 60 * 1000

/**
 * Computes realistic generation time estimate (in seconds) from duration,
 * chunk count, style, and MCQ count.
 */
export function estimateProcessingSeconds(opts: {
  durationSec?: number
  chunkCount?: number
  style?: GenerateOptions['style']
  mcqCount?: GenerateOptions['mcqCount']
}): { minSec: number; maxSec: number } {
  const dur = Math.max(0, opts.durationSec || 0)
  const chunks = Math.max(0, opts.chunkCount || 0)
  const isShort = opts.style === 'short'
  const mcqNum = opts.mcqCount === 'auto' ? 30 : Number(opts.mcqCount || 20)
  const mcqFactor = mcqNum >= 30 ? 1.25 : mcqNum <= 10 ? 0.85 : 1.0
  const styleFactor = isShort ? 0.78 : 1.0

  let baseMin = 20
  let baseMax = 40
  if (chunks > 1) {
    const waves = Math.ceil(chunks / CHUNK_CONCURRENCY)
    baseMin = Math.round(waves * 18 * styleFactor * mcqFactor)
    baseMax = Math.round(waves * 32 * styleFactor * mcqFactor)
  } else if (dur > 0) {
    const mins = dur / 60
    baseMin = Math.round((14 + mins * 1.1) * styleFactor * mcqFactor)
    baseMax = Math.round((28 + mins * 2.1) * styleFactor * mcqFactor)
  }
  return {
    minSec: Math.max(12, baseMin),
    maxSec: Math.max(25, Math.max(baseMin + 10, baseMax)),
  }
}

async function gatewayPost(body: Record<string, unknown>, signal?: AbortSignal): Promise<GatewayPayload> {
  let authToken = SUPABASE_ANON_KEY
  try {
    const { data } = await supabase.auth.getSession()
    if (data?.session?.access_token) authToken = data.session.access_token
  } catch {
    /* guest mode fallback — server enforces LOGIN_REQUIRED */
  }
  let res: Response
  try {
    res = await fetch(`${SUPABASE_URL}/functions/v1/ai-gateway`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${authToken}`
      },
      signal,
      body: JSON.stringify(body)
    })
  } catch (err) {
    if (signal?.aborted) throw new AppError('AI_FAILED', 'Generation cancelled')
    throw new AppError('NETWORK', err instanceof Error ? err.message : 'Network request failed')
  }
  const payload = (await res.json().catch(() => null)) as GatewayPayload | null
  if (!res.ok) {
    const msg = payload?.error || `Notes service error (HTTP ${res.status})`
    if (payload?.code === 'LOGIN_REQUIRED' || res.status === 401) {
      throw new AppError('API_KEY_INVALID', payload?.error || 'Video Notes banane ke liye pehle login karo.')
    }
    if (payload?.code === 'INSUFFICIENT_COINS' || res.status === 402) {
      throw new AppError('RATE_LIMITED', payload?.error || 'Coins khatam ho gaye hain. Short Ad dekhkar free coins paao.')
    }
    if (payload?.code === 'OUTPUT_TRUNCATED') {
      throw new RetryableSliceError(
        payload?.error || 'Notes bahut lambe hone ke karan beech me cut gaye — Short style ya kam MCQs try karo.',
        'truncated'
      )
    }
    if (payload?.code === 'SLICE_TIMEOUT' || res.status === 546 || res.status === 504 || res.status === 408) {
      throw new RetryableSliceError(
        payload?.error || 'Video bahut lamba ya slow hai — server time limit aa gaya. Chhota lecture try karo ya apni Personal Gemini Key lagao.',
        'timeout'
      )
    }
    if (payload?.retrySmaller) {
      throw new RetryableSliceError(msg, 'timeout')
    }
    if (payload?.code === 'VIDEO_SLICE_UNSUPPORTED') {
      const err = new AppError('AI_FAILED', msg) as AppError & { sliceUnsupported?: boolean }
      err.sliceUnsupported = true
      throw err
    }
    if (res.status === 429) throw new AppError('RATE_LIMITED', msg)
    if (payload?.code === 'SERVER_AI_NOT_CONFIGURED') throw new AppError('API_KEY_INVALID', msg)
    if (payload?.code === 'VIDEO_UNSUPPORTED') throw new AppError('UNAVAILABLE', msg)
    throw new AppError('AI_FAILED', msg)
  }
  return payload ?? {}
}

function parseGatewayJson(text: string | undefined): Record<string, unknown> {
  if (!text?.trim()) throw new AppError('AI_FAILED', 'AI ne khali jawab diya. Dobara try karo.')
  try {
    return JSON.parse(extractJson(text)) as Record<string, unknown>
  } catch {
    throw new AppError('AI_FAILED', 'AI ka jawab sahi format me nahi aaya. Dobara try karo.')
  }
}

/**
 * Direct browser -> Gemini call with the student's OWN key (NoteTube design).
 * Uses `thinkingLevel: "MINIMAL"` for Gemini 3.x and `thinkingBudget: 0` for
 * older 2.5 models, with an automatic fallback retry if a model rejects
 * `thinkingConfig`. AQ/OAuth keys get one Bearer retry (NoteTube pattern).
 */
async function generateDirectWithUserKey(
  input: GenerateInput,
  prompt: string,
  meta: VideoMetaLite
): Promise<NotesData> {
  const apiKey = (input.personalKey || '').trim()
  const { language, style, mcqCount } = input.options
  const maxOutputTokens = mcqCount === 'auto' || (typeof mcqCount === 'number' && mcqCount > 30) ? 65536 : 32768
  const thinkingForModel = (model: string) =>
    /^gemini-3\./i.test(model) || model === 'gemini-flash-lite-latest'
      ? { thinkingConfig: { thinkingLevel: 'MINIMAL' } }
      : { thinkingConfig: { thinkingBudget: 0 } }
  const makeBody = (model: string, fastThinking: boolean) => JSON.stringify({
    systemInstruction: { parts: [{ text: NOTES_SYSTEM }] },
    contents: [
      { role: 'user', parts: [{ file_data: { file_uri: input.url } }, { text: prompt }] }
    ],
    generationConfig: {
      temperature: 0.35,
      topP: 0.95,
      maxOutputTokens,
      responseMimeType: 'application/json',
      responseSchema: NOTES_RESPONSE_SCHEMA,
      ...(fastThinking ? thinkingForModel(model) : {})
    }
  })
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), 540_000)
  const onAbort = () => controller.abort()
  input.signal?.addEventListener('abort', onAbort, { once: true })
  let lastMsg = 'AI ne jawab nahi diya. Dobara try karo.'
  // Prefer ultra-fast lite model for short revision notes; standard flash for detailed notes.
  const models =
    style === 'short'
      ? ['gemini-3.5-flash-lite', 'gemini-flash-latest']
      : ['gemini-flash-latest', 'gemini-3.5-flash-lite']
  try {
    for (const model of models) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`
      let body = makeBody(model, true)
      let res: Response
      try {
        res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          signal: controller.signal,
          body
        })
        if (res.status === 400) {
          const peek = (await res.clone().json().catch(() => null)) as { error?: { message?: string } } | null
          const peekMsg = peek?.error?.message || ''
          const isKey400 = /api key not valid|api_key_invalid|api key expired|api_key_service_blocked/i.test(peekMsg)
          const isToken400 = /exceeds the maximum number of tokens|input token count|context length/i.test(peekMsg)
          if (!isKey400 && !isToken400) {
            body = makeBody(model, false)
            res = await fetch(url, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
              signal: controller.signal,
              body
            })
          }
        }
        if (res.status === 400 || res.status === 401 || res.status === 403) {
          const peek = (await res.clone().json().catch(() => null)) as { error?: { message?: string } } | null
          const peekMsg = peek?.error?.message || ''
          const keyRejected = res.status !== 400 || /api key not valid|api_key_invalid|api key expired/i.test(peekMsg)
          if (keyRejected) {
            res = await fetch(url, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
              signal: controller.signal,
              body
            })
          }
        }
      } catch (err) {
        if (input.signal?.aborted) throw new AppError('AI_FAILED', 'Generation cancelled')
        if (controller.signal.aborted) {
          throw new AppError('AI_FAILED', 'AI ko bahut samay laga — chhota video try karo ya dobara try karo.')
        }
        throw new AppError('NETWORK', err instanceof Error ? err.message : 'Network request failed')
      }
      const data = (await res.json().catch(() => null)) as {
        error?: { message?: string }
        promptFeedback?: { blockReason?: string }
        candidates?: { finishReason?: string; content?: { parts?: { text?: string }[] } }[]
      } | null
      if (!res.ok) {
        lastMsg = data?.error?.message || `Gemini HTTP ${res.status}`
        if (res.status === 404 || res.status === 503) continue
        if (res.status === 401 || res.status === 403) throw new AppError('API_KEY_INVALID', lastMsg)
        if (res.status === 429) throw new AppError('RATE_LIMITED', lastMsg)
        if (res.status === 400 && /exceeds the maximum number of tokens|input token count|context length/i.test(lastMsg)) {
          throw new AppError('UNAVAILABLE', 'Yeh video single-call AI token limit se bada hai — auto-chunk mode try kiya ja raha hai.')
        }
        if (res.status === 400) {
          throw new AppError('UNAVAILABLE', 'Yeh YouTube video AI ke liye available nahi hai (private, unlisted, live stream ya unsupported ho sakta hai).')
        }
        throw new AppError('AI_FAILED', lastMsg)
      }
      if (data?.promptFeedback?.blockReason) {
        throw new AppError('AI_FAILED', `Gemini ne is video ko rok diya (${data.promptFeedback.blockReason}). Dusra video try karo.`)
      }
      const text = (data?.candidates?.[0]?.content?.parts ?? []).map((part) => part.text ?? '').join('')
      if (!text.trim()) throw new AppError('AI_FAILED', 'AI ne khali jawab diya. Dobara try karo.')
      const notes = normalizeGeneratedNotes(parseGatewayJson(text), {
        videoId: input.videoId,
        title: meta.title || 'YouTube video',
        channel: meta.channel,
        thumbnail: meta.thumbnail,
        durationSec: 0,
        language,
        style,
        mcqCount
      })
      assertNotes(notes)
      return notes
    }
    throw new AppError('AI_FAILED', lastMsg)
  } finally {
    window.clearTimeout(timer)
    input.signal?.removeEventListener('abort', onAbort)
  }
}

/** Merges per-chunk raw JSON pieces into one raw notes object for the sanitizer. */
function mergeChunkRaws(raws: Record<string, unknown>[], maxMcqs?: number): Record<string, unknown> {
  let title = ''
  let overview = ''
  const sections: unknown[] = []
  const summary: string[] = []
  const seenSummary = new Set<string>()
  const mcqs: unknown[] = []
  const seenMcq = new Set<string>()
  for (const raw of raws) {
    if (!title && typeof raw.title === 'string') title = raw.title
    if (!overview && typeof raw.overview === 'string') overview = raw.overview
    if (Array.isArray(raw.sections)) sections.push(...raw.sections)
    if (Array.isArray(raw.summary)) {
      for (const line of raw.summary) {
        if (typeof line !== 'string') continue
        const key = line.trim().toLowerCase()
        if (!key || seenSummary.has(key)) continue
        seenSummary.add(key)
        summary.push(line)
      }
    }
    if (Array.isArray(raw.mcqs)) {
      for (const mcq of raw.mcqs) {
        const q = (mcq as { question?: unknown })?.question
        if (typeof q !== 'string') continue
        const key = q.trim().toLowerCase()
        if (seenMcq.has(key)) continue
        seenMcq.add(key)
        mcqs.push(mcq)
      }
    }
  }
  const cappedMcqs = typeof maxMcqs === 'number' && maxMcqs > 0 ? mcqs.slice(0, maxMcqs) : mcqs
  return { title, overview, sections, summary: summary.slice(0, 60), mcqs: cappedMcqs }
}

const CHUNK_CONCURRENCY = 3

/**
 * Lightweight pre-generation check (no coin charge) to fetch video caption
 * availability, chunk count, and estimated duration before starting generation.
 * Silently returns null for guests, network errors, or unsupported videos.
 */
export async function estimateVideoNotesPlan(
  videoId: string,
  options: GenerateOptions,
  signal?: AbortSignal
): Promise<VideoNotesEstimate | null> {
  const cleanId = (videoId || '').trim()
  if (!/^[A-Za-z0-9_-]{11}$/.test(cleanId)) return null

  const cached = estimateCache.get(cleanId)
  if (cached && cached.exp > Date.now()) {
    return cached.value
  }

  try {
    const prompt = buildNotesPrompt({
      language: options.language,
      style: options.style,
      mcqCount: options.mcqCount,
      videoTitle: '',
      channel: '',
      durationSec: 0,
    })
    const plan = await gatewayPost(
      {
        action: 'video_notes',
        mode: 'plan',
        videoId: cleanId,
        videoUrl: `https://www.youtube.com/watch?v=${cleanId}`,
        prompt,
        systemPrompt: NOTES_SYSTEM,
        responseSchema: NOTES_RESPONSE_SCHEMA,
        maxOutputTokens: 16_384,
      },
      signal
    )
    const chunkCount = typeof plan.chunkCount === 'number' && plan.chunkCount > 0 ? Math.floor(plan.chunkCount) : 0
    const chunkMinutes = typeof plan.chunkMinutes === 'number' && plan.chunkMinutes > 0 ? Math.floor(plan.chunkMinutes) : 10
    const durationSec =
      typeof plan.durationSec === 'number' && plan.durationSec > 0
        ? Math.floor(plan.durationSec)
        : chunkCount > 0
          ? chunkCount * chunkMinutes * 60
          : 0
    const estimatedSec =
      typeof plan.estimatedSec === 'number' && plan.estimatedSec > 0
        ? Math.floor(plan.estimatedSec)
        : estimateProcessingSeconds({
            durationSec,
            chunkCount,
            style: options.style,
            mcqCount: options.mcqCount,
          }).maxSec

    const sliceSeconds =
      typeof plan.sliceSeconds === 'number' && plan.sliceSeconds >= MIN_VIDEO_SLICE_SECONDS
        ? Math.floor(plan.sliceSeconds)
        : DEFAULT_VIDEO_SLICE_SECONDS
    const chunkMode: VideoChunkMode =
      plan.chunkMode === 'transcript' ||
      plan.chunkMode === 'video_slice' ||
      plan.chunkMode === 'probe_slice' ||
      plan.chunkMode === 'full'
        ? plan.chunkMode
        : plan.hasCaptions && chunkCount > 0
          ? 'transcript'
          : 'full'

    const result: VideoNotesEstimate = {
      videoId: cleanId,
      hasCaptions: Boolean(plan.hasCaptions && chunkCount > 0),
      chunkMode,
      sliceSeconds,
      chunkCount,
      chunkMinutes,
      durationSec,
      estimatedSec,
      geminiAvailable: plan.geminiAvailable,
    }
    estimateCache.set(cleanId, { value: result, exp: Date.now() + ESTIMATE_CACHE_TTL_MS })
    return result
  } catch {
    return null
  }
}

export interface ChunkPersistenceHooks {
  /** Pre-completed raw JSON chunks recovered from a previous interrupted job. */
  initialChunks?: Record<number, Record<string, unknown>>
  /** Chunking mode that produced initialChunks — prevents mixing transcript and video_slice offsets. */
  initialChunkMode?: VideoChunkMode
  /** Slice length (seconds) that produced initialChunks. */
  initialSliceSeconds?: number
  /** Fired immediately whenever a new chunk finishes so it can be persisted. */
  onChunkComplete?: (
    chunkIndex: number,
    totalChunks: number,
    raw: Record<string, unknown>,
    meta?: { chunkMode: VideoChunkMode; sliceSeconds?: number }
  ) => void
  /** Optional known duration in seconds from pre-generation estimate. */
  estimatedDurationSec?: number
}

/**
 * One generation, orchestrated in parallel chunks when captions exist:
 * plan (in parallel with metadata) -> bounded parallel chunk calls
 * (up to 3 at once, scaled output quotas) -> merge -> sanitize.
 * Reuses any already-completed chunks when resuming an interrupted job.
 */
export async function generateNotesViaGateway(
  input: GenerateInput,
  onProgress?: (doneChunks: number, totalChunks: number) => void,
  onNotice?: (message: string) => void,
  chunkHooks?: ChunkPersistenceHooks
): Promise<NotesData> {
  const { language, style, mcqCount } = input.options
  const hasInitialMeta = Boolean(input.initialMeta?.title?.trim())
  const metaPromise: Promise<VideoMetaLite> = hasInitialMeta
    ? Promise.resolve({
        videoId: input.videoId,
        title: input.initialMeta!.title!.trim(),
        channel: (input.initialMeta?.channel || '').trim(),
        thumbnail: youtubeThumb(input.videoId)
      })
    : fetchVideoMeta(input.videoId)

  // Student's own key present: try direct first (fast, no Edge wall limit).
  // If a giant marathon video exceeds Gemini's single-video token limit,
  // seamlessly fall through to the unlimited caption-chunked path below.
  if (input.personalKey?.trim()) {
    onProgress?.(0, 1)
    const meta = await metaPromise
    const prompt = buildNotesPrompt({
      language,
      style,
      mcqCount,
      videoTitle: meta.title,
      channel: meta.channel,
      durationSec: chunkHooks?.estimatedDurationSec || 0
    })
    try {
      const notes = await generateDirectWithUserKey(input, prompt, meta)
      onProgress?.(1, 1)
      return notes
    } catch (directErr) {
      const isTokenLimit =
        directErr instanceof AppError &&
        directErr.code === 'UNAVAILABLE' &&
        /token limit|bahut lamba/i.test(directErr.message)
      if (!isTokenLimit) throw directErr
      onNotice?.('बड़ा मैराथन वीडियो मिला — ऑटो-चंक मोड में पूरे वीडियो के नोट्स बन रहे हैं!')
    }
  }

  // Keep output budget balanced inside Supabase Edge Function wall-clock limits.
  const maxOutputTokens =
    mcqCount === 'auto'
      ? 32_768
      : style === 'short' && typeof mcqCount === 'number' && mcqCount <= 20
        ? 16_384
        : 24_576
  const makeBaseBody = (promptText: string): Record<string, unknown> => ({
    action: 'video_notes',
    videoUrl: input.url,
    videoId: input.videoId,
    prompt: promptText,
    systemPrompt: NOTES_SYSTEM,
    responseSchema: NOTES_RESPONSE_SCHEMA,
    maxOutputTokens
  })

  // Kick off lightweight plan check in parallel with metadata fetch (zero waterfall).
  const placeholderPrompt = buildNotesPrompt({
    language,
    style,
    mcqCount,
    videoTitle: input.initialMeta?.title?.trim() || '',
    channel: (input.initialMeta?.channel || '').trim(),
    durationSec: 0
  })
  const cachedEstimate = estimateCache.get(input.videoId)
  const hintDurationSec =
    chunkHooks?.estimatedDurationSec && chunkHooks.estimatedDurationSec > 0
      ? Math.floor(chunkHooks.estimatedDurationSec)
      : 0
  const canUseCachedPlan = Boolean(
    cachedEstimate &&
      cachedEstimate.exp > Date.now() &&
      cachedEstimate.value.chunkMode &&
      cachedEstimate.value.geminiAvailable !== false &&
      !(hintDurationSec > 0 && cachedEstimate.value.durationSec === 0) &&
      !(hintDurationSec > 0 && cachedEstimate.value.chunkMode === 'probe_slice')
  )
  const planPromise: Promise<GatewayPayload | null> = canUseCachedPlan
    ? Promise.resolve({
        hasCaptions: cachedEstimate!.value.hasCaptions,
        chunkMode: cachedEstimate!.value.chunkMode,
        sliceSeconds: cachedEstimate!.value.sliceSeconds,
        chunkCount: cachedEstimate!.value.chunkCount,
        chunkMinutes: cachedEstimate!.value.chunkMinutes,
        durationSec: cachedEstimate!.value.durationSec,
        estimatedSec: cachedEstimate!.value.estimatedSec,
        geminiAvailable: cachedEstimate!.value.geminiAvailable,
      })
    : gatewayPost(
        {
          ...makeBaseBody(placeholderPrompt),
          mode: 'plan',
          ...(hintDurationSec > 0 ? { durationSec: hintDurationSec } : {}),
        },
        input.signal
      ).catch((err) => {
        if (err instanceof AppError && (err.code === 'RATE_LIMITED' || err.code === 'API_KEY_INVALID')) throw err
        return null
      })

  const [meta, plan] = await Promise.all([metaPromise, planPromise])
  const knownDurationSec =
    (typeof plan?.durationSec === 'number' && plan.durationSec > 0 ? Math.floor(plan.durationSec) : 0) ||
    hintDurationSec
  const sliceSeconds =
    typeof plan?.sliceSeconds === 'number' && plan.sliceSeconds >= MIN_VIDEO_SLICE_SECONDS
      ? Math.floor(plan.sliceSeconds)
      : DEFAULT_VIDEO_SLICE_SECONDS
  const effectiveChunkMode: VideoChunkMode =
    plan?.chunkMode === 'transcript' ||
    plan?.chunkMode === 'video_slice' ||
    plan?.chunkMode === 'probe_slice' ||
    plan?.chunkMode === 'full'
      ? plan.chunkMode
      : plan?.hasCaptions && typeof plan.chunkCount === 'number' && plan.chunkCount > 0
        ? 'transcript'
        : 'full'
  // Only reuse saved partial chunks if they came from the exact same mode & slice size.
  const canReusePartials =
    Boolean(chunkHooks?.initialChunks) &&
    (!chunkHooks?.initialChunkMode || chunkHooks.initialChunkMode === effectiveChunkMode) &&
    (effectiveChunkMode === 'transcript' ||
      !chunkHooks?.initialSliceSeconds ||
      chunkHooks.initialSliceSeconds === sliceSeconds)
  const savedMap = canReusePartials ? chunkHooks?.initialChunks : undefined
  const fullPrompt = buildNotesPrompt({
    language,
    style,
    mcqCount,
    videoTitle: meta.title,
    channel: meta.channel,
    durationSec: knownDurationSec
  })
  const baseBody = makeBaseBody(fullPrompt)
  const normalizeOpts = {
    videoId: input.videoId,
    title: meta.title || 'YouTube video',
    channel: meta.channel,
    thumbnail: meta.thumbnail,
    durationSec: knownDurationSec,
    language,
    style,
    mcqCount
  }

  // ---- Mode 1: Transcript-chunked (parallel + recursive half-split on timeout/truncation) ----
  if (effectiveChunkMode === 'transcript' && plan?.hasCaptions && typeof plan.chunkCount === 'number' && plan.chunkCount > 0) {
    const total = plan.chunkCount
    const raws: (Record<string, unknown> | null)[] = new Array(total).fill(null)
    const pendingIndices: number[] = []
    let reusedCount = 0

    for (let idx = 0; idx < total; idx++) {
      const recovered = savedMap?.[idx]
      if (recovered && typeof recovered === 'object' && !Array.isArray(recovered)) {
        raws[idx] = recovered
        reusedCount++
      } else {
        pendingIndices.push(idx)
      }
    }

    let doneCount = reusedCount
    onProgress?.(doneCount, total)
    if (reusedCount > 0 && pendingIndices.length > 0) {
      onNotice?.(`पिछले ${reusedCount}/${total} हिस्से सेव थे — केवल बचे हुए ${pendingIndices.length} हिस्से बन रहे हैं!`)
    }

    const chunkErrors: unknown[] = []
    let nextQueuePos = 0
    const workerCount = Math.min(CHUNK_CONCURRENCY, Math.max(1, pendingIndices.length))

    const runTranscriptSubChunk = async (
      idx: number,
      chunkPrompt: string,
      subIndex: number,
      subTotal: number,
      depth: number
    ): Promise<Record<string, unknown>> => {
      const scopedPrompt =
        subTotal > 1
          ? `${chunkPrompt}\n\nSUB-PART FOCUS: This is sub-part ${subIndex + 1} of ${subTotal} of chunk ${idx + 1}. Keep notes concise and extract only questions/facts in this sub-part.`
          : chunkPrompt
      let lastErr: unknown
      for (let attempt = 0; attempt < 2; attempt++) {
        if (input.signal?.aborted) throw new AppError('AI_FAILED', 'Generation cancelled')
        try {
          const chunkPayload = await gatewayPost(
            {
              ...makeBaseBody(scopedPrompt),
              mode: 'chunk',
              chunkIndex: idx,
              chunkCount: total,
              ...(subTotal > 1 ? { subIndex, subTotal } : {}),
            },
            input.signal
          )
          return parseGatewayJson(chunkPayload.text)
        } catch (err) {
          lastErr = err
          const nonRetryable =
            err instanceof AppError && (err.code === 'API_KEY_INVALID' || err.code === 'UNAVAILABLE')
          if (nonRetryable) throw err
          // Auto-halve oversized or timed-out transcript chunk (10 -> 5 -> 2.5 min)
          if (err instanceof RetryableSliceError && depth < 2) {
            onNotice?.(`हिस्सा ${idx + 1} बड़ा है — छोटे हिस्सों में तोड़कर बिना एरर बनाया जा रहा है...`)
            const nextSubTotal = subTotal * 2
            const left = await runTranscriptSubChunk(idx, chunkPrompt, subIndex * 2, nextSubTotal, depth + 1)
            const right = await runTranscriptSubChunk(idx, chunkPrompt, subIndex * 2 + 1, nextSubTotal, depth + 1)
            return mergeChunkRaws([left, right])
          }
          if (attempt === 1) throw err
          const isRateLimited = err instanceof AppError && err.code === 'RATE_LIMITED'
          await new Promise((r) => setTimeout(r, isRateLimited ? 2500 : 1200))
        }
      }
      throw lastErr
    }

    const worker = async () => {
      while (true) {
        if (input.signal?.aborted) throw new AppError('AI_FAILED', 'Generation cancelled')
        const qPos = nextQueuePos++
        if (qPos >= pendingIndices.length) return
        const idx = pendingIndices[qPos]
        const chunkPrompt = buildNotesPrompt({
          language,
          style,
          mcqCount,
          videoTitle: meta.title,
          channel: meta.channel,
          durationSec: knownDurationSec,
          chunkContext: { index: idx, total }
        })
        try {
          const chunkRaw = await runTranscriptSubChunk(idx, chunkPrompt, 0, 1, 0)
          raws[idx] = chunkRaw
          chunkHooks?.onChunkComplete?.(idx, total, chunkRaw, { chunkMode: 'transcript' })
        } catch (err) {
          if (input.signal?.aborted || (err instanceof AppError && err.code === 'API_KEY_INVALID')) {
            throw err
          }
          chunkErrors.push(err)
        }
        doneCount++
        onProgress?.(doneCount, total)
      }
    }

    if (pendingIndices.length > 0) {
      await Promise.all(Array.from({ length: workerCount }, () => worker()))
    }
    const goodRaws = raws.filter((r): r is Record<string, unknown> => r !== null)
    const minRequired = total >= 4 ? Math.ceil(total * 0.7) : total
    if (goodRaws.length < minRequired) {
      throw chunkErrors[0] || new AppError('AI_FAILED', 'Notes generate nahi ho sake. Dobara try karo.')
    }
    if (goodRaws.length < total) {
      const skipped = total - goodRaws.length
      onNotice?.(`${skipped} chhota hissa skip hua (timeout), baaki poore notes & MCQs taiyaar hain!`)
    }
    const notes = normalizeGeneratedNotes(
      mergeChunkRaws(goodRaws, typeof mcqCount === 'number' ? mcqCount : undefined),
      normalizeOpts
    )
    assertNotes(notes)
    return notes
  }

  // ---- Shared adaptive video-slice caller (Gemini videoMetadata startOffset/endOffset) ----
  const runVideoSliceAdaptive = async (
    startSec: number,
    endSec: number,
    slicePrompt: string,
    depth: number,
    options: { allowEndReached: boolean; signal?: AbortSignal }
  ): Promise<{ endReached: boolean; raw: Record<string, unknown> | null }> => {
    const activeSignal = options.signal ?? input.signal
    const scopedPrompt =
      depth > 0
        ? `${slicePrompt}\n\nSUB-SLICE FOCUS: Keep notes concise and cover ONLY the ${Math.floor(startSec / 60)}m${startSec % 60}s–${Math.floor(endSec / 60)}m${endSec % 60}s window.`
        : slicePrompt
    let lastErr: unknown
    for (let attempt = 0; attempt < 2; attempt++) {
      if (activeSignal?.aborted) throw new AppError('AI_FAILED', 'Generation cancelled')
      try {
        const res = await gatewayPost(
          {
            ...makeBaseBody(scopedPrompt),
            mode: 'video_slice',
            startSec,
            endSec,
            ...(options.allowEndReached ? { allowEndReached: true } : {}),
          },
          activeSignal
        )
        if (options.allowEndReached && res.endReached) {
          return { endReached: true, raw: null }
        }
        return { endReached: false, raw: parseGatewayJson(res.text) }
      } catch (err) {
        lastErr = err
        const isSliceUnsupported = Boolean((err as { sliceUnsupported?: boolean })?.sliceUnsupported)
        const nonRetryable =
          isSliceUnsupported ||
          activeSignal?.aborted ||
          (err instanceof AppError && (err.code === 'API_KEY_INVALID' || err.code === 'UNAVAILABLE'))
        if (nonRetryable) throw err
        // Auto-halve slice length on timeout/truncation (8 -> 4 -> 2 min)
        if (err instanceof RetryableSliceError && endSec - startSec > MIN_VIDEO_SLICE_SECONDS && depth < 3) {
          const mid = Math.floor((startSec + endSec) / 2)
          onNotice?.(`वीडियो का ${Math.floor(startSec / 60)}–${Math.ceil(endSec / 60)} मिनट वाला हिस्सा छोटा करके प्रोसेस किया जा रहा है...`)
          const left = await runVideoSliceAdaptive(startSec, mid, slicePrompt, depth + 1, options)
          if (left.endReached) return left
          const right = await runVideoSliceAdaptive(mid, endSec, slicePrompt, depth + 1, options)
          const pieces = [left.raw, right.raw].filter((r): r is Record<string, unknown> => r !== null)
          return {
            endReached: false,
            raw: pieces.length > 0 ? mergeChunkRaws(pieces) : null,
          }
        }
        if (attempt === 1) throw err
        const isRateLimited = err instanceof AppError && err.code === 'RATE_LIMITED'
        await new Promise((r) => setTimeout(r, isRateLimited ? 2500 : 1200))
      }
    }
    throw lastErr
  }

  let fallbackToFullFromSlice = false

  // ---- Mode 2: Captionless video slicing with known duration (parallel + resume + auto-halving) ----
  if (effectiveChunkMode === 'video_slice' && knownDurationSec > 0) {
    const slices: { startSec: number; endSec: number }[] = []
    for (let s = 0; s < knownDurationSec; s += sliceSeconds) {
      slices.push({ startSec: s, endSec: Math.min(knownDurationSec, s + sliceSeconds) })
    }
    const total = slices.length
    const raws: (Record<string, unknown> | null)[] = new Array(total).fill(null)
    const pendingIndices: number[] = []
    let reusedCount = 0

    for (let idx = 0; idx < total; idx++) {
      const recovered = savedMap?.[idx]
      if (recovered && typeof recovered === 'object' && !Array.isArray(recovered)) {
        raws[idx] = recovered
        reusedCount++
      } else {
        pendingIndices.push(idx)
      }
    }

    let doneCount = reusedCount
    onProgress?.(doneCount, total)
    if (reusedCount > 0 && pendingIndices.length > 0) {
      onNotice?.(`पिछले ${reusedCount}/${total} हिस्से सेव थे — केवल बचे हुए ${pendingIndices.length} हिस्से बन रहे हैं!`)
    } else if (total > 1) {
      onNotice?.(`बड़ा वीडियो मिला — ${total} छोटे हिस्सों में बिना टाइमआउट नोट्स बन रहे हैं!`)
    }

    const sliceAbortController = new AbortController()
    const onParentAbort = () => sliceAbortController.abort()
    input.signal?.addEventListener('abort', onParentAbort, { once: true })

    const sliceErrors: unknown[] = []
    let nextQueuePos = 0
    const workerCount = Math.min(CHUNK_CONCURRENCY, Math.max(1, pendingIndices.length))

    const worker = async () => {
      while (true) {
        if (fallbackToFullFromSlice || sliceAbortController.signal.aborted) return
        if (input.signal?.aborted) throw new AppError('AI_FAILED', 'Generation cancelled')
        const qPos = nextQueuePos++
        if (qPos >= pendingIndices.length) return
        const idx = pendingIndices[qPos]
        const { startSec, endSec } = slices[idx]
        const slicePrompt = buildNotesPrompt({
          language,
          style,
          mcqCount,
          videoTitle: meta.title,
          channel: meta.channel,
          durationSec: knownDurationSec,
          chunkContext: { index: idx, total }
        })
        try {
          const result = await runVideoSliceAdaptive(startSec, endSec, slicePrompt, 0, {
            allowEndReached: false,
            signal: sliceAbortController.signal,
          })
          if (fallbackToFullFromSlice || sliceAbortController.signal.aborted) return
          if (result.raw) {
            raws[idx] = result.raw
            chunkHooks?.onChunkComplete?.(idx, total, result.raw, {
              chunkMode: 'video_slice',
              sliceSeconds,
            })
          }
        } catch (err) {
          if ((err as { sliceUnsupported?: boolean })?.sliceUnsupported) {
            fallbackToFullFromSlice = true
            sliceAbortController.abort()
            return
          }
          if (fallbackToFullFromSlice) return
          if (
            input.signal?.aborted ||
            (err instanceof AppError && (err.code === 'API_KEY_INVALID' || err.code === 'UNAVAILABLE'))
          ) {
            throw err
          }
          sliceErrors.push(err)
        }
        if (fallbackToFullFromSlice) return
        doneCount++
        onProgress?.(doneCount, total)
      }
    }

    try {
      if (pendingIndices.length > 0) {
        await Promise.all(Array.from({ length: workerCount }, () => worker()))
      }
    } catch (err) {
      if (!fallbackToFullFromSlice) throw err
    } finally {
      input.signal?.removeEventListener('abort', onParentAbort)
    }

    if (!fallbackToFullFromSlice) {
      const goodRaws = raws.filter((r): r is Record<string, unknown> => r !== null)
      const minRequired = total >= 4 ? Math.ceil(total * 0.7) : total
      if (goodRaws.length < minRequired) {
        throw sliceErrors[0] || new AppError('AI_FAILED', 'Notes generate nahi ho sake. Dobara try karo.')
      }
      if (goodRaws.length < total) {
        const skipped = total - goodRaws.length
        onNotice?.(`${skipped} chhota hissa skip hua, baaki poore notes & MCQs taiyaar hain!`)
      }
      const notes = normalizeGeneratedNotes(
        mergeChunkRaws(goodRaws, typeof mcqCount === 'number' ? mcqCount : undefined),
        normalizeOpts
      )
      assertNotes(notes)
      return notes
    }
  }

  // ---- Mode 3: Captionless progressive slice probing (when duration is unknown) ----
  if (effectiveChunkMode === 'probe_slice' && !fallbackToFullFromSlice) {
    const raws: Record<string, unknown>[] = []
    onNotice?.('वीडियो की अवधि अज्ञात है — क्रम से छोटे हिस्सों में प्रोसेस किया जा रहा है...')

    for (let idx = 0; idx < MAX_PROBE_SLICES; idx++) {
      if (input.signal?.aborted) throw new AppError('AI_FAILED', 'Generation cancelled')
      const startSec = idx * sliceSeconds
      const endSec = startSec + sliceSeconds
      const recovered = savedMap?.[idx]
      if (recovered && typeof recovered === 'object' && !Array.isArray(recovered)) {
        raws.push(recovered)
        onProgress?.(idx + 1, 0)
        continue
      }
      const slicePrompt = buildNotesPrompt({
        language,
        style,
        mcqCount,
        videoTitle: meta.title,
        channel: meta.channel,
        durationSec: 0,
        chunkContext: { index: idx, total: Math.max(idx + 2, 2) }
      })
      onProgress?.(idx + 1, 0)
      try {
        const res = await runVideoSliceAdaptive(startSec, endSec, slicePrompt, 0, {
          allowEndReached: true,
        })
        if (res.endReached) break
        if (res.raw) {
          raws.push(res.raw)
          chunkHooks?.onChunkComplete?.(idx, 0, res.raw, {
            chunkMode: 'probe_slice',
            sliceSeconds,
          })
        }
      } catch (err) {
        if ((err as { sliceUnsupported?: boolean })?.sliceUnsupported) {
          fallbackToFullFromSlice = true
          break
        }
        if (
          idx === 0 ||
          input.signal?.aborted ||
          (err instanceof AppError && (err.code === 'API_KEY_INVALID' || err.code === 'UNAVAILABLE'))
        ) {
          throw err
        }
        if (raws.length === 0) throw err
        onNotice?.(`नेटवर्क/लिमिट के कारण ${raws.length} हिस्सों के बाद रुका — बाकी बने हुए नोट्स सुरक्षित हैं।`)
        break
      }
    }

    if (!fallbackToFullFromSlice) {
      if (raws.length === 0) {
        throw new AppError('AI_FAILED', 'Notes generate nahi ho sake. Dobara try karo.')
      }
      const notes = normalizeGeneratedNotes(
        mergeChunkRaws(raws, typeof mcqCount === 'number' ? mcqCount : undefined),
        { ...normalizeOpts, durationSec: normalizeOpts.durationSec || 0 }
      )
      assertNotes(notes)
      onProgress?.(raws.length, raws.length)
      return notes
    }
  }

  // Fallback (legacy server, non-Gemini pool, or VIDEO_SLICE_UNSUPPORTED): one-shot gateway call.
  onProgress?.(0, 1)
  const payload = await gatewayPost(
    {
      ...baseBody,
      ...(fallbackToFullFromSlice ? { afterSliceFallback: true } : {}),
    },
    input.signal
  )
  const notes = normalizeGeneratedNotes(parseGatewayJson(payload.text), normalizeOpts)
  assertNotes(notes)
  onProgress?.(1, 1)
  return notes
}

// ---------------------------------------------------------------------------
// Device-only store (notes/attempts live on the student's phone, never cloud)
// ---------------------------------------------------------------------------

export async function listNotes(): Promise<NoteRecord[]> {
  const notes = await kvGet<NoteRecord[]>(NOTES_KEY, [])
  return [...notes].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export async function getNote(id: string): Promise<NoteRecord | null> {
  const notes = await kvGet<NoteRecord[]>(NOTES_KEY, [])
  return notes.find((n) => n.id === id) ?? null
}

export async function findCachedNote(
  videoId: string,
  language: NotesData['language'],
  style: NotesData['style'],
  mcqCount: GenerateOptions['mcqCount']
): Promise<NoteRecord | null> {
  const notes = await kvGet<NoteRecord[]>(NOTES_KEY, [])
  return (
    notes.find((n) => {
      if (n.videoId !== videoId || n.data.language !== language || n.data.style !== style) {
        return false
      }
      if (mcqCount === 'auto') return true
      const requested = Number(mcqCount)
      const count = n.data.mcqs.length
      return count >= Math.max(1, requested - 3) && count <= requested + 5
    }) ?? null
  )
}

export async function saveNote(data: NotesData): Promise<NoteRecord> {
  const now = new Date().toISOString()
  const record: NoteRecord = {
    id: uid('note'),
    videoId: data.videoId,
    data,
    createdAt: now,
    updatedAt: now,
    origin: 'local'
  }
  const notes = await kvGet<NoteRecord[]>(NOTES_KEY, [])
  notes.unshift(record)
  await kvSet(NOTES_KEY, notes.slice(0, 200))
  return record
}

export async function deleteNote(id: string): Promise<void> {
  const notes = await kvGet<NoteRecord[]>(NOTES_KEY, [])
  await kvSet(NOTES_KEY, notes.filter((n) => n.id !== id))
  const attempts = await kvGet<Attempt[]>(ATTEMPTS_KEY, [])
  await kvSet(ATTEMPTS_KEY, attempts.filter((a) => a.notesId !== id))
}

export async function saveAttempt(attempt: Attempt): Promise<void> {
  const attempts = await kvGet<Attempt[]>(ATTEMPTS_KEY, [])
  attempts.unshift({ ...attempt, id: attempt.id || uid('att') })
  await kvSet(ATTEMPTS_KEY, attempts.slice(0, 200))
}

export async function listAttempts(notesId?: string): Promise<Attempt[]> {
  const attempts = await kvGet<Attempt[]>(ATTEMPTS_KEY, [])
  return notesId ? attempts.filter((a) => a.notesId === notesId) : attempts
}

// ---------------------------------------------------------------------------
// Demo sample (no gateway/key needed) — keeps every screen tryable.
// ---------------------------------------------------------------------------

export function buildDemoNotes(language: NotesData['language']): NotesData {
  const hi = language !== 'en'
  return {
    schemaVersion: 1,
    videoId: 'disha_demo01',
    title: hi ? 'राजस्थान के प्रमुख लोक नृत्य — REET स्पेशल' : 'Folk Dances of Rajasthan — REET Special',
    channel: 'Disha Demo Class',
    thumbnail: '',
    durationSec: 1800,
    language,
    style: 'detailed',
    overview: hi
      ? 'इस लेक्चर में राजस्थान के प्रमुख लोक नृत्यों के नाम, क्षेत्र, वेशभूषा और उनसे जुड़े परीक्षा तथ्य समझाए गए हैं। यह विषय REET और CET दोनों में बार-बार पूछा जाता है।'
      : 'This lecture explains the major folk dances of Rajasthan — their regions, costumes and exam facts. This topic is asked repeatedly in REET and CET.',
    sections: [
      {
        heading: hi ? 'घूमर नृत्य' : 'Ghoomar Dance',
        startTime: 45,
        points: hi
          ? [
              'घूमर राजस्थान का सबसे प्रसिद्ध लोक नृत्य है और राज्य नृत्य के रूप में भी जाना जाता है।',
              'यह मुख्यतः महिलाओं द्वारा तीज, गणगौर और नवरात्रि जैसे त्योहारों पर किया जाता है।',
              'घूमर की नृत्यांगनाएँ रंग-बिरंगी लंबी घेरदार लहंगा-चोली और ओढ़नी पहनती हैं।',
              'घुमाव के साथ किया जाने वाला यह नृत्य सामूहिक रूप से किया जाता है।'
            ]
          : [
              'Ghoomar is the most famous folk dance of Rajasthan and is also known as the state dance.',
              'It is mainly performed by women during festivals like Teej, Gangaur and Navratri.',
              'Dancers wear colourful wide-flared lehangas with odhni.',
              'It is a group dance performed with graceful spinning movements.'
            ],
        definitions: [
          {
            term: hi ? 'घूमर' : 'Ghoomar',
            meaning: hi ? 'महिलाओं का घेरदार नृत्य, जिसमें नर्तकियाँ गोल घूमती हुई नाचती हैं।' : 'A swirling group dance performed by women in wide-flared dresses.'
          }
        ],
        yaadRakho: [hi ? 'घूमर = राज्य नृत्य, त्योहार = तीज-गणगौर' : 'Ghoomar = State dance, festivals = Teej-Gangaur'],
        examTip: hi
          ? 'REET में घूमर का राज्य नृत्य होना सीधे पूछा गया है — इसे ज़रूर याद रखो।'
          : 'REET has directly asked that Ghoomar is the state dance — remember this.'
      },
      {
        heading: hi ? 'कालबेलिया नृत्य' : 'Kalbeliya Dance',
        startTime: 420,
        points: hi
          ? [
              'कालबेलिया नृत्य सपेरों के समुदाय द्वारा किया जाता है और सफेद-काले वस्त्रों के लिए प्रसिद्ध है।',
              'इस नृत्य को वर्ष 2010 में UNESCO की अमूर्त सांस्कृतिक विरासत सूची में शामिल किया गया।',
              'लोक गायिका गुलाबो सपेरा को कालबेलिया नृत्य को विश्व स्तर पर पहचान दिलाने का श्रेय दिया जाता है।'
            ]
          : [
              'Kalbeliya is performed by the snake-charmer community and is famous for black-and-white costumes.',
              'It was inscribed in UNESCO\'s Representative List of Intangible Cultural Heritage in 2010.',
              'Folk singer Gulabo Sapera is credited with taking Kalbeliya to the world stage.'
            ],
        yaadRakho: [hi ? 'कालबेलिया = 2010 में UNESCO सूची में शामिल' : 'Kalbeliya = UNESCO list in 2010']
      }
    ],
    summary: hi
      ? [
          'घूमर राजस्थान का राज्य नृत्य है और महिलाओं द्वारा तीज-गणगौर पर किया जाता है।',
          'कालबेलिया नृत्य सपेरा समुदाय का है और 2010 में UNESCO सूची में शामिल हुआ।',
          'गुलाबो सपेरा ने कालबेलिया को विश्व पहचान दिलाई।'
        ]
      : [
          'Ghoomar is the state dance of Rajasthan, performed by women on Teej-Gangaur.',
          'Kalbeliya belongs to the snake-charmer community and joined the UNESCO list in 2010.',
          'Gulabo Sapera took Kalbeliya to the world stage.'
        ],
    mcqs: [
      {
        question: hi ? 'राजस्थान का राज्य नृत्य कौन सा है?' : 'Which is the state dance of Rajasthan?',
        options: hi ? ['घूमर', 'कालबेलिया', 'चांग', 'तेरहताली'] : ['Ghoomar', 'Kalbeliya', 'Chang', 'Terah Taali'],
        correctIndex: 0,
        explanation: hi
          ? 'घूमर को राजस्थान का राज्य नृत्य माना जाता है। यह मुख्यतः महिलाओं द्वारा त्योहारों पर किया जाता है।'
          : 'Ghoomar is regarded as the state dance of Rajasthan. It is mainly performed by women during festivals.',
        timestamp: 45,
        difficulty: 'easy'
      },
      {
        question: hi ? 'कालबेलिया नृत्य किस वर्ष UNESCO की अमूर्त विरासत सूची में शामिल हुआ?' : 'In which year was Kalbeliya added to the UNESCO heritage list?',
        options: ['2008', '2010', '2012', '2014'],
        correctIndex: 1,
        explanation: hi
          ? 'कालबेलिया नृत्य वर्ष 2010 में UNESCO की प्रतिनिधि सूची में शामिल किया गया था।'
          : 'Kalbeliya dance was inscribed on the UNESCO Representative List in 2010.',
        timestamp: 420,
        difficulty: 'medium'
      },
      {
        question: hi ? 'कालबेलिया नृत्य को विश्व स्तर पर पहचान दिलाने का श्रेय किसे दिया जाता है?' : 'Who is credited with taking Kalbeliya to the world stage?',
        options: hi ? ['गुलाबो सपेरा', 'मांगी बाई', 'गवरी देवी', 'बन्नो बेगम'] : ['Gulabo Sapera', 'Mangi Bai', 'Gavri Devi', 'Banno Begum'],
        correctIndex: 0,
        explanation: hi
          ? 'लोक गायिका गुलाबो सपेरा ने कालबेलिया नृत्य और संगीत को अंतरराष्ट्रीय पहचान दिलाई।'
          : 'Folk singer Gulabo Sapera brought Kalbeliya dance and music international recognition.',
        timestamp: 540,
        difficulty: 'medium'
      }
    ],
    transcriptSource: 'mock',
    createdAt: new Date().toISOString()
  }
}
