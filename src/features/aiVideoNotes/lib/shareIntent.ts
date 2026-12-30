/**
 * Shared YouTube link intake for Android Share Sheet (DishaSharePlugin)
 * and Web/PWA Share Target (`/?shared=1&url=...&text=...`).
 */

import { parseYouTubeUrl } from './youtube'

export const SHARED_YOUTUBE_EVENT = 'disha_shared_youtube'
const PENDING_SHARE_STORAGE_KEY = 'disha_pending_shared_youtube_v1'

export interface SharedYouTubePayload {
  url: string
  videoId: string
  title?: string
  receivedAt: number
}

const URL_IN_TEXT_RE = /https?:\/\/[^\s<>"{}|\\^`[\]]+/gi

/**
 * Extracts the first valid single YouTube video URL from free-form share text.
 * Example: "Rajasthan History Marathon https://youtu.be/dQw4w9WgXcQ?si=abc"
 */
export function extractYouTubeUrlFromText(...parts: Array<string | null | undefined>): SharedYouTubePayload | null {
  const combined = parts.filter((p): p is string => typeof p === 'string' && p.trim().length > 0).join(' ')
  if (!combined) return null

  const direct = parseYouTubeUrl(combined)
  if (direct) {
    return {
      url: `https://www.youtube.com/watch?v=${direct.videoId}`,
      videoId: direct.videoId,
      receivedAt: Date.now(),
    }
  }

  const matches = combined.match(URL_IN_TEXT_RE) || []
  for (const rawUrl of matches) {
    const cleaned = rawUrl.replace(/[).,;!?]+$/, '')
    const parsed = parseYouTubeUrl(cleaned)
    if (parsed) {
      const titleCandidate = combined
        .replace(rawUrl, '')
        .replace(/\s*[—–\-|·•:]+\s*$/, '')
        .trim()
      return {
        url: `https://www.youtube.com/watch?v=${parsed.videoId}`,
        videoId: parsed.videoId,
        title: titleCandidate ? titleCandidate.slice(0, 140) : undefined,
        receivedAt: Date.now(),
      }
    }
  }
  return null
}

function savePendingShare(payload: SharedYouTubePayload): void {
  if (typeof sessionStorage === 'undefined') return
  try {
    sessionStorage.setItem(PENDING_SHARE_STORAGE_KEY, JSON.stringify(payload))
  } catch {
    /* ignore */
  }
}

export function consumePendingSharedYouTube(): SharedYouTubePayload | null {
  if (typeof sessionStorage === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(PENDING_SHARE_STORAGE_KEY)
    if (!raw) return null
    sessionStorage.removeItem(PENDING_SHARE_STORAGE_KEY)
    const parsed = JSON.parse(raw) as SharedYouTubePayload
    if (!parsed?.videoId || !parsed?.url) return null
    // Ignore stale entries older than 10 minutes
    if (parsed.receivedAt && Date.now() - parsed.receivedAt > 10 * 60 * 1000) return null
    return parsed
  } catch {
    return null
  }
}

function emitSharedYouTube(payload: SharedYouTubePayload): void {
  savePendingShare(payload)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<SharedYouTubePayload>(SHARED_YOUTUBE_EVENT, { detail: payload }))
  }
}

/**
 * Checks Web/PWA Share Target query params (`?url=`, `?text=`, `?title=`, `?shared=1`).
 */
export function checkWebShareTargetParams(): SharedYouTubePayload | null {
  if (typeof window === 'undefined') return null
  try {
    const params = new URLSearchParams(window.location.search)
    const sharedFlag = params.get('shared')
    const urlParam = params.get('url')
    const textParam = params.get('text')
    const titleParam = params.get('title')
    if (!sharedFlag && !urlParam && !textParam) return null

    const extracted = extractYouTubeUrlFromText(urlParam, textParam, titleParam)
    // Clean share query parameters from address bar so reloads don't re-trigger
    if (sharedFlag || urlParam || (textParam && extracted)) {
      params.delete('shared')
      params.delete('url')
      params.delete('text')
      params.delete('title')
      const qs = params.toString()
      const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`
      window.history.replaceState({}, '', nextUrl)
    }
    return extracted
  } catch {
    return null
  }
}

let receiverStarted = false

/**
 * Initializes both Web Share Target and Android native DishaSharePlugin listeners.
 * Safe to call multiple times (idempotent).
 */
export function initializeShareIntentReceiver(
  onYouTubeShared: (payload: SharedYouTubePayload) => void
): () => void {
  const handleEvent = (e: Event) => {
    const detail = (e as CustomEvent<SharedYouTubePayload>).detail
    if (detail?.videoId) onYouTubeShared(detail)
  }

  if (typeof window !== 'undefined') {
    window.addEventListener(SHARED_YOUTUBE_EVENT, handleEvent)
  }

  if (!receiverStarted) {
    receiverStarted = true

    // 1. Web / PWA Share Target query params
    const webShared = checkWebShareTargetParams()
    if (webShared) {
      emitSharedYouTube(webShared)
    }

    // 2. Native Android Share Sheet (Capacitor DishaSharePlugin)
    void (async () => {
      try {
        const { Capacitor, registerPlugin } = await import('@capacitor/core')
        if (!Capacitor.isNativePlatform()) return
        const plugin = registerPlugin<{
          getPendingShare: () => Promise<{ hasPending?: boolean; text?: string; subject?: string }>
          clearPendingShare: () => Promise<void>
          addListener: (
            eventName: 'sharedText',
            listener: (data: { text?: string; subject?: string }) => void
          ) => Promise<{ remove: () => Promise<void> }>
        }>('DishaShare')

        const pending = await plugin.getPendingShare()
        if (pending?.hasPending) {
          await plugin.clearPendingShare()
          const extracted = extractYouTubeUrlFromText(pending.text, pending.subject)
          if (extracted) {
            emitSharedYouTube(extracted)
          }
        }

        await plugin.addListener('sharedText', (data) => {
          void plugin.clearPendingShare()
          const extracted = extractYouTubeUrlFromText(data?.text, data?.subject)
          if (extracted) {
            emitSharedYouTube(extracted)
          }
        })
      } catch {
        /* Web or plugin unavailable — ignore silently */
      }
    })()
  } else {
    // If already started before listener mounted, immediately check Web params only
    const lateWebShared = checkWebShareTargetParams()
    if (lateWebShared) {
      emitSharedYouTube(lateWebShared)
    }
  }

  return () => {
    if (typeof window !== 'undefined') {
      window.removeEventListener(SHARED_YOUTUBE_EVENT, handleEvent)
    }
  }
}
