import type { Dispatch, SetStateAction } from 'react'

type Props = {
  chLevel: number
  onChLevelChange: (v: number) => void
  widgetReady: boolean
  playing: boolean
  swapLocked: boolean
  multi: boolean
  onPlayPause: () => void
  onPrev: () => void
  onNext: () => void
  trackTitle?: string | null
  trackArtist?: string | null
  /** When false (SoundCloud stream), FX knobs are hidden. */
  showLibraryMixerControls: boolean
  fxGain: number
  onFxGainChange: Dispatch<SetStateAction<number>>
  fxReverb: number
  onFxReverbChange: Dispatch<SetStateAction<number>>
  fxHigh: number
  onFxHighChange: Dispatch<SetStateAction<number>>
  fxMid: number
  onFxMidChange: Dispatch<SetStateAction<number>>
  fxLow: number
  onFxLowChange: Dispatch<SetStateAction<number>>
  fxFilter: number
  onFxFilterChange: Dispatch<SetStateAction<number>>
  /** My Tracks dual-deck: crossfader + per-deck transport */
  libraryDualMode?: boolean
  crossfade?: number
  onCrossfadeChange?: (v: number) => void
  trackTitleB?: string | null
  trackArtistB?: string | null
  libraryPlayingA?: boolean
  libraryPlayingB?: boolean
  libraryDeckReadyA?: boolean
  libraryDeckReadyB?: boolean
  onLibraryPlayPauseA?: () => void
  onLibraryPlayPauseB?: () => void
  onLibraryPrevA?: () => void
  onLibraryNextA?: () => void
  onLibraryPrevB?: () => void
  onLibraryNextB?: () => void
  /** Dual library: match slave deck playback rate to master BPM (positions stay independent) */
  beatSyncEnabled?: boolean
  onBeatSyncEnabledChange?: (enabled: boolean) => void
  beatSyncHint?: 'off' | 'analyzing' | 'ready' | null
}

const LED_SEGMENTS = 10

/**
 * Center-detent knobs: 50 = 12 o'clock (neutral). Left/CCW = lower values, right/CW = higher.
 * Total arc is 90% of 270° (243°), split ±121.5° from center.
 */
const KNOB_HALF_SWEEP_DEG = (270 * 0.9) / 2

/** Snap near ends (0 / 100) and center (50) so neutral positions land cleanly. */
function detentFxKnob(v: number): number {
  const x = Math.round(Math.max(0, Math.min(100, v)))
  if (x <= 5) return 0
  if (x >= 95) return 100
  if (Math.abs(x - 50) <= 5) return 50
  return x
}

function knobAngleDeg(value: number) {
  const k = Math.max(0, Math.min(100, value))
  return ((k - 50) / 50) * KNOB_HALF_SWEEP_DEG
}

function AnalogKnob({
  id,
  label,
  value,
  onChange,
  zeroTick,
}: {
  id: string
  label: string
  value: number
  onChange: (v: number) => void
  zeroTick?: boolean
}) {
  const angle = knobAngleDeg(value)
  return (
    <div className="dj-knob-group">
      <label htmlFor={id} className="dj-knob-label">
        {label}
      </label>
      <div className="dj-knob-shell">
        <input
          id={id}
          type="range"
          min={0}
          max={100}
          step={1}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="dj-knob-input"
          aria-valuetext={`${label} ${value}`}
        />
        <div className={`dj-knob-face ${zeroTick ? 'dj-knob-face--zero-tick' : ''}`} aria-hidden>
          <div className="dj-knob-cap-ring" />
          <div className="dj-knob-pointer" style={{ transform: `rotate(${angle}deg)` }} />
        </div>
      </div>
    </div>
  )
}

