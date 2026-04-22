import type { BeatAnalysis } from '../lib/beatAnalysis'
import { formatKeyDisplay } from '../lib/harmonicMix'

type Props = {
  deck: 'A' | 'B'
  beat: BeatAnalysis | null
  rate: number
  onRateChange: (rate: number) => void
  beatSyncOn: boolean
  /** From filename `[Key].mp3`, else ID3 TKEY when present. Desktop dual-deck only in parent layout. */
  musicalKey?: string | null
  /** When beat analysis is still loading, show BPM from track metadata or saved analysis. */
  bpmFallback?: number | null
}

function clampRate(r: number) {
  return Math.max(0.88, Math.min(1.12, r))
}

export function DeckPitchBpmRow({
  deck,
  beat,
  rate,
  onRateChange,
  beatSyncOn,
  musicalKey,
  bpmFallback,
}: Props) {
  const tag = deck === 'A' ? 'A' : 'B'
  const accent = deck === 'A' ? 'text-[#ff7a18]' : 'text-[#5ec8ff]'
  const rawBpm =
    beat && beat.bpm > 0
      ? beat.bpm
      : bpmFallback != null && bpmFallback > 0 && Number.isFinite(bpmFallback)
        ? bpmFallback
        : 0
  const bpmLabel =
    rawBpm > 0
      ? `${Math.abs(rawBpm - Math.round(rawBpm)) < 0.02 ? Math.round(rawBpm).toString() : rawBpm.toFixed(1)} BPM`
      : '— BPM'
  const effectiveBpm =
    rawBpm > 0 ? (rawBpm * rate).toFixed(rate === 1 ? 0 : 1) : null
  const keyLabel = formatKeyDisplay(musicalKey)

  return (
    <div className="flex w-full min-w-0 flex-col gap-1 text-left">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 font-mono text-[9px] uppercase tracking-[0.16em] text-slate-400">
        <span className={accent}>
          deck {tag} · {bpmLabel}
          <span className="ml-1.5 font-semibold normal-case tracking-normal text-slate-300">
            · key <span className="tabular-nums text-slate-100">{keyLabel}</span>
          </span>
        </span>
        {!beatSyncOn && effectiveBpm && rawBpm > 0 ? (
          <span className="text-slate-500">now ~{effectiveBpm} BPM</span>
        ) : beatSyncOn ? (
          <span className="text-slate-500">pitch locked (beat sync)</span>
        ) : null}
      </div>
      <label className="flex min-w-0 items-center gap-2 font-mono text-[8px] uppercase tracking-[0.12em] text-slate-500">
        <span className="shrink-0">pitch</span>
        <input
          type="range"
          min={88}
          max={112}
          step={0.25}
          value={Math.round(rate * 400) / 4}
          disabled={beatSyncOn}
          onChange={(e) => onRateChange(clampRate(Number(e.target.value) / 100))}
          className="min-w-0 flex-1 accent-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-40"
          aria-label={`Deck ${tag} playback speed`}
        />
        <span className="w-10 shrink-0 tabular-nums text-slate-300">
          {(rate * 100).toFixed(1)}%
        </span>
      </label>
    </div>
  )
}
