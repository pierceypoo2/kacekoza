import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getDeckPartyPlaylist, type DeckPartyVideo } from '../data/deckPartyVideos'

type Props = {
  /** When true, video plays; when false, pauses and dims. */
  playing: boolean
  className?: string
}

function pickRandomIndexExcluding(len: number, exclude: number): number {
  if (len <= 1) return 0
  for (let i = 0; i < 24; i++) {
    const next = Math.floor(Math.random() * len)
    if (next !== exclude) return next
  }
  return (exclude + 1) % len
}

export function DeckPartyVideoStrip({ playing, className = '' }: Props) {
  const [playlistRev, setPlaylistRev] = useState(0)
  const [blockedSrc, setBlockedSrc] = useState<string[]>([])

  useEffect(() => {
    const on = () => setPlaylistRev((n) => n + 1)
    window.addEventListener('kacekoza:deckPartyPlaylist', on)
    return () => window.removeEventListener('kacekoza:deckPartyPlaylist', on)
  }, [])

  // eslint-disable-next-line react-hooks/exhaustive-deps -- playlistRev busts cache when extras save
  const fullPlaylist = useMemo(() => getDeckPartyPlaylist(), [playlistRev])
  const blockedSet = useMemo(() => new Set(blockedSrc), [blockedSrc])
  const playlist = useMemo(
    () => fullPlaylist.filter((v) => !blockedSet.has(v.src)),
    [fullPlaylist, blockedSet],
  )

  const [index, setIndex] = useState(0)
  const [dead, setDead] = useState(false)
  const videoRef = useRef<HTMLVideoElement>(null)
  const prevPlayingRef = useRef(playing)
  const reducedMotion = useMemo(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    [],
  )

  const current: DeckPartyVideo | undefined = playlist[index % Math.max(playlist.length, 1)]

  const advance = useCallback(() => {
    if (playlist.length === 0) return
    setIndex((i) => (i + 1) % playlist.length)
  }, [playlist.length])

  const onVideoError = useCallback(() => {
    const src = current?.src
    if (!src) return
    setBlockedSrc((prev) => (prev.includes(src) ? prev : [...prev, src]))
  }, [current])

  useEffect(() => {
    setBlockedSrc([])
    setDead(false)
    setIndex(0)
  }, [playlistRev])

  useEffect(() => {
    const all = getDeckPartyPlaylist()
    const still = all.filter((v) => !blockedSrc.includes(v.src))
    if (all.length > 0 && still.length === 0) {
      setDead(true)
      return
    }
    setDead(false)
    if (still.length > 0) {
      setIndex((i) => Math.min(i, still.length - 1))
    }
  }, [blockedSrc, playlistRev])

  /** New random clip each time playback starts (pause → play). */
  useEffect(() => {
    const was = prevPlayingRef.current
    prevPlayingRef.current = playing
    if (!playing || was || playlist.length === 0 || dead) return
    setIndex((i) => pickRandomIndexExcluding(playlist.length, i))
  }, [playing, playlist.length, dead])

  useEffect(() => {
    const el = videoRef.current
    if (!el || !current || dead) return
    el.muted = true
    el.defaultMuted = true
    el.playsInline = true
    el.setAttribute('playsinline', '')
    void el.load()
  }, [current, dead])

  useEffect(() => {
    const el = videoRef.current
    if (!el || dead || reducedMotion) return
    if (playing) {
      void el.play().catch(() => {
        onVideoError()
      })
    } else {
      el.pause()
    }
  }, [playing, reducedMotion, current, dead, onVideoError])

  if (playlist.length === 0) {
    if (getDeckPartyPlaylist().length > 0) {
      return (
        <div className={`deck-party-video deck-party-video--fallback ${className}`} aria-hidden>
          <div className="deck-party-video__fallback" />
          <p className="deck-party-video__hint font-mono text-[8px] uppercase tracking-[0.2em] text-slate-500">
            All clips failed to load — replace URLs in clips drawer or .env
          </p>
        </div>
      )
    }
    return null
  }

  if (reducedMotion) {
    return (
      <div
        className={`deck-party-video deck-party-video--reduced ${className}`}
        aria-hidden
      >
        <div className="deck-party-video__fallback" />
      </div>
    )
  }

  if (dead) {
    return (
      <div className={`deck-party-video deck-party-video--fallback ${className}`} aria-hidden>
        <div className="deck-party-video__fallback" />
        <p className="deck-party-video__hint font-mono text-[8px] uppercase tracking-[0.2em] text-slate-500">
          No clips loaded — add URLs in the clips drawer (top-right) or{' '}
          <span className="text-slate-400">VITE_DECK_PARTY_VIDEOS</span>
        </p>
      </div>
    )
  }

  return (
    <div
      className={`deck-party-video deck-party-video--live ${!playing ? 'deck-party-video--paused' : ''} ${className}`}
      aria-hidden
    >
      <div className="deck-party-video__frame">
        <div className="deck-party-video__dream">
          <video
            key={current.src}
            ref={videoRef}
            className="deck-party-video__el"
            src={current.src}
            muted
            playsInline
            preload="auto"
            onEnded={advance}
            onError={onVideoError}
          />
        </div>
        <div className="deck-party-video__vignette" />
        <div className="deck-party-video__psy" />
        <div className="deck-party-video__silhouettes" />
      </div>
    </div>
  )
}
