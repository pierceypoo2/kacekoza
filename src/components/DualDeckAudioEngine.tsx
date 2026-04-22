import { useEffect, useRef, type MutableRefObject } from 'react'
import {
  applyDeckFxParams,
  applyDualDeckCrossfade,
  closeDualDeckFxGraph,
  createDualDeckFxGraph,
  resumeAudioCtx,
  type DeckFxParams,
  type DualDeckFxGraph,
} from '../audio/deckEffectsGraph'
import type { BeatAnalysis } from '../lib/beatAnalysis'

type Props = {
  srcA: string
  srcB: string
  playingA: boolean
  playingB: boolean
  /** 0 = full deck A, 100 = full deck B */
  crossfade: number
  onPlayingAChange: (playing: boolean) => void
  onPlayingBChange: (playing: boolean) => void
  onDeckAReady: () => void
  onDeckBReady: () => void
  fx: DeckFxParams
  /** When both are set and this is true, slave deck matches master tempo (playback rate); positions stay independent. */
  beatSyncEnabled?: boolean
  beatA?: BeatAnalysis | null
  beatB?: BeatAnalysis | null
  /** Per-deck playback speed when beat sync is off (1.0 = normal). Ignored while beat sync is on. */
  rateA?: number
  rateB?: number
  /** ~30fps updates for waveform playheads (optional). */
  onPlaybackTimes?: (timeA: number, timeB: number) => void
  /** Imperative seek: bump `id` to apply `time` seconds on deck A. */
  seekA?: { time: number; id: number } | null
  seekB?: { time: number; id: number } | null
}

function fireReadyOnce(readyFired: MutableRefObject<boolean>, onReady: () => void) {
  if (!readyFired.current) {
    readyFired.current = true
    onReady()
  }
}

/** Matches HTMLMediaElement playbackRate limits used for both decks. */
export function clampPlaybackRate(r: number): number {
  return Math.max(0.88, Math.min(1.12, r))
}

/** Same effective rates as the engine applies — use so the scope grid matches audible tempo. */
export function effectiveDeckPlaybackRatesForWaveform(p: {
  beatSyncEnabled: boolean
  beatA: BeatAnalysis | null | undefined
  beatB: BeatAnalysis | null | undefined
  playingA: boolean
  playingB: boolean
  rateA: number
  rateB: number
}): { rateA: number; rateB: number } {
  const { beatSyncEnabled, beatA, beatB, playingA, playingB, rateA, rateB } = p
  const ba = beatA
  const bb = beatB
  const syncOn = beatSyncEnabled && ba && bb
  if (!syncOn) {
    return { rateA: clampPlaybackRate(rateA), rateB: clampPlaybackRate(rateB) }
  }
  if (playingA && playingB && ba && bb) {
    return { rateA: 1, rateB: clampPlaybackRate(ba.bpm / bb.bpm) }
  }
  return { rateA: clampPlaybackRate(rateA), rateB: clampPlaybackRate(rateB) }
}

function clampSeekTime(audio: HTMLAudioElement, t: number) {
  const d = audio.duration
  if (d && Number.isFinite(d) && d > 0) {
    return Math.max(0, Math.min(d, t))
  }
  return Math.max(0, t)
}

function waitForPlaybackReady(a: HTMLAudioElement): Promise<void> {
  if (a.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
    return Promise.resolve()
  }
  return new Promise((resolve) => {
    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      a.removeEventListener('canplay', finish)
      a.removeEventListener('loadeddata', finish)
      a.removeEventListener('error', finish)
      resolve()
    }
    a.addEventListener('canplay', finish, { once: true })
    a.addEventListener('loadeddata', finish, { once: true })
    a.addEventListener('error', finish, { once: true })
    queueMicrotask(() => {
      if (a.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) finish()
    })
  })
}

/**
 * Two local decks, one AudioContext, shared FX + channel level, equal-power crossfade.
 * Each deck can play, pause, and load sources independently.
 */
