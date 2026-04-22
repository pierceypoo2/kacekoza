import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Track } from '../data/tracks'
import { analyzeDeckBeats } from '../lib/beatAnalysis'
import { estimateMusicalKeyFromAudioUrl } from '../lib/audioKeyEstimation'
import { formatKeyDisplay } from '../lib/harmonicMix'
import { getEmbeddedMusicalKey } from '../lib/mp3EmbeddedArt'
import {
  loadAnalyzedBpms,
  loadAnalyzedKeys,
  saveAnalyzedBpm,
  saveAnalyzedKey,
} from '../lib/trackKeyCache'

type Props = {
  open: boolean
  onClose: () => void
  localTracks: Track[]
  streamTracks: Track[]
}

function displayKeyCell(t: Track, analyzed: Record<string, string>): string {
  const raw = t.musicalKey?.trim() || analyzed[t.id]?.trim()
  return formatKeyDisplay(raw ?? null)
}

function displayBpm(t: Track, bpms: Record<string, number>): string {
  if (t.bpm != null && t.bpm > 0) {
    const x = t.bpm
    return Math.abs(x - Math.round(x)) < 0.02 ? `${Math.round(x)}` : x.toFixed(1)
  }
  const b = bpms[t.id]
  if (b != null && b > 0) {
    return Math.abs(b - Math.round(b)) < 0.02 ? `${Math.round(b)}` : b.toFixed(1)
  }
  return '—'
}

export function TrackCatalogPanel({
  open,
  onClose,
  localTracks,
  streamTracks,
}: Props) {
  const [analyzedKeys, setAnalyzedKeys] = useState<Record<string, string>>(() => loadAnalyzedKeys())
  const [analyzedBpms, setAnalyzedBpms] = useState<Record<string, number>>(() => loadAnalyzedBpms())
  const [busyId, setBusyId] = useState<string | null>(null)

  const refreshCache = useCallback(() => {
    setAnalyzedKeys(loadAnalyzedKeys())
    setAnalyzedBpms(loadAnalyzedBpms())
  }, [])

  useEffect(() => {
    if (!open) return
    refreshCache()
  }, [open, refreshCache])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const analyzeOne = useCallback(
    async (t: Track) => {
      if (!t.deckAudioUrl) return
      setBusyId(t.id)
      try {
        const tag = await getEmbeddedMusicalKey(t.deckAudioUrl)
        let key = tag?.trim() || null
        if (!key) {
          key = await estimateMusicalKeyFromAudioUrl(t.deckAudioUrl)
        }
        if (key) {
          saveAnalyzedKey(t.id, key)
        }

        const beat = await analyzeDeckBeats(t.deckAudioUrl, t.bpm ?? undefined)
        if (beat?.bpm && beat.bpm > 0) {
          saveAnalyzedBpm(t.id, beat.bpm)
        }
        refreshCache()
      } finally {
        setBusyId(null)
      }
    },
    [refreshCache],
  )

  const sections = useMemo(
    () => [
      { title: 'Local library', tracks: localTracks, canAnalyze: true as const },
      { title: 'Stream catalog', tracks: streamTracks, canAnalyze: false as const },
    ],
    [localTracks, streamTracks],
  )

  if (!open) return null

  return (
    <div
      className="track-catalog-overlay fixed inset-0 z-[130] flex items-end justify-center sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="track-catalog-title"
    >
      <button
        type="button"
        className="absolute inset-0 bg-black/70 backdrop-blur-[2px]"
        aria-label="Close track list"
        onClick={onClose}
      />
      <div className="relative z-10 flex max-h-[min(92dvh,44rem)] w-full max-w-lg flex-col rounded-t-2xl border border-white/[0.1] bg-[#0c0c12]/98 shadow-[0_-8px_48px_rgba(0,0,0,0.65)] sm:rounded-2xl">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-3 sm:px-5">
          <div>
            <h2 id="track-catalog-title" className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#8a929e]">
              Tracks
            </h2>
            <p className="mt-0.5 max-w-[22rem] text-left text-[11px] leading-snug text-[#6b7280]">
              Analysis is for <span className="text-[#9ca3af]">local files</span> only (decoded in your browser).
              SoundCloud tracks open from the title link; the widget has no file for key/BPM here.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-md border border-white/15 bg-[#141822]/90 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#b8c0cc] transition hover:border-white/30 hover:bg-[#1a1f2a]"
          >
            Close
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 sm:px-4 sm:py-4">
          {sections.map(({ title, tracks, canAnalyze }) =>
            tracks.length === 0 ? null : (
              <section key={title} className="mb-6 last:mb-0">
                <h3 className="mb-2 px-1 font-mono text-[9px] font-bold uppercase tracking-[0.28em] text-[#5a6270]">
                  {title}
                </h3>
                <ul className="flex flex-col gap-1.5">
                  {tracks.map((t) => {
                    const keyLabel = displayKeyCell(t, analyzedKeys)
                    const bpmLabel = displayBpm(t, analyzedBpms)
                    const loading = busyId === t.id
                    const scUrl = (t.soundcloudUrl ?? '').trim()
                    const titleContent =
                      !canAnalyze && scUrl ? (
                        <a
                          href={scUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${t.title} on SoundCloud`}
                          className="truncate font-mono text-[12px] font-semibold tracking-wide text-[#dce4ec] decoration-[#ff7a18]/50 underline-offset-2 transition hover:text-[#ffb020] hover:decoration-[#ffb020]"
                        >
                          {t.title}
                          <span className="ml-1 inline text-[10px] font-normal text-[#8a929e]" aria-hidden>
                            ↗
                          </span>
                        </a>
                      ) : (
                        <span className="truncate font-mono text-[12px] font-semibold tracking-wide text-[#dce4ec]">
                          {t.title}
                        </span>
                      )
                    return (
                      <li
                        key={t.id}
                        className="flex flex-col gap-2 rounded-lg border border-white/[0.06] bg-[#101018]/95 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                      >
                        <div className="min-w-0 flex-1 text-left">
                          <p className="truncate">{titleContent}</p>
                          {(t.artist ?? '').trim() !== '' ? (
                            <p className="truncate font-mono text-[10px] text-[#7a8494]">{t.artist}</p>
                          ) : null}
                        </div>
                        {canAnalyze ? (
                          <div className="flex shrink-0 flex-wrap items-center gap-2 sm:gap-3">
                            <span className="max-w-[14rem] text-center font-mono text-[10px] leading-snug text-[#5ec8ff] sm:text-left">
                              {keyLabel}
                            </span>
                            <span className="min-w-[3.25rem] text-center font-mono text-[11px] tabular-nums text-[#fbbf24]">
                              {bpmLabel}
                              <span className="ml-0.5 text-[8px] uppercase text-[#78716c]">bpm</span>
                            </span>
                            <button
                              type="button"
                              disabled={loading}
                              onClick={() => void analyzeOne(t)}
                              className="rounded border border-[#ff7a18]/35 bg-[#1a1510]/90 px-2 py-1 font-mono text-[9px] font-bold uppercase tracking-wider text-[#ffb020] transition enabled:hover:border-[#ff7a18]/60 enabled:hover:bg-[#241c14] disabled:opacity-45"
                            >
                              {loading ? '…' : 'Analyze'}
                            </button>
                          </div>
                        ) : null}
                      </li>
                    )
                  })}
                </ul>
              </section>
            ),
          )}
        </div>
      </div>
    </div>
  )
}