function SignalLevelBlock({
  litCount,
  hot,
  chLevel,
  onChLevelChange,
}: {
  litCount: number
  hot: boolean
  chLevel: number
  onChLevelChange: (v: number) => void
}) {
  return (
    <>
      <div className="dj-mixer-meter-block dj-mixer-meter-block--inline">
        <span className="dj-mixer-slot-label">signal</span>
        <div className="dj-led-ladder" aria-hidden>
          {Array.from({ length: LED_SEGMENTS }, (_, i) => {
            const active = i < litCount
            const step = litCount <= 1 ? 1 : i / (litCount - 1)
            const glow = active ? 0.28 + step * 0.62 : undefined
            return (
              <div
                key={i}
                className={`dj-led-seg ${active && hot ? 'dj-led-seg--hot' : ''} ${!active ? 'dj-led-seg--off' : ''}`}
                style={{
                  opacity: active ? (hot ? glow : 0.32) : 0.09,
                }}
              />
            )
          })}
        </div>
      </div>
      <div className="dj-fader-block">
        <label className="dj-fader-label" htmlFor="dj-ch-level">
          level
        </label>
        <div className="dj-fader-rail dj-fader-rail--compact">
          <div className="dj-fader-slots" aria-hidden />
          <div className="dj-fader-rotate dj-fader-rotate--compact">
            <input
              id="dj-ch-level"
              type="range"
              min={0}
              max={100}
              value={chLevel}
              onChange={(e) => onChLevelChange(Number(e.target.value))}
              className="dj-fader-input"
            />
          </div>
        </div>
      </div>
    </>
  )
}

