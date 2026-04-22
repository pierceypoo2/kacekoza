import { useEffect, useId, useMemo, useRef, type RefObject } from 'react'
import type { BeatAnalysis } from '../lib/beatAnalysis'

function smoothPeaks3(peaks: Float32Array): Float32Array {
  const n = peaks.length
  if (n < 3) return peaks
  const o = new Float32Array(n)
  o[0] = peaks[0]
  for (let i = 1; i < n - 1; i++) {
    o[i] = (peaks[i - 1] + peaks[i] * 2 + peaks[i + 1]) / 4
  }
  o[n - 1] = peaks[n - 1]
  return o
}

function buildMirroredPath(peaks: Float32Array, w: number, h: number): string {
  const n = peaks.length
  if (n === 0) return ''
  const mid = h / 2
  const amp = mid * 0.9
  let d = `M 0 ${mid - peaks[0] * amp}`
  for (let i = 1; i < n; i++) {
    const x = (i / (n - 1)) * w
    d += ` L ${x} ${mid - peaks[i] * amp}`
  }
  d += ` L ${w} ${mid + peaks[n - 1] * amp}`
  for (let i = n - 2; i >= 0; i--) {
    const x = (i / (n - 1)) * w
    d += ` L ${x} ${mid + peaks[i] * amp}`
  }
  d += ' Z'
  return d
}

function buildTopEdgePath(peaks: Float32Array, w: number, h: number): string {
  const n = peaks.length
  if (n === 0) return ''
  const mid = h / 2
  const amp = mid * 0.9
  let d = `M 0 ${mid - peaks[0] * amp}`
  for (let i = 1; i < n; i++) {
    const x = (i / (n - 1)) * w
    d += ` L ${x} ${mid - peaks[i] * amp}`
  }
  return d
}

type StripProps = {
  deck: 'A' | 'B'
  peaks: Float32Array | null
  durationSec: number
  currentTimeSec: number
  beat: BeatAnalysis | null
  /** Effective tempo vs analysis (1 = nominal). Higher values tighten beat lines on the scope. */
  playbackRate?: number
  loading?: boolean
  w: number
  h: number
  crossfadeX: number
  uid: string
  scrollRef: RefObject<HTMLDivElement | null>
  onSeek?: (timeSec: number) => void
}

