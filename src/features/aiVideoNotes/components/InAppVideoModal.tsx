import * as React from 'react'
import { Clock3, ExternalLink, X } from 'lucide-react'
import { formatTime, youtubeShortUrlAt } from '../lib/format'

export function isRealYouTubeId(videoId: string): boolean {
  return /^[A-Za-z0-9_-]{11}$/.test(videoId)
}

export function InAppVideoModal({
  videoId,
  startSec,
  title,
  onClose,
}: {
  videoId: string
  startSec: number
  title?: string
  onClose: () => void
}) {
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  if (!isRealYouTubeId(videoId)) return null

  const sec = Math.max(0, Math.floor(startSec || 0))
  const embedUrl = `https://www.youtube.com/embed/${videoId}?start=${sec}&autoplay=1&rel=0&playsinline=1&modestbranding=1`

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title || 'वीडियो प्लेयर'}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-xs print:hidden"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-700 bg-slate-950 text-white shadow-2xl"
      >
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-3.5 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-disha-purple px-2 py-0.5 tabular-nums text-[12px] font-bold text-white">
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

        <div className="aspect-video w-full bg-black">
          <iframe
            key={`${videoId}-${sec}`}
            src={embedUrl}
            title={title || 'Disha PYQ Video'}
            referrerPolicy="strict-origin-when-cross-origin"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            className="h-full w-full border-0"
          />
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-slate-800 bg-slate-900/90 px-3.5 py-2 text-[12px] text-slate-400">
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