export function DJMixerPanel({
  chLevel,
  onChLevelChange,
  widgetReady,
  playing,
  swapLocked,
  multi,
  onPlayPause,
  onPrev,
  onNext,
  trackTitle,
  trackArtist,
  showLibraryMixerControls,
  fxGain,
  onFxGainChange,
  fxReverb,
  onFxReverbChange,
  fxHigh,
  onFxHighChange,
  fxMid,
  onFxMidChange,
  fxLow,
  onFxLowChange,
  fxFilter,
  onFxFilterChange,
  libraryDualMode = false,
  crossfade = 50,
  onCrossfadeChange,
  trackTitleB,
  trackArtistB,
  libraryPlayingA = false,
  libraryPlayingB = false,
  libraryDeckReadyA = false,
  libraryDeckReadyB = false,
  onLibraryPlayPauseA,
  onLibraryPlayPauseB,
  onLibraryPrevA,
  onLibraryNextA,
  onLibraryPrevB,
  onLibraryNextB,
  beatSyncEnabled = true,
  onBeatSyncEnabledChange,
  beatSyncHint = null,
}: Props) {
  const transportDisabled = !widgetReady || swapLocked
  const litCount = Math.max(0, Math.min(LED_SEGMENTS, Math.round((chLevel / 100) * LED_SEGMENTS)))
  const hot = playing && !swapLocked

  return (
    <div className="dj-mixer-chassis" role="group" aria-label="DJ mixer">
      <div className="dj-mixer-brand-row">
        <span className="dj-mixer-brand">kace koza</span>
        <span className="dj-mixer-model">digital deck</span>
      </div>

      {((trackTitle ?? '').trim() !== '' ||
        (libraryDualMode && (trackTitleB ?? '').trim() !== '')) && (
        <div
          className={`dj-track-readout ${libraryDualMode ? '!hidden md:!block' : ''}`}
          aria-live="polite"
        >
          <p className="dj-track-readout__label">now playing</p>
          <div className="dj-track-readout__bezel">
            <div className="dj-track-readout__mesh" aria-hidden />
            <div className="dj-track-readout__scan" aria-hidden />
            <div className="dj-track-readout__window">
              <div className="dj-track-readout__static dj-track-readout__static--clip">
                {libraryDualMode && (
                  <span className="dj-track-readout__deck-tag" aria-hidden>
                    A
                  </span>
                )}
                <span className="dj-track-readout__glyphs">
                  {trackTitle}
                  {(trackArtist ?? '').trim() !== '' && (
                    <>
                      <span className="dj-track-readout__sep"> · </span>
                      {trackArtist}
                    </>
                  )}
                </span>
              </div>
              {libraryDualMode && (trackTitleB ?? '').trim() !== '' && (
                <div className="dj-track-readout__static dj-track-readout__static--clip dj-track-readout__static--deck-b">
                  <span className="dj-track-readout__deck-tag" aria-hidden>
                    B
                  </span>
                  <span className="dj-track-readout__glyphs dj-track-readout__glyphs--secondary">
                    {trackTitleB}
                    {(trackArtistB ?? '').trim() !== '' && (
                      <>
                        <span className="dj-track-readout__sep"> · </span>
                        {trackArtistB}
                      </>
                    )}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="dj-mixer-strip">
        {showLibraryMixerControls ? (
          <>
            <div className="dj-mixer-deck-cluster">
              <span className="dj-mixer-slot-label">deck</span>
              <div className="dj-mixer-deck-cluster__row">
                <SignalLevelBlock
                  litCount={litCount}
                  hot={hot}
                  chLevel={chLevel}
                  onChLevelChange={onChLevelChange}
                />
                <div className="dj-mixer-knobs-grid" aria-label="Effects">
                  <AnalogKnob
                    id="dj-gain"
                    label="gain"
                    value={fxGain}
                    onChange={(v) => onFxGainChange(detentFxKnob(v))}
                    zeroTick
                  />
                  <AnalogKnob
                    id="dj-reverb"
                    label="reverb"
                    value={fxReverb}
                    onChange={(v) => onFxReverbChange(detentFxKnob(v))}
                    zeroTick
                  />
                  <AnalogKnob
                    id="dj-high"
                    label="high"
                    value={fxHigh}
                    onChange={(v) => onFxHighChange(detentFxKnob(v))}
                    zeroTick
                  />
                  <AnalogKnob
                    id="dj-mid"
                    label="mid"
                    value={fxMid}
                    onChange={(v) => onFxMidChange(detentFxKnob(v))}
                    zeroTick
                  />
                  <AnalogKnob
                    id="dj-low"
                    label="low"
                    value={fxLow}
                    onChange={(v) => onFxLowChange(detentFxKnob(v))}
                    zeroTick
                  />
                  <AnalogKnob
                    id="dj-filter"
                    label="filter"
                    value={fxFilter}
                    onChange={(v) => onFxFilterChange(detentFxKnob(v))}
                    zeroTick
                  />
                </div>
              </div>
            </div>

            {libraryDualMode && onCrossfadeChange && (
              <div className="dj-mixer-blend-row !hidden md:!flex">
                <div className="dj-mixer-crossfader-block">
                  <p className="dj-mixer-crossfader-hint">crossfade</p>
                  <div className="dj-mixer-crossfader-rail">
                    <span className="dj-crossfader-mark">A</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={crossfade}
                      onChange={(e) => onCrossfadeChange(Number(e.target.value))}
                      className="dj-crossfader-input"
                      aria-label="Crossfade between deck A and deck B"
                    />
                    <span className="dj-crossfader-mark">B</span>
                  </div>
                </div>
                {onBeatSyncEnabledChange && (
                  <div className="dj-beat-sync-row">
                    <label className="dj-beat-sync-toggle">
                      <input
                        type="checkbox"
                        checked={beatSyncEnabled}
                        onChange={(e) => onBeatSyncEnabledChange(e.target.checked)}
                        aria-label="Beat sync: match slave deck tempo to master BPM"
                      />
                      <span className="dj-beat-sync-toggle__label">beat sync</span>
                    </label>
                    {beatSyncHint === 'analyzing' && (
                      <span className="dj-beat-sync-hint">analyzing…</span>
                    )}
                    {beatSyncHint === 'ready' && beatSyncEnabled && (
                      <span className="dj-beat-sync-hint dj-beat-sync-hint--ok">tempo</span>
                    )}
                    {beatSyncHint === 'off' && (
                      <span className="dj-beat-sync-hint">1.0× each</span>
                    )}
                  </div>
                )}
              </div>
            )}

            {libraryDualMode &&
            onLibraryPlayPauseA &&
            onLibraryPlayPauseB &&
            onLibraryPrevA &&
            onLibraryNextA &&
            onLibraryPrevB &&
            onLibraryNextB ? (
              <div className="dj-mixer-dual-pads" role="group" aria-label="Deck transport">
                <div className="dj-mixer-dual-pads__row">
                  <span className="dj-mixer-dual-pads__deck" aria-hidden>
                    A
                  </span>
                  <button
                    type="button"
                    className="dj-pad dj-pad--cue"
                    disabled={!multi || swapLocked}
                    onClick={onLibraryPrevA}
                    aria-label="Previous track on deck A"
                  >
                    <span className="dj-pad-k">prev</span>
                  </button>
                  <button
                    type="button"
                    className={`dj-pad dj-pad--play ${libraryPlayingA ? 'dj-pad--play-on' : ''}`}
                    disabled={swapLocked || !libraryDeckReadyA}
                    onClick={onLibraryPlayPauseA}
                    aria-pressed={libraryPlayingA}
                    aria-label={libraryPlayingA ? 'Pause deck A' : 'Play deck A'}
                  >
                    <span className="dj-pad-k">{libraryPlayingA ? 'pause' : 'play'}</span>
                  </button>
                  <button
                    type="button"
                    className="dj-pad dj-pad--load"
                    disabled={!multi || swapLocked}
                    onClick={onLibraryNextA}
                    aria-label="Next track on deck A"
                  >
                    <span className="dj-pad-k">next</span>
                    <span className="dj-pad-sub">load</span>
                  </button>
                </div>
                <div className="dj-mixer-dual-pads__row dj-mixer-dual-pads__row--deck-b !hidden md:!flex">
                  <span className="dj-mixer-dual-pads__deck" aria-hidden>
                    B
                  </span>
                  <button
                    type="button"
                    className="dj-pad dj-pad--cue"
                    disabled={!multi || swapLocked}
                    onClick={onLibraryPrevB}
                    aria-label="Previous track on deck B"
                  >
                    <span className="dj-pad-k">prev</span>
                  </button>
                  <button
                    type="button"
                    className={`dj-pad dj-pad--play ${libraryPlayingB ? 'dj-pad--play-on' : ''}`}
                    disabled={swapLocked || !libraryDeckReadyB}
                    onClick={onLibraryPlayPauseB}
                    aria-pressed={libraryPlayingB}
                    aria-label={libraryPlayingB ? 'Pause deck B' : 'Play deck B'}
                  >
                    <span className="dj-pad-k">{libraryPlayingB ? 'pause' : 'play'}</span>
                  </button>
                  <button
                    type="button"
                    className="dj-pad dj-pad--load"
                    disabled={!multi || swapLocked}
                    onClick={onLibraryNextB}
                    aria-label="Next track on deck B"
                  >
                    <span className="dj-pad-k">next</span>
                    <span className="dj-pad-sub">load</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="dj-mixer-pads">
                <button
                  type="button"
                  className="dj-pad dj-pad--cue"
                  disabled={!multi || swapLocked}
                  onClick={onPrev}
                  aria-label="Previous track"
                >
                  <span className="dj-pad-k">prev</span>
                </button>

                <button
                  type="button"
                  className={`dj-pad dj-pad--play ${playing ? 'dj-pad--play-on' : ''}`}
                  disabled={transportDisabled}
                  onClick={onPlayPause}
                  aria-pressed={playing}
                  aria-label={playing ? 'Pause' : 'Play'}
                >
                  <span className="dj-pad-k">{playing ? 'pause' : 'play'}</span>
                </button>

                <button
                  type="button"
                  className="dj-pad dj-pad--load"
                  disabled={!multi || swapLocked}
                  onClick={onNext}
                  aria-label="Next track"
                >
                  <span className="dj-pad-k">next</span>
                  <span className="dj-pad-sub">load</span>
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="dj-mixer-transport-block dj-mixer-transport-block--stream">
            <span className="dj-mixer-slot-label dj-mixer-transport-block__deck-label">deck</span>
            <div className="dj-mixer-transport-row dj-mixer-transport-row--stream">
              <SignalLevelBlock
                litCount={litCount}
                hot={hot}
                chLevel={chLevel}
                onChLevelChange={onChLevelChange}
              />
              <div className="dj-mixer-pads">
                <button
                  type="button"
                  className="dj-pad dj-pad--cue"
                  disabled={!multi || swapLocked}
                  onClick={onPrev}
                  aria-label="Previous track"
                >
                  <span className="dj-pad-k">prev</span>
                </button>

                <button
                  type="button"
                  className={`dj-pad dj-pad--play ${playing ? 'dj-pad--play-on' : ''}`}
                  disabled={transportDisabled}
                  onClick={onPlayPause}
                  aria-pressed={playing}
                  aria-label={playing ? 'Pause' : 'Play'}
                >
                  <span className="dj-pad-k">{playing ? 'pause' : 'play'}</span>
                </button>

                <button
                  type="button"
                  className="dj-pad dj-pad--load"
                  disabled={!multi || swapLocked}
                  onClick={onNext}
                  aria-label="Next track"
                >
                  <span className="dj-pad-k">next</span>
                  <span className="dj-pad-sub">load</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