function WaveformStrip({
  deck,
  peaks,
  durationSec,
  currentTimeSec,
  beat,
  playbackRate = 1,
  loading,
  w,
  h,
  crossfadeX,
  uid,
  scrollRef,
  onSeek,
}: StripProps) {
  const accent = deck === 'A' ? '#ff7a18' : '#5ec8ff'
  const scrubbingRef = useRef(false)

  const pointerToTime = (clientX: number) => {
    const scrollEl = scrollRef.current
    if (!scrollEl || !(durationSec > 0)) return null
    const sr = scrollEl.getBoundingClientRect()
    const x = clientX - sr.left + scrollEl.scrollLeft
    const f = Math.max(0, Math.min(1, x / Math.max(1, w)))
    return f * durationSec
  }

  const smooth = useMemo(() => {
    if (!peaks || peaks.length === 0) return null
    return smoothPeaks3(peaks)
  }, [peaks])

  const fillPath = useMemo(() => {
    if (!smooth) return ''
    return buildMirroredPath(smooth, w, h)
  }, [smooth, w, h])

  const edgePath = useMemo(() => {
    if (!smooth) return ''
    return buildTopEdgePath(smooth, w, h)
  }, [smooth, w, h])

  const beatLines = useMemo(() => {
    if (!beat || !(durationSec > 0) || !Number.isFinite(durationSec)) return []
    const r = Math.max(0.01, playbackRate)
    // File-time spacing for effective tempo: faster playback ⇒ shorter period on the scope.
    const period = 60 / (beat.bpm * r)
    if (!(period > 0)) return []
    const out: { x: number; bar: boolean }[] = []
    let k = 0
    while (true) {
      const t = beat.phaseOffset + k * period
      if (t >= durationSec) break
      out.push({ x: (t / durationSec) * w, bar: k % 4 === 0 })
      k += 1
      if (k > 4096) break
    }
    return out
  }, [beat, durationSec, w, playbackRate])

  const playheadX =
    durationSec > 0 && Number.isFinite(currentTimeSec)
      ? (Math.min(Math.max(0, currentTimeSec), durationSec) / durationSec) * w
      : 0

  const gid = `${uid}-${deck}`

  return (
    <div
      className={`library-dual-wave-stack__svg-wrap min-h-0 min-w-[1200px] shrink-0 ${
        onSeek && durationSec > 0 ? 'touch-none cursor-grab active:cursor-grabbing' : ''
      }`}
      role={onSeek && durationSec > 0 ? 'slider' : undefined}
      tabIndex={onSeek && durationSec > 0 ? 0 : undefined}
      aria-label={onSeek && durationSec > 0 ? `Seek deck ${deck}` : undefined}
      aria-valuemin={0}
      aria-valuemax={durationSec > 0 ? Math.round(durationSec) : 0}
      aria-valuenow={durationSec > 0 ? Math.round(currentTimeSec) : 0}
      onPointerDown={(e) => {
        if (!onSeek || !(durationSec > 0)) return
        const t = pointerToTime(e.clientX)
        if (t == null) return
        scrubbingRef.current = true
        e.currentTarget.setPointerCapture(e.pointerId)
        onSeek(t)
      }}
      onPointerMove={(e) => {
        if (!onSeek || !scrubbingRef.current) return
        const t = pointerToTime(e.clientX)
        if (t == null) return
        onSeek(t)
      }}
      onPointerUp={(e) => {
        scrubbingRef.current = false
        try {
          e.currentTarget.releasePointerCapture(e.pointerId)
        } catch {
          /* ignore */
        }
      }}
      onPointerCancel={(e) => {
        scrubbingRef.current = false
        try {
          e.currentTarget.releasePointerCapture(e.pointerId)
        } catch {
          /* ignore */
        }
      }}
      onKeyDown={(e) => {
        if (!onSeek || !(durationSec > 0)) return
        const step = Math.max(1, durationSec / 200)
        if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
          e.preventDefault()
          onSeek(Math.max(0, currentTimeSec - step))
        } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
          e.preventDefault()
          onSeek(Math.min(durationSec, currentTimeSec + step))
        }
      }}
    >
      <svg
        className="pointer-events-none block h-[5.25rem] w-full min-w-0 sm:h-[5.75rem] xl:h-[6.25rem]"
        viewBox={`0 0 ${w} ${h}`}
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id={`${gid}-fill`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={accent} stopOpacity="0.55" />
            <stop offset="50%" stopColor={accent} stopOpacity="0.12" />
            <stop offset="100%" stopColor={accent} stopOpacity="0.38" />
          </linearGradient>
          <filter id={`${gid}-glow`} x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="1.2" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <rect x="0" y="0" width={w} height={h} fill="rgba(4,6,10,0.96)" rx="2" />
        <line
          x1={0}
          x2={w}
          y1={h / 2}
          y2={h / 2}
          stroke="rgba(255,255,255,0.06)"
          strokeWidth={0.75}
          vectorEffect="non-scaling-stroke"
        />
        {fillPath ? (
          <path d={fillPath} fill={`url(#${gid}-fill)`} opacity={0.92} />
        ) : null}
        {edgePath ? (
          <path
            d={edgePath}
            fill="none"
            stroke={accent}
            strokeWidth={1.35}
            strokeLinejoin="round"
            strokeLinecap="round"
            filter={`url(#${gid}-glow)`}
            opacity={0.98}
          />
        ) : null}
        {beatLines.map((bl, i) => (
          <line
            key={i}
            x1={bl.x}
            x2={bl.x}
            y1={0}
            y2={h}
            stroke={bl.bar ? 'rgba(255,255,255,0.42)' : 'rgba(255,255,255,0.14)'}
            strokeWidth={bl.bar ? 2.6 : 1}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {crossfadeX > 0 && crossfadeX < w ? (
          <line
            x1={crossfadeX}
            x2={crossfadeX}
            y1={0}
            y2={h}
            stroke="rgba(255,255,255,0.22)"
            strokeWidth={1.25}
            strokeDasharray="4 3"
            vectorEffect="non-scaling-stroke"
          />
        ) : null}
        {loading && !fillPath ? (
          <text
            x={w / 2}
            y={h / 2 + 4}
            textAnchor="middle"
            fill="rgba(148,163,184,0.5)"
            fontSize="16"
            fontFamily="ui-monospace, monospace"
          >
            …
          </text>
        ) : null}
        <line
          x1={playheadX}
          x2={playheadX}
          y1={1}
          y2={h - 1}
          stroke={accent}
          strokeWidth={2.25}
          opacity={0.95}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  )
}

type StackProps = {
  peaksA: Float32Array | null
  durationSecA: number
  currentTimeSecA: number
  beatA: BeatAnalysis | null
  loadingA?: boolean
  peaksB: Float32Array | null
  durationSecB: number
  currentTimeSecB: number
  beatB: BeatAnalysis | null
  loadingB?: boolean
  /** 0–100 mixer position (visual guide aligned to waveform width). */
  crossfade: number
  /** Playback speed for beat grid (effective tempo); default 1. */
  rateA?: number
  rateB?: number
  /** When either deck is playing, scope auto-scrolls to keep the playhead in view. */
  playingA?: boolean
  playingB?: boolean
  onSeekA?: (timeSec: number) => void
  onSeekB?: (timeSec: number) => void
}

const VB_W = 1200
const ROW_H = 88

export function DualDeckWaveformStack({
  peaksA,
  durationSecA,
  currentTimeSecA,
  beatA,
  loadingA,
  peaksB,
  durationSecB,
  currentTimeSecB,
  beatB,
  loadingB,
  crossfade,
  rateA = 1,
  rateB = 1,
  playingA = false,
  playingB = false,
  onSeekA,
  onSeekB,
}: StackProps) {
  const uid = useId().replace(/:/g, '')
  const crossfadeX = (Math.max(0, Math.min(100, crossfade)) / 100) * VB_W

  const scrollRef = useRef<HTMLDivElement>(null)
  const scrollProgrammatic = useRef(false)
  const userOverrideUntil = useRef(0)

  const anyPlaying = playingA || playingB

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    if (!anyPlaying) return
    if (typeof window !== 'undefined' && Date.now() < userOverrideUntil.current) return

    const p = Math.max(0, Math.min(1, crossfade / 100))
    const fa = durationSecA > 0 ? currentTimeSecA / durationSecA : 0
    const fb = durationSecB > 0 ? currentTimeSecB / durationSecB : 0
    const frac = (1 - p) * fa + p * fb

    const maxScroll = el.scrollWidth - el.clientWidth
    if (maxScroll <= 0) return

    const target = frac * el.scrollWidth - el.clientWidth / 2
    scrollProgrammatic.current = true
    el.scrollLeft = Math.max(0, Math.min(maxScroll, target))
    requestAnimationFrame(() => {
      scrollProgrammatic.current = false
    })
  }, [
    currentTimeSecA,
    currentTimeSecB,
    crossfade,
    durationSecA,
    durationSecB,
    anyPlaying,
  ])

  const onScopeScroll = () => {
    if (scrollProgrammatic.current) return
    userOverrideUntil.current = Date.now() + 2200
  }

  return (
    <div
      className="library-dual-wave-stack w-full min-w-0 rounded-xl border border-white/[0.1] bg-[#030508]/95 p-2 shadow-[inset_0_0_40px_rgba(0,30,60,0.35),0_0_0_1px_rgba(255,122,24,0.08)] sm:p-2.5 lg:max-h-[min(44vh,340px)] lg:overflow-y-auto lg:overscroll-y-contain"
      role="group"
      aria-label="Deck waveforms — A above B, shared timeline left to right"
    >
      <p className="mb-2 px-1 text-left font-mono text-[8px] font-semibold uppercase tracking-[0.28em] text-slate-500">
        scope — beat grid follows pitch / effective BPM; scroll horizontally; crossfade blends which playhead drives scroll
      </p>
      <div className="flex min-h-0 min-w-0 gap-2">
        <div
          className="flex shrink-0 flex-col justify-start gap-0 pt-2 font-mono text-[10px] font-extrabold tracking-[0.2em]"
          aria-hidden
        >
          <span className="flex h-[5.25rem] items-start text-[#ff7a18] sm:h-[5.75rem] xl:h-[6.25rem]">A</span>
          <div className="mx-1 my-0.5 h-px w-4 bg-gradient-to-r from-transparent via-white/20 to-transparent sm:mx-2" />
          <span className="flex h-[5.25rem] items-start text-[#5ec8ff] sm:h-[5.75rem] xl:h-[6.25rem]">B</span>
        </div>
        <div
          ref={scrollRef}
          onScroll={onScopeScroll}
          className="library-dual-wave-stack__scroll min-h-0 min-w-0 flex-1 overflow-x-auto overscroll-x-contain"
        >
          <div className="flex min-w-0 flex-col gap-1.5 pr-0.5">
            <WaveformStrip
              deck="A"
              peaks={peaksA}
              durationSec={durationSecA}
              currentTimeSec={currentTimeSecA}
              beat={beatA}
              playbackRate={rateA}
              loading={loadingA}
              w={VB_W}
              h={ROW_H}
              crossfadeX={crossfadeX}
              uid={uid}
              scrollRef={scrollRef}
              onSeek={onSeekA}
            />
            <div
              className="mx-6 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent sm:mx-8"
              aria-hidden
            />
            <WaveformStrip
              deck="B"
              peaks={peaksB}
              durationSec={durationSecB}
              currentTimeSec={currentTimeSecB}
              beat={beatB}
              playbackRate={rateB}
              loading={loadingB}
              w={VB_W}
              h={ROW_H}
              crossfadeX={crossfadeX}
              uid={uid}
              scrollRef={scrollRef}
              onSeek={onSeekB}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
