import * as React from 'react'
import { Clock3, ExternalLink, Loader2, X } from 'lucide-react'
import { useBackHandler } from '../../../hooks/useBackHandler'
import { formatTime, youtubeShortUrlAt } from '../lib/format'

export function isRealYouTubeId(videoId: string): boolean {
  return /^[A-Za-z0-9_-]{11}$/.test(videoId)
}

const YT_PRECONNECT_ORIGINS = [
  'https://www.youtube-nocookie.com',
  'https://www.youtube.com',
  'https://i.ytimg.com',
  'https://s.ytimg.com',
  'https://www.google.com',
] as const

let youtubePreconnected = false

/**
 * Warms DNS + TCP + TLS connections to YouTube domains as soon as a note opens,
 * shaving hundreds of milliseconds off the first in-app video playback.
 */
export function preconnectYouTube(): void {
  if (typeof document === 'undefined' || youtubePreconnected) return
  youtubePreconnected = true
  for (const href of YT_PRECONNECT_ORIGINS) {
    if (document.querySelector(`link[rel="preconnect"][href="${href}"]`)) continue
    const pre = document.createElement('link')
    pre.rel = 'preconnect'
    pre.href = href
    pre.crossOrigin = 'anonymous'
    document.head.appendChild(pre)

    const dns = document.createElement('link')
    dns.rel = 'dns-prefetch'
    dns.href = href
    document.head.appendChild(dns)
  }
}

function sendYTCommand(iframe: HTMLIFrameElement | null, func: string, args: unknown[] = []): void {
  if (!iframe?.contentWindow) return
  try {
    iframe.contentWindow.postMessage(
      JSON.stringify({ event: 'command', func, args }),
      '*',
    )
  } catch {
    /* ignore cross-origin postMessage errors before iframe ready */
  }
}

export function InAppVideoModal({
  videoId,
  startSec,
  title,
  isOpen = true,
  onClose,
}: {
  videoId: string
  startSec: number
  title?: string
  isOpen?: boolean
  onClose: () => void
}) {
  const realId = isRealYouTubeId(videoId)
  const sec = Math.max(0, Math.floor(startSec || 0))
  const iframeRef = React.useRef<HTMLIFrameElement | null>(null)
  const loadedRef = React.useRef(false)
  const initialSecRef = React.useRef(sec)
  const [hasOpened, setHasOpened] = React.useState(isOpen)
  const [iframeLoaded, setIframeLoaded] = React.useState(false)

  // Warm connection immediately when modal component mounts for a real YouTube video.
  React.useEffect(() => {
    if (realId) preconnectYouTube()
  }, [realId])

  // Track first open so we never waste bandwidth before the user taps a timestamp,
  // while keeping the iframe alive afterward for instant timestamp jumps.
  React.useEffect(() => {
    if (isOpen && !hasOpened) {
      initialSecRef.current = sec
      setHasOpened(true)
    }
  }, [isOpen, hasOpened, sec])

  // Reset loaded state when videoId itself changes.
  React.useEffect(() => {
    loadedRef.current = false
    setIframeLoaded(false)
    initialSecRef.current = sec
  }, [videoId])

  // Android hardware back closes the modal while visible.
  useBackHandler(isOpen, onClose)

  // Keyboard Escape closes the modal only while visible.
  React.useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, onClose])

  // Fast seek & play/pause via YouTube iframe postMessage — zero reload on repeat taps.
  React.useEffect(() => {
    if (!hasOpened || !loadedRef.current) return
    if (isOpen) {
      sendYTCommand(iframeRef.current, 'seekTo', [sec, true])
      sendYTCommand(iframeRef.current, 'playVideo')
    } else {
      sendYTCommand(iframeRef.current, 'pauseVideo')
    }
  }, [isOpen, sec, hasOpened])

  if (!realId || !hasOpened) return null

  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  const embedParams = new URLSearchParams({
    start: String(initialSecRef.current),
    autoplay: '1',
    rel: '0',
    playsinline: '1',
    modestbranding: '1',
    enablejsapi: '1',
    ...(origin ? { origin } : {}),
  })
  const embedUrl = `https://www.youtube-nocookie.com/embed/${videoId}?${embedParams.toString()}`
  const thumbUrl = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`

  const handleIframeLoad = () => {
    loadedRef.current = true
    setIframeLoaded(true)
    if (isOpen) {
      if (sec !== initialSecRef.current) {
        sendYTCommand(iframeRef.current, 'seekTo', [sec, true])
      }
      sendYTCommand(iframeRef.current, 'playVideo')
    } else {
      sendYTCommand(iframeRef.current, 'pauseVideo')
    }
  }

  return (
    <div
      role="dialog"
      aria-modal={isOpen ? 'true' : undefined}
      aria-hidden={!isOpen}
      aria-label={title || 'वीडियो प्लेयर'}
      onClick={onClose}
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-xs print:hidden transition-opacity duration-150 ${
        isOpen ? 'opacity-100' : 'pointer-events-none invisible opacity-0'
      }`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-700 bg-slate-950 text-white shadow-2xl"
      >
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-3.5 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-disha-purple px-2 py-0.5 tabular-nums text-xs font-bold text-white">
              <Clock3 className="h-3 w-3" />
              {formatTime(sec)}
            </span>
            <p className="truncate font-hindi text-xs font-semibold text-slate-200">
              {title || 'Disha PYQ Video Player'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="बंद करें"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="relative aspect-video w-full bg-black">
          {/* Instant YouTube thumbnail + loader while iframe initializes */}
          {!iframeLoaded && (
            <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-slate-950">
              <img
                src={thumbUrl}
                alt=""
                loading="eager"
                decoding="async"
                className="h-full w-full object-cover opacity-55"
              />
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/35">
                <Loader2 className="h-8 w-8 animate-spin text-white" />
                <span className="rounded-full bg-black/60 px-3 py-1 font-hindi text-xs font-medium text-white">
                  वीडियो लोड हो रहा है…
                </span>
              </div>
            </div>
          )}

          <iframe
            ref={iframeRef}
            key={videoId}
            src={embedUrl}
            title={title || 'Disha PYQ Video'}
            loading="eager"
            referrerPolicy="strict-origin-when-cross-origin"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            onLoad={handleIframeLoad}
            className="relative z-0 h-full w-full border-0"
          />
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-slate-800 bg-slate-900/90 px-3.5 py-2 text-xs text-slate-400">
          <span>Disha PYQ इन-ऐप प्लेयर</span>
          <a
            href={youtubeShortUrlAt(videoId, sec)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-slate-300 hover:text-white"
          >
            लोड न हो तो यहाँ खोलें <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>
    </div>
  )
}
