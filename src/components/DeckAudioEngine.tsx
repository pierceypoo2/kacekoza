import { useEffect, useRef, type MutableRefObject } from 'react'
import {
  applyDeckFxParams,
  closeDeckFxGraph,
  createDeckFxGraph,
  resumeAudioCtx,
  type DeckFxGraph,
  type DeckFxParams,
} from '../audio/deckEffectsGraph'

type Props = {
  src: string
  playing: boolean
  onPlayingChange: (playing: boolean) => void
  onReady: () => void
  fx: DeckFxParams
}

function fireReadyOnce(readyFired: MutableRefObject<boolean>, onReady: () => void) {
  if (!readyFired.current) {
    readyFired.current = true
    onReady()
  }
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
 * Local deck: Web Audio FX chain (gain/EQ/filter/reverb) + channel level on master gain.
 * Falls back to HTML5 volume only if Web Audio cannot be created.
 *
 * Important: `createMediaElementSource()` may only be called once per HTMLMediaElement.
 * We never close/recreate the graph on `src` changes — only swap `audio.src` and reuse the graph.
 * The graph is torn down only on unmount.
 */
export function DeckAudioEngine({ src, playing, onPlayingChange, onReady, fx }: Props) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const graphRef = useRef<DeckFxGraph | null>(null)
  const useDirectRef = useRef(false)
  const readyFired = useRef(false)
  const fxRef = useRef(fx)

  useEffect(() => {
    fxRef.current = fx
  }, [fx])

  useEffect(() => {
    const a = audioRef.current
    if (!a) return
    a.pause()
    readyFired.current = false
    a.src = src
    a.load()
  }, [src])

  useEffect(() => {
    const a = audioRef.current
    if (!a) return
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
        if (cancelled || graphRef.current || useDirectRef.current) return
        const g = createDeckFxGraph(a)
        if (g) {
          graphRef.current = g
          a.volume = 1
          applyDeckFxParams(g, fxRef.current)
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
  }, [src])

  useEffect(() => {
    const a = audioRef.current
    if (!a) return

    void (async () => {
      const g = graphRef.current
      if (g && !useDirectRef.current) {
        applyDeckFxParams(g, fxRef.current)
        await resumeAudioCtx(g.ctx)
      } else if (useDirectRef.current) {
        a.volume = Math.max(0, Math.min(1, fxRef.current.chLevel / 100))
      }

      if (playing) {
        await waitForPlaybackReady(a)
        try {
          await a.play()
        } catch {
          onPlayingChange(false)
        }
      } else {
        a.pause()
      }
    })()
  }, [src, playing, onPlayingChange])

  useEffect(() => {
    const a = audioRef.current
    if (!a) return

    const pushFx = () => {
      if (graphRef.current && !useDirectRef.current) {
        applyDeckFxParams(graphRef.current, fx)
        void resumeAudioCtx(graphRef.current.ctx)
      } else if (useDirectRef.current) {
        a.volume = Math.max(0, Math.min(1, fx.chLevel / 100))
      }
    }

    pushFx()
    queueMicrotask(pushFx)
  }, [fx])

  useEffect(() => {
    const a = audioRef.current
    return () => {
      closeDeckFxGraph(graphRef.current)
      graphRef.current = null
      useDirectRef.current = false
      a?.pause()
    }
  }, [])

  return (
    <audio
      ref={audioRef}
      className="sr-only"
      playsInline
      preload="auto"
      onCanPlayThrough={() => fireReadyOnce(readyFired, onReady)}
      onCanPlay={() => fireReadyOnce(readyFired, onReady)}
      onLoadedData={() => fireReadyOnce(readyFired, onReady)}
      onPlay={() => {
        const g = graphRef.current
        if (g) void resumeAudioCtx(g.ctx)
        onPlayingChange(true)
      }}
      onPause={() => onPlayingChange(false)}
      onEnded={() => onPlayingChange(false)}
    />
  )
}
