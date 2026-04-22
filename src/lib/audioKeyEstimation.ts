/**
 * Estimates musical key from decoded PCM using chroma + Krumhansl–Kessler profiles.
 * Runs fully in the browser (no API cost).
 */

import FFT from 'fft.js'

const FFT_SIZE = 4096
const HOP = 2046
const MIN_HZ = 72
const MAX_HZ = 5200
const MAX_ANALYZE_SECONDS = 72

/** Krumhansl–Schmuckler / Kessler probe-tone ratings (pitch class C … B). */
const KS_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88]
const KS_MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17]

const KEY_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

let fftSingleton: InstanceType<typeof FFT> | null = null

function getFft(): InstanceType<typeof FFT> {
  if (!fftSingleton) fftSingleton = new FFT(FFT_SIZE)
  return fftSingleton
}

function downmixMono(buffer: AudioBuffer): Float32Array {
  const n = buffer.length
  const ch = buffer.numberOfChannels
  if (ch === 1) return buffer.getChannelData(0).slice()
  const out = new Float32Array(n)
  for (let c = 0; c < ch; c++) {
    const d = buffer.getChannelData(c)
    for (let i = 0; i < n; i++) out[i] += d[i]
  }
  const scale = 1 / ch
  for (let i = 0; i < n; i++) out[i] *= scale
  return out
}

function hamming(n: number, i: number): number {
  return 0.54 - 0.46 * Math.cos((2 * Math.PI * i) / Math.max(1, n - 1))
}

function rotate12(profile: readonly number[], tonicPc: number): number[] {
  const out: number[] = new Array(12)
  for (let i = 0; i < 12; i++) {
    out[i] = profile[(i - tonicPc + 120) % 12] ?? 0
  }
  return out
}

function pearson(a: ArrayLike<number>, b: readonly number[]): number {
  let ma = 0
  let mb = 0
  for (let i = 0; i < 12; i++) {
    ma += a[i] ?? 0
    mb += b[i] ?? 0
  }
  ma /= 12
  mb /= 12
  let num = 0
  let da = 0
  let db = 0
  for (let i = 0; i < 12; i++) {
    const x = (a[i] ?? 0) - ma
    const y = (b[i] ?? 0) - mb
    num += x * y
    da += x * x
    db += y * y
  }
  const den = Math.sqrt(da * db)
  return den < 1e-14 ? 0 : num / den
}

function normalizeChroma(ch: Float64Array): Float64Array {
  let s = 0
  for (let i = 0; i < 12; i++) s += ch[i] ?? 0
  if (s < 1e-18) return ch
  const out = new Float64Array(12)
  for (let i = 0; i < 12; i++) out[i] = (ch[i] ?? 0) / s
  return out
}

function chromaFromMono(mono: Float32Array, sampleRate: number): Float64Array | null {
  const total = mono.length
  if (total < FFT_SIZE * 3) return null

  const want = Math.min(MAX_ANALYZE_SECONDS * sampleRate, total)
  const start = Math.max(0, Math.floor((total - want) / 2))
  const end = Math.min(total, start + want)

  const fft = getFft()
  const out = fft.createComplexArray() as number[]
  const frame = new Array<number>(FFT_SIZE)
  const acc = new Float64Array(12)
  let frames = 0

  for (let offset = start; offset + FFT_SIZE <= end; offset += HOP) {
    for (let i = 0; i < FFT_SIZE; i++) {
      const w = hamming(FFT_SIZE, i)
      frame[i] = (mono[offset + i] ?? 0) * w
    }
    fft.realTransform(out, frame)
    fft.completeSpectrum(out)

    for (let k = 1; k < FFT_SIZE / 2; k++) {
      const f = (k * sampleRate) / FFT_SIZE
      if (f < MIN_HZ || f > MAX_HZ) continue
      const re = out[2 * k] ?? 0
      const im = out[2 * k + 1] ?? 0
      const e = re * re + im * im
      const midi = 12 * Math.log2(f / 440) + 69
      const pc = ((Math.round(midi) % 12) + 12) % 12
      acc[pc] += e
    }
    frames++
  }

  if (frames < 3) return null
  let energy = 0
  for (let i = 0; i < 12; i++) energy += acc[i]
  if (energy < 1e-20) return null
  return normalizeChroma(acc)
}

function bestKeyLabel(chromaNorm: Float64Array): string | null {
  let best = -2
  let bestLabel: string | null = null

  for (let tonic = 0; tonic < 12; tonic++) {
    const maj = rotate12(KS_MAJOR, tonic)
    const cM = pearson(chromaNorm, maj)
    if (cM > best) {
      best = cM
      bestLabel = KEY_NAMES[tonic] ?? 'C'
    }
    const min = rotate12(KS_MINOR, tonic)
    const cN = pearson(chromaNorm, min)
    if (cN > best) {
      best = cN
      bestLabel = `${KEY_NAMES[tonic] ?? 'C'}m`
    }
  }

  if (best < 0.08) return null
  return bestLabel
}

/**
 * Estimate key from a decoded buffer (same-origin audio).
 */
export function estimateMusicalKeyFromAudioBuffer(buffer: AudioBuffer): string | null {
  const mono = downmixMono(buffer)
  const chroma = chromaFromMono(mono, buffer.sampleRate)
  if (!chroma) return null
  return bestKeyLabel(chroma)
}

/**
 * Fetch and decode audio, then estimate key (CPU-heavy; call off the main path if needed).
 */
export async function estimateMusicalKeyFromAudioUrl(audioUrl: string): Promise<string | null> {
  const ctx = new AudioContext()
  try {
    const res = await fetch(audioUrl)
    if (!res.ok) return null
    const ab = await res.arrayBuffer()
    const buf = await ctx.decodeAudioData(ab.slice(0))
    return estimateMusicalKeyFromAudioBuffer(buf)
  } catch {
    return null
  } finally {
    void ctx.close()
  }
}
