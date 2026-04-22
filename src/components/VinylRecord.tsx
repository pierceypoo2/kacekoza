import { useEffect, useId, useState } from 'react'
import type { Track } from '../data/tracks'

type VinylRecordProps = {
  track: Pick<Track, 'title' | 'artist' | 'artworkUrl' | 'labelColor'>
  /** Spin when true; respects `prefers-reduced-motion`. */
  spinning?: boolean
  className?: string
  /** `stage`: smaller on md+ for desktop arena layout. */
  size?: 'default' | 'stage'
}

function labelLines(title: string, artist: string) {
  const t = title.length > 14 ? `${title.slice(0, 13)}…` : title
  const a = artist.length > 18 ? `${artist.slice(0, 17)}…` : artist
  return { line1: t.toUpperCase(), line2: a.toUpperCase() }
}

/**
 * Center-stage vinyl: grooves, label (artwork or text), spindle — scales on small viewports.
 * Label art is preloaded with `Image()` so failed URLs never flash the browser’s broken-image icon in SVG.
 */
export function VinylRecord({
  track,
  spinning = true,
  className = '',
  size = 'default',
}: VinylRecordProps) {
  const uid = useId().replace(/:/g, '')
  const gradId = `vinyl-surface-${uid}`
  const shineId = `vinyl-shine-${uid}`
  const clipId = `vinyl-label-clip-${uid}`

  const [labelArtReady, setLabelArtReady] = useState(false)

  useEffect(() => {
    let cancelled = false
    const url = track.artworkUrl
    const img = new Image()
    const onLoad = () => {
      if (!cancelled) setLabelArtReady(true)
    }
    const onErr = () => {
      if (!cancelled) setLabelArtReady(false)
    }
    img.addEventListener('load', onLoad)
    img.addEventListener('error', onErr)
    queueMicrotask(() => {
      if (cancelled) return
      if (!url) {
        setLabelArtReady(false)
        return
      }
      setLabelArtReady(false)
      img.src = url
    })
    return () => {
      cancelled = true
      img.removeEventListener('load', onLoad)
      img.removeEventListener('error', onErr)
    }
  }, [track.artworkUrl])

  const labelFill = track.labelColor ?? 'var(--accent)'
  const { line1, line2 } = labelLines(track.title, track.artist)
  const hasArtist = track.artist.trim().length > 0
  const showLabelArt = Boolean(track.artworkUrl && labelArtReady)

  const sizeClass =
    size === 'stage'
      ? 'relative mx-auto w-[min(78vw,20rem)] shrink-0 sm:w-[min(70vw,24rem)] md:w-[15.25rem] md:max-w-[15.25rem]'
      : 'relative mx-auto w-[min(78vw,20rem)] shrink-0 sm:w-[min(70vw,24rem)] md:w-[min(60vw,28rem)]'

  return (
    <div className={`${sizeClass} ${className}`}>
      <div
        className={`aspect-square origin-center will-change-transform motion-safe:animate-[spin_14s_linear_infinite] motion-reduce:animate-none ${
          spinning
            ? 'motion-safe:[animation-play-state:running]'
            : 'motion-safe:[animation-play-state:paused]'
        }`}
      >
        <svg
          viewBox="0 0 200 200"
          className="h-full w-full rounded-full shadow-[0_12px_48px_rgba(0,0,0,0.35),inset_0_0_0_1px_rgba(255,255,255,0.06)] dark:shadow-[0_16px_56px_rgba(0,0,0,0.55),inset_0_0_0_1px_rgba(255,255,255,0.05)]"
          role="img"
          aria-label={
            hasArtist ? `Vinyl: ${track.title} by ${track.artist}` : `Vinyl: ${track.title}`
          }
        >
          <defs>
            <radialGradient id={gradId} cx="42%" cy="38%" r="72%">
              <stop offset="0%" stopColor="#2d2d32" />
              <stop offset="55%" stopColor="#121214" />
              <stop offset="100%" stopColor="#050506" />
            </radialGradient>
            <linearGradient id={shineId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.14" />
              <stop offset="45%" stopColor="#ffffff" stopOpacity="0" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0.06" />
            </linearGradient>
            <clipPath id={clipId}>
              <circle cx="100" cy="100" r="58" />
            </clipPath>
          </defs>
          <circle cx="100" cy="100" r="99" fill={`url(#${gradId})`} />
          {Array.from({ length: 14 }, (_, i) => (
            <circle
              key={i}
              cx="100"
              cy="100"
              r={92 - i * 4}
              fill="none"
              stroke="white"
              strokeOpacity={0.028 + i * 0.004}
              strokeWidth={0.35}
            />
          ))}
          <circle cx="100" cy="100" r="99" fill={`url(#${shineId})`} />
          {showLabelArt ? (
            <image
              href={track.artworkUrl}
              x="42"
              y="42"
              width="116"
              height="116"
              clipPath={`url(#${clipId})`}
              preserveAspectRatio="xMidYMid slice"
            />
          ) : (
            <circle cx="100" cy="100" r="58" fill={labelFill} opacity={0.92} />
          )}
          <circle cx="100" cy="100" r="58" fill="none" stroke="white" strokeOpacity={0.12} strokeWidth={0.5} />
          {!showLabelArt && (
            <>
              <text
                x="100"
                y={hasArtist ? 95 : 102}
                textAnchor="middle"
                className="fill-zinc-900 dark:fill-zinc-950"
                style={{ fontSize: '8px', fontWeight: 700, letterSpacing: '0.08em' }}
              >
                {line1}
              </text>
              {hasArtist && (
                <text
                  x="100"
                  y="109"
                  textAnchor="middle"
                  className="fill-zinc-900/85 dark:fill-zinc-950/85"
                  style={{ fontSize: '6.5px', fontWeight: 600, letterSpacing: '0.12em' }}
                >
                  {line2}
                </text>
              )}
            </>
          )}
          <circle cx="100" cy="100" r="5.5" className="fill-zinc-950 dark:fill-black" />
          <circle cx="100" cy="100" r="2.2" fill="#3f3f46" />
        </svg>
      </div>
    </div>
  )
}
