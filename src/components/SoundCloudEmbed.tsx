import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type MutableRefObject,
} from 'react'
import type { Track } from '../data/tracks'

export type SoundCloudBridge = {
  play: () => void
  pause: () => void
  setVolume: (volume: number) => void
  skipToNext: () => void
  skipToPrevious: () => void
}

export type SoundCloudCurrentSoundInfo = {
  title: string
  artist: string
  artworkUrl?: string | null
}

type Props = {
  /** Stream rows must include `soundcloudUrl`; parent should not mount without it. */
  track: Track & { soundcloudUrl: string }
  onReadyChange?: (ready: boolean) => void
  onPlayState?: (playing: boolean) => void
  /** Fired when the active sound changes (e.g. playlist skip or load). */
  onCurrentSound?: (info: SoundCloudCurrentSoundInfo) => void
  /** When true before `load()`, the next `widget.load` uses `auto_play: true` (then cleared). */
  autoplayAfterNextLoadRef?: MutableRefObject<boolean>
}

function playerSrcForUrl(soundcloudUrl: string) {
  return `https://w.soundcloud.com/player/?url=${encodeURIComponent(soundcloudUrl)}&color=%2352525b&auto_play=false&hide_related=true&show_comments=false&show_user=true&show_reposts=false&show_teaser=false&visual=false`
}

let scApiPromise: Promise<void> | null = null

function ensureScApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve()
  if (window.SC?.Widget) return Promise.resolve()
  if (!scApiPromise) {
    scApiPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script')
      s.src = 'https://w.soundcloud.com/player/api.js'
      s.async = true
      s.onload = () => resolve()
      s.onerror = () => reject(new Error('SoundCloud API failed to load'))
      document.head.appendChild(s)
    })
  }
  return scApiPromise
}

/**
 * SoundCloud iframe + Widget API. Iframe `src` is fixed at mount so React never
 * remounts it; track changes use `widget.load()`.
 */
export const SoundCloudEmbed = forwardRef<SoundCloudBridge, Props>(
  function SoundCloudEmbed(
    { track, onReadyChange, onPlayState, onCurrentSound, autoplayAfterNextLoadRef },
    ref,
  ) {
    const iframeRef = useRef<HTMLIFrameElement>(null)
    const widgetRef = useRef<SoundCloudWidget | null>(null)
    const onReadyChangeRef = useRef(onReadyChange)
    const onPlayStateRef = useRef(onPlayState)
    const onCurrentSoundRef = useRef(onCurrentSound)
    const [iframeSrc] = useState(() => playerSrcForUrl(track.soundcloudUrl))
    const [apiReady, setApiReady] = useState(false)

    useEffect(() => {
      onReadyChangeRef.current = onReadyChange
      onPlayStateRef.current = onPlayState
      onCurrentSoundRef.current = onCurrentSound
    })

    const pushCurrentSound = useCallback(() => {
      const w = widgetRef.current
      const cb = onCurrentSoundRef.current
      if (!w || !cb) return
      try {
        w.getCurrentSound((sound) => {
          if (!sound) return
          cb({
            title: sound.title ?? '',
            artist: sound.user?.username ?? '',
            artworkUrl: sound.artwork_url ?? null,
          })
        })
      } catch {
        /* */
      }
    }, [])

    useImperativeHandle(ref, () => ({
      play: () => {
        widgetRef.current?.play()
      },
      pause: () => {
        widgetRef.current?.pause()
      },
      setVolume: (volume: number) => {
        const w = widgetRef.current
        if (!w) return
        try {
          const v = Math.max(0, Math.min(100, Math.round(volume)))
          w.setVolume(v)
        } catch {
          /* older embed builds */
        }
      },
      skipToNext: () => {
        const w = widgetRef.current
        if (!w) return
        try {
          /* Official Widget API: next() / prev() — skipToNext does not exist on the widget. */
          w.next()
        } catch {
          /* */
        }
        setTimeout(pushCurrentSound, 0)
      },
      skipToPrevious: () => {
        const w = widgetRef.current
        if (!w) return
        try {
          w.prev()
        } catch {
          /* */
        }
        setTimeout(pushCurrentSound, 0)
      },
    }))

    useEffect(() => {
      let cancelled = false
      const iframe = iframeRef.current
      if (!iframe) return

      void (async () => {
        try {
          await ensureScApi()
        } catch {
          if (!cancelled) onReadyChangeRef.current?.(false)
          return
        }
        if (cancelled || !iframeRef.current || !window.SC?.Widget) return

        const widget = window.SC.Widget(iframeRef.current)
        widgetRef.current = widget
        const Ev = window.SC.Widget.Events

        widget.bind(Ev.READY, () => {
          if (cancelled) return
          setApiReady(true)
          onReadyChangeRef.current?.(true)
          queueMicrotask(pushCurrentSound)
        })
        widget.bind(Ev.PLAY, () => {
          onPlayStateRef.current?.(true)
          queueMicrotask(pushCurrentSound)
        })
        widget.bind(Ev.PAUSE, () => onPlayStateRef.current?.(false))
        widget.bind(Ev.FINISH, () => onPlayStateRef.current?.(false))
      })()

      return () => {
        cancelled = true
        widgetRef.current = null
        setApiReady(false)
        onReadyChangeRef.current?.(false)
      }
    }, [pushCurrentSound])

    useEffect(() => {
      if (!apiReady) return
      const w = widgetRef.current
      if (!w) return
      const auto = autoplayAfterNextLoadRef?.current === true
      if (autoplayAfterNextLoadRef) autoplayAfterNextLoadRef.current = false
      w.load(track.soundcloudUrl, { auto_play: auto })
    }, [track.soundcloudUrl, apiReady, autoplayAfterNextLoadRef])

    return (
      <div
        className="pointer-events-none fixed -left-[9999px] top-0 h-[120px] w-[min(100vw,400px)] overflow-hidden opacity-0"
        aria-hidden
      >
        <iframe
          ref={iframeRef}
          title={`SoundCloud: ${track.title}`}
          src={iframeSrc}
          width="100%"
          height="120"
          allow="autoplay"
          className="block border-0"
        />
      </div>
    )
  },
)
