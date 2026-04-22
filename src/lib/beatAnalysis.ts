/**
 * Lightweight BPM + phase hint from decoded PCM (onset peaks + interval median).
 * Used for dual-deck tempo / phase sync; estimates are approximate.
 */

export type BeatAnalysis = {
  bpm: number
  /** Seconds into the file of the first strong onset used as beat phase 0. */
  phaseOffset: number
}

const MIN_BPM = 72
const MAX_BPM = 178
const ANALYZE_SECONDS = 48

function downmixMono(buffer: AudioBuffer): Float32Array {
  const n = buffer.length
  const ch = buffer.numberOfChannels
  if (ch === 1) {
    return buffer.getChannelData(0).slice()
  }
  const out = new Float32Array(n)
  for (let c = 0; c < ch; c++) {
    const d = buffer.getChannelData(c)
    for (let i = 0; i < n; i++) out[i] += d[i]
  }
  const scale = 1 / ch
  for (let i = 0; i < n; i++) out[i] *= scale
  return out
}

/** Peak times (seconds) from spectral-flux–style onset envelope. */
function onsetPeakTimes(mono: Float32Array, sampleRate: number): number[] {
  const frame = 1024
  const hop = 512
  const maxSamples = Math.min(mono.length, Math.floor(ANALYZE_SECONDS * sampleRate))
  const flux: number[] = []
  let prev = 0
  for (let i = 0; i + frame < maxSamples; i += hop) {
    let sum = 0
    for (let j = 0; j < frame; j++) {
      const s = mono[i + j]
      sum += s * s
    }
    const rms = Math.sqrt(sum / frame)
    flux.push(Math.max(0, rms - prev))
    prev = rms * 0.92 + prev * 0.08
  }
  if (flux.length < 16) return []
  let mean = 0
  for (const x of flux) mean += x
  mean /= flux.length
  let varSum = 0
  for (const x of flux) varSum += (x - mean) ** 2
  const std = Math.sqrt(varSum / flux.length) || 1
  const thresh = mean + 1.15 * std
  const times: number[] = []
  for (let k = 2; k < flux.length - 2; k++) {
    const x = flux[k]
    if (x <= thresh) continue
    if (x < flux[k - 1] || x < flux[k - 2]) continue
    if (x < flux[k + 1] || x < flux[k + 2]) continue
    times.push(((k * hop) / sampleRate) as number)
  }
  return times
}

function medianSorted(sorted: number[]): number {
  const m = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[m] : (sorted[m - 1] + sorted[m]) / 2
}

function intervalsFromPeaks(peaks: number[]): number[] {
  const iv: number[] = []
  for (let i = 1; i < peaks.length; i++) {
    const d = peaks[i] - peaks[i - 1]
    if (d >= 0.25 && d <= 1.35) iv.push(d)
  }
  return iv
}

function normalizeBpm(raw: number): number | null {
  let bpm = raw
  while (bpm > MAX_BPM + 8) bpm /= 2
  while (bpm < MIN_BPM - 8) bpm *= 2
  if (bpm < MIN_BPM || bpm > MAX_BPM) return null
  return Math.round(bpm * 4) / 4
}

export function analyzeAudioBuffer(buffer: AudioBuffer): BeatAnalysis | null {
  const mono = downmixMono(buffer)
  const sr = buffer.sampleRate
  const peaks = onsetPeakTimes(mono, sr)
  if (peaks.length < 6) return null
  const iv = intervalsFromPeaks(peaks)
  if (iv.length < 5) return null
  iv.sort((a, b) => a - b)
  const med = medianSorted(iv)
  const bpm = normalizeBpm(60 / med)
  if (bpm == null) return null
  const phaseOffset = Math.max(0, peaks[0])
  return { bpm, phaseOffset }
}

/**
 * Decode same-origin audio and estimate BPM + phase. Pass `manualBpm` from track metadata to skip guesswork.
 */
export async function analyzeDeckBeats(
  audioUrl: string,
  manualBpm?: number | null,
): Promise<BeatAnalysis | null> {
  if (manualBpm != null && manualBpm > 0 && Number.isFinite(manualBpm)) {
    return { bpm: manualBpm, phaseOffset: 0 }
  }
  const ctx = new AudioContext()
  try {
    const res = await fetch(audioUrl)
    if (!res.ok) return null
    const ab = await res.arrayBuffer()
    const buf = await ctx.decodeAudioData(ab.slice(0))
    return analyzeAudioBuffer(buf)
  } catch {
    return null
  } finally {
    void ctx.close()
  }
}

export function wrapBeatDiff(beatFracA: number, beatFracB: number): number {
  let d = beatFracA - beatFracB
  while (d > 0.5) d -= 1
  while (d < -0.5) d += 1
  return d
}

export function beatFraction(
  currentTimeSec: number,
  phaseOffset: number,
  bpm: number,
): number {
  const period = 60 / bpm
  if (period <= 0) return 0
  const x = (currentTimeSec - phaseOffset) / period
  return ((x % 1) + 1) % 1
}
