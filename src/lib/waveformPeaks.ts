/**
 * Downsampled peak envelope for waveform display (same-origin audio decode).
 */

const cache = new Map<string, { peaks: Float32Array; duration: number }>()

function cacheKey(audioUrl: string, bins: number) {
  return `${audioUrl}::${bins}`
}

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

function peaksFromMono(mono: Float32Array, bins: number): Float32Array {
  const n = mono.length
  if (n === 0 || bins <= 0) {
    return new Float32Array(bins > 0 ? bins : 0)
  }
  const seg = Math.max(1, Math.floor(n / bins))
  const out = new Float32Array(bins)
  for (let b = 0; b < bins; b++) {
    const start = b * seg
    const end = Math.min(start + seg, n)
    let max = 0
    for (let i = start; i < end; i++) {
      const v = Math.abs(mono[i])
      if (v > max) max = v
    }
    out[b] = max
  }
  let peak = 0
  for (let i = 0; i < bins; i++) {
    if (out[i] > peak) peak = out[i]
  }
  if (peak > 0) {
    for (let i = 0; i < bins; i++) out[i] /= peak
  }
  return out
}

/**
 * Decode audio and return normalized peak samples for drawing a waveform.
 */
export async function fetchWaveformPeaks(
  audioUrl: string,
  bins = 1200,
): Promise<{ peaks: Float32Array; duration: number } | null> {
  const hit = cache.get(cacheKey(audioUrl, bins))
  if (hit) return hit

  const ctx = new AudioContext()
  try {
    const res = await fetch(audioUrl)
    if (!res.ok) return null
    const ab = await res.arrayBuffer()
    const buffer = await ctx.decodeAudioData(ab.slice(0))
    const mono = downmixMono(buffer)
    const peaks = peaksFromMono(mono, bins)
    const duration = buffer.duration
    const row = { peaks, duration }
    cache.set(cacheKey(audioUrl, bins), row)
    return row
  } catch {
    return null
  } finally {
    void ctx.close()
  }
}