export function DualDeckAudioEngine({
  srcA,
  srcB,
  playingA,
  playingB,
  crossfade,
  onPlayingAChange,
  onPlayingBChange,
  onDeckAReady,
  onDeckBReady,
  fx,
  beatSyncEnabled = true,
  beatA = null,
  beatB = null,
  rateA = 1,
  rateB = 1,
  onPlaybackTimes,
  seekA = null,
  seekB = null,
}: Props) {
  const audioARef = useRef<HTMLAudioElement>(null)
  const audioBRef = useRef<HTMLAudioElement>(null)
  const graphRef = useRef<DualDeckFxGraph | null>(null)
  const useDirectRef = useRef(false)
  const readyFiredA = useRef(false)
  const readyFiredB = useRef(false)
  const fxRef = useRef(fx)
  const crossfadeRef = useRef(crossfade)
  const playingARef = useRef(playingA)
  const playingBRef = useRef(playingB)
  const beatARef = useRef(beatA)
  const beatBRef = useRef(beatB)
  const beatSyncEnabledRef = useRef(beatSyncEnabled)
  const onPlayingAChangeRef = useRef(onPlayingAChange)
  const onPlayingBChangeRef = useRef(onPlayingBChange)
  const onDeckAReadyRef = useRef(onDeckAReady)
  const onDeckBReadyRef = useRef(onDeckBReady)
  const rateARef = useRef(rateA)
  const rateBRef = useRef(rateB)
  const onPlaybackTimesRef = useRef(onPlaybackTimes)

  useEffect(() => {
    rateARef.current = rateA
  }, [rateA])

  useEffect(() => {
    rateBRef.current = rateB
  }, [rateB])

  useEffect(() => {
    onPlaybackTimesRef.current = onPlaybackTimes
  }, [onPlaybackTimes])

  useEffect(() => {
    playingARef.current = playingA
  }, [playingA])

  useEffect(() => {
    playingBRef.current = playingB
  }, [playingB])

  useEffect(() => {
    onPlayingAChangeRef.current = onPlayingAChange
  }, [onPlayingAChange])

  useEffect(() => {
    onPlayingBChangeRef.current = onPlayingBChange
  }, [onPlayingBChange])

  useEffect(() => {
    onDeckAReadyRef.current = onDeckAReady
  }, [onDeckAReady])

  useEffect(() => {
    onDeckBReadyRef.current = onDeckBReady
  }, [onDeckBReady])

  useEffect(() => {
    beatARef.current = beatA
    beatBRef.current = beatB
  }, [beatA, beatB])

  useEffect(() => {
    beatSyncEnabledRef.current = beatSyncEnabled
  }, [beatSyncEnabled])

  useEffect(() => {
    fxRef.current = fx
  }, [fx])

  useEffect(() => {
    crossfadeRef.current = crossfade
  }, [crossfade])

  useEffect(() => {
    const a = audioARef.current
    if (!a || !seekA) return
    a.currentTime = clampSeekTime(a, seekA.time)
  }, [seekA])

  useEffect(() => {
    const b = audioBRef.current
    if (!b || !seekB) return
    b.currentTime = clampSeekTime(b, seekB.time)
  }, [seekB])

  useEffect(() => {
    if (!onPlaybackTimes) return
    let frame = 0
    let last = performance.now() - 34
    const loop = () => {
      const now = performance.now()
      const a = audioARef.current
      const b = audioBRef.current
      const cb = onPlaybackTimesRef.current
      if (a && b && cb && now - last >= 33) {
        last = now
        cb(a.currentTime, b.currentTime)
      }
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [onPlaybackTimes])

  /** Tempo: with beat sync, deck A is always tempo master at 1.0× and B follows BPM ratio while both play. Crossfader only affects mix, not tempo. */
  useEffect(() => {
    const a = audioARef.current
    const b = audioBRef.current
    if (!a || !b) return
    const ba = beatARef.current
    const bb = beatBRef.current
    const syncOn = beatSyncEnabledRef.current && ba && bb
    if (!syncOn) {
      a.playbackRate = clampPlaybackRate(rateARef.current)
      b.playbackRate = clampPlaybackRate(rateBRef.current)
      return
    }
    if (playingA && playingB && ba && bb) {
      a.playbackRate = 1
      b.playbackRate = clampPlaybackRate(ba.bpm / bb.bpm)
    } else {
      a.playbackRate = clampPlaybackRate(rateARef.current)
      b.playbackRate = clampPlaybackRate(rateBRef.current)
    }
  }, [playingA, playingB, beatA, beatB, beatSyncEnabled, rateA, rateB, srcA, srcB])

  /** Reload only deck A — avoids pausing/reloading deck B when the other deck advances tracks. */
  useEffect(() => {
    const a = audioARef.current
    if (!a) return
    a.pause()
    readyFiredA.current = false
    a.playbackRate = 1
    a.src = srcA
    a.load()
  }, [srcA])

  /** Reload only deck B — avoids pausing/reloading deck A when the other deck advances tracks. */
  useEffect(() => {
    const b = audioBRef.current
    if (!b) return
    b.pause()
    readyFiredB.current = false
    b.playbackRate = 1
    b.src = srcB
    b.load()
  }, [srcB])

  useEffect(() => {
    const a = audioARef.current
    const b = audioBRef.current
    if (!a || !b) return
    if (graphRef.current || useDirectRef.current) return

    let cancelled = false

    void (async () => {
      try {
        if (a.readyState < HTMLMediaElement.HAVE_METADATA && a.src) {
          await new Promise<void>((resolve) => {
            a.addEventListener('loadedmetadata', () => resolve(), { once: true })
            a.addEventListener('error', () => resolve(), { once: true })
          })
        }
        if (b.readyState < HTMLMediaElement.HAVE_METADATA && b.src) {
          await new Promise<void>((resolve) => {
            b.addEventListener('loadedmetadata', () => resolve(), { once: true })
            b.addEventListener('error', () => resolve(), { once: true })
          })
        }
        if (cancelled || graphRef.current || useDirectRef.current) return
        const g = createDualDeckFxGraph(a, b)
        if (g) {
          graphRef.current = g
          a.volume = 1
          b.volume = 1
          applyDeckFxParams(g.graphA, fxRef.current)
          applyDeckFxParams(g.graphB, fxRef.current)
          applyDualDeckCrossfade(g, crossfadeRef.current)
          await resumeAudioCtx(g.ctx)
        } else {
          useDirectRef.current = true
        }
      } catch {
        if (!cancelled) {
          graphRef.current = null
          useDirectRef.current = true
        }
      }
    })()

    return () => {
      cancelled = true
    }
  }, [srcA, srcB])

  useEffect(() => {
    const a = audioARef.current
    const b = audioBRef.current
    if (!a || !b) return

    void (async () => {
      const g = graphRef.current
      if (g && !useDirectRef.current) {
        applyDeckFxParams(g.graphA, fxRef.current)
        applyDeckFxParams(g.graphB, fxRef.current)
        applyDualDeckCrossfade(g, crossfadeRef.current)
        await resumeAudioCtx(g.ctx)
      } else if (useDirectRef.current) {
        const vol = Math.max(0, Math.min(1, fxRef.current.chLevel / 100))
        a.volume = vol
        b.volume = vol
      }

      if (playingA) {
        await waitForPlaybackReady(a)
        try {
          await a.play()
        } catch {
          onPlayingAChangeRef.current(false)
        }
      } else {
        a.pause()
      }

      if (playingB) {
        await waitForPlaybackReady(b)
        try {
          await b.play()
        } catch {
          onPlayingBChangeRef.current(false)
        }
      } else {
        b.pause()
      }
    })()
  }, [srcA, srcB, playingA, playingB])

  useEffect(() => {
    const g = graphRef.current
    if (g && !useDirectRef.current) {
      applyDualDeckCrossfade(g, crossfade)
    }
  }, [crossfade])

  useEffect(() => {
    const a = audioARef.current
    const b = audioBRef.current
    if (!a || !b) return

    const pushFx = () => {
      if (graphRef.current && !useDirectRef.current) {
        applyDeckFxParams(graphRef.current.graphA, fx)
        applyDeckFxParams(graphRef.current.graphB, fx)
        applyDualDeckCrossfade(graphRef.current, crossfadeRef.current)
        void resumeAudioCtx(graphRef.current.ctx)
      } else if (useDirectRef.current) {
        const vol = Math.max(0, Math.min(1, fx.chLevel / 100))
        a.volume = vol
        b.volume = vol
      }
    }

    pushFx()
    queueMicrotask(pushFx)
  }, [fx])

  useEffect(() => {
    const aEl = audioARef.current
    const bEl = audioBRef.current
    return () => {
      closeDualDeckFxGraph(graphRef.current)
      graphRef.current = null
      useDirectRef.current = false
      aEl?.pause()
      bEl?.pause()
    }
  }, [])

  const tryDeckAReady = () => {
    const a = audioARef.current
    if (a && a.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      fireReadyOnce(readyFiredA, () => onDeckAReadyRef.current())
    }
  }

  const tryDeckBReady = () => {
    const b = audioBRef.current
    if (b && b.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      fireReadyOnce(readyFiredB, () => onDeckBReadyRef.current())
    }
  }

  return (
    <>
      <audio
        ref={audioARef}
        className="sr-only"
        playsInline
        preload="auto"
        onCanPlayThrough={tryDeckAReady}
        onCanPlay={tryDeckAReady}
        onLoadedData={tryDeckAReady}
        onPlay={() => {
          const g = graphRef.current
          if (g) void resumeAudioCtx(g.ctx)
        }}
        onEnded={() => {
          onPlayingAChangeRef.current(false)
        }}
      />
      <audio
        ref={audioBRef}
        className="sr-only"
        playsInline
        preload="auto"
        onCanPlayThrough={tryDeckBReady}
        onCanPlay={tryDeckBReady}
        onLoadedData={tryDeckBReady}
        onPlay={() => {
          const g = graphRef.current
          if (g) void resumeAudioCtx(g.ctx)
        }}
        onEnded={() => {
          onPlayingBChangeRef.current(false)
        }}
      />
    </>
  )
}
