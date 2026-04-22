/**
 * Web Audio graph for local deck: trim → 3-band EQ → tone LP → dry/wet reverb → master (channel level).
 */

export type DeckFxParams = {
  /** 0–100: **50 = unity**; left cuts, right boosts (~±20 dB trim) */
  gain: number
  /** 0–100: **50 = dry**; more wet toward **0** or **100** (symmetric) */
  reverb: number
  /** 0–100: **50 = flat**; left cut, right boost (≈±28 dB) */
  high: number
  mid: number
  low: number
  /** 0–100: **50 = wide open**; left or right darkens (lowpass) */
  filter: number
  /** 0–100: channel level before output */
  chLevel: number
}

export type DeckFxGraph = {
  ctx: AudioContext
  source: MediaElementAudioSourceNode
  gainTrim: GainNode
  high: BiquadFilterNode
  mid: BiquadFilterNode
  low: BiquadFilterNode
  toneLp: BiquadFilterNode
  dryGain: GainNode
  wetGain: GainNode
  convolver: ConvolverNode
  merge: GainNode
  master: GainNode
}

/* Wider ranges so knob moves read clearly on typical laptop speakers / headphones. */
const TRIM_MAX_DB = 20
const EQ_MAX_DB = 28
/** Fully “closed” filter frequency (Hz); lower = more dramatic muffling at the edges. */
const FILTER_MIN_HZ = 160
/** Max reverb wet amount at knob 0 / 100 (0 = dry, 1 = full wet into convolver path). */
const REVERB_WET_MAX = 0.92

function clampFxKnob(n: number): number {
  if (!Number.isFinite(n)) return 50
  return Math.max(0, Math.min(100, n))
}

/** 50 = 0 dB; 0 = −maxDb; 100 = +maxDb */
function dbFromCentered(v: number, maxDb: number): number {
  const k = clampFxKnob(v)
  return ((k - 50) / 50) * maxDb
}

function makeReverbIR(ctx: AudioContext, seconds = 1.5): AudioBuffer {
  const rate = ctx.sampleRate
  const len = Math.floor(rate * seconds)
  const buf = ctx.createBuffer(2, len, rate)
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c)
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-4.2 * (i / len))
    }
  }
  return buf
}

/**
 * Build a full deck FX chain; `master` connects to `masterOut` (usually `AudioContext.destination`).
 */
export function attachDeckFxGraph(
  ctx: AudioContext,
  audio: HTMLAudioElement,
  masterOut: AudioNode,
): DeckFxGraph | null {
  const source = ctx.createMediaElementSource(audio)

  const gainTrim = ctx.createGain()
  const high = ctx.createBiquadFilter()
  const mid = ctx.createBiquadFilter()
  const low = ctx.createBiquadFilter()
  const toneLp = ctx.createBiquadFilter()
  const dryGain = ctx.createGain()
  const wetGain = ctx.createGain()
  const convolver = ctx.createConvolver()
  const merge = ctx.createGain()
  const master = ctx.createGain()

  high.type = 'highshelf'
  high.frequency.value = 5000
  high.Q.value = 0.7

  mid.type = 'peaking'
  mid.frequency.value = 900
  mid.Q.value = 1.2

  low.type = 'lowshelf'
  low.frequency.value = 280
  low.Q.value = 0.7

  toneLp.type = 'lowpass'
  toneLp.Q.value = 0.7

  convolver.buffer = makeReverbIR(ctx)

  /* Defaults before any audio runs — biquad lowpass defaults to ~350 Hz which would heavily mute. */
  const openHz = Math.min(20000, (ctx.sampleRate / 2) * 0.92)
  toneLp.frequency.value = openHz
  high.gain.value = 0
  mid.gain.value = 0
  low.gain.value = 0
  gainTrim.gain.value = 1
  dryGain.gain.value = 1
  wetGain.gain.value = 0
  merge.gain.value = 1
  master.gain.value = 1

  source.connect(gainTrim)
  gainTrim.connect(high)
  high.connect(mid)
  mid.connect(low)
  low.connect(toneLp)

  toneLp.connect(dryGain)
  toneLp.connect(convolver)
  convolver.connect(wetGain)

  dryGain.connect(merge)
  wetGain.connect(merge)
  merge.connect(master)
  master.connect(masterOut)

  return { ctx, source, gainTrim, high, mid, low, toneLp, dryGain, wetGain, convolver, merge, master }
}

export function createDeckFxGraph(audio: HTMLAudioElement): DeckFxGraph | null {
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctx) return null

  const ctx = new Ctx()
  const g = attachDeckFxGraph(ctx, audio, ctx.destination)
  return g
}

export type DualDeckFxGraph = {
  ctx: AudioContext
  graphA: DeckFxGraph
  graphB: DeckFxGraph
  crossfadeA: GainNode
  crossfadeB: GainNode
}

/**
 * Two full deck chains into one context; crossfade gains sit after each deck’s master and feed destination.
 * `crossfade` 0 = full A, 100 = full B (equal-power).
 */
export function createDualDeckFxGraph(
  audioA: HTMLAudioElement,
  audioB: HTMLAudioElement,
): DualDeckFxGraph | null {
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctx) return null

  const ctx = new Ctx()
  const crossfadeA = ctx.createGain()
  const crossfadeB = ctx.createGain()
  crossfadeA.gain.value = 1
  crossfadeB.gain.value = 1
  crossfadeA.connect(ctx.destination)
  crossfadeB.connect(ctx.destination)

  const graphA = attachDeckFxGraph(ctx, audioA, crossfadeA)
  const graphB = attachDeckFxGraph(ctx, audioB, crossfadeB)
  if (!graphA || !graphB) {
    disconnectDualDeckPartial(graphA, graphB)
    try {
      crossfadeA.disconnect()
      crossfadeB.disconnect()
    } catch {
      /* */
    }
    void ctx.close()
    return null
  }
  return { ctx, graphA, graphB, crossfadeA, crossfadeB }
}

/** `t` in 0–100: 0 = deck A only, 100 = deck B only (equal-power). */
export function applyDualDeckCrossfade(g: DualDeckFxGraph, t: number) {
  const p = Math.max(0, Math.min(1, t / 100))
  const a = Math.cos((p * Math.PI) / 2)
  const b = Math.sin((p * Math.PI) / 2)
  const ctx = g.ctx
  const t0 = ctx.currentTime + 1 / 6000
  g.crossfadeA.gain.setValueAtTime(a, t0)
  g.crossfadeB.gain.setValueAtTime(b, t0)
}

export function closeDualDeckFxGraph(graph: DualDeckFxGraph | null) {
  if (!graph) return
  disconnectDeckFxGraphNodes(graph.graphA)
  disconnectDeckFxGraphNodes(graph.graphB)
  try {
    graph.crossfadeA.disconnect()
    graph.crossfadeB.disconnect()
  } catch {
    /* */
  }
  void graph.ctx.close()
}

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0
  return Math.max(0, Math.min(1, n))
}

function clampChLevel(n: number): number {
  if (!Number.isFinite(n)) return 100
  return Math.max(0, Math.min(100, n))
}

/**
 * Live knob updates: schedule slightly ahead of currentTime so the change applies on the next render
 * quantum (some engines ignore immediate .value when the context is actively rendering).
 */
function setParam(param: AudioParam, value: number, ctx: AudioContext) {
  const t = ctx.currentTime + 1 / 6000
  param.setValueAtTime(value, t)
}

export function applyDeckFxParams(g: DeckFxGraph, p: DeckFxParams) {
  const gain = clampFxKnob(p.gain)
  const high = clampFxKnob(p.high)
  const mid = clampFxKnob(p.mid)
  const low = clampFxKnob(p.low)
  const filter = clampFxKnob(p.filter)
  const reverb = clampFxKnob(p.reverb)
  const chLevel = clampChLevel(p.chLevel)

  const ctx = g.ctx
  const trimDb = dbFromCentered(gain, TRIM_MAX_DB)
  setParam(g.gainTrim.gain, Math.pow(10, trimDb / 20), ctx)

  setParam(g.high.gain, dbFromCentered(high, EQ_MAX_DB), ctx)
  setParam(g.mid.gain, dbFromCentered(mid, EQ_MAX_DB), ctx)
  setParam(g.low.gain, dbFromCentered(low, EQ_MAX_DB), ctx)

  /* 50 = open; toward 0 or 100 both sweep darker (symmetric DJ-style filter) */
  const nyquist = ctx.sampleRate / 2
  const fOpen = Math.min(20000, nyquist * 0.92)
  const t = Math.abs(filter - 50) / 50
  setParam(g.toneLp.frequency, fOpen * Math.pow(FILTER_MIN_HZ / fOpen, t), ctx)

  /* 50 = dry; wet increases toward either edge (symmetric) */
  const wet = Math.max(0, Math.min(1, (Math.abs(reverb - 50) / 50) * REVERB_WET_MAX))
  setParam(g.dryGain.gain, Math.sqrt(1 - wet), ctx)
  setParam(g.wetGain.gain, Math.sqrt(wet), ctx)

  setParam(g.merge.gain, 1, ctx)
  setParam(g.master.gain, clamp01(chLevel / 100), ctx)
}

export async function resumeAudioCtx(ctx: AudioContext) {
  if (ctx.state === 'suspended') await ctx.resume()
}

export function disconnectDeckFxGraphNodes(graph: DeckFxGraph) {
  try {
    graph.source.disconnect()
  } catch {
    /* */
  }
  try {
    graph.gainTrim.disconnect()
    graph.high.disconnect()
    graph.mid.disconnect()
    graph.low.disconnect()
    graph.toneLp.disconnect()
    graph.dryGain.disconnect()
    graph.wetGain.disconnect()
    graph.convolver.disconnect()
    graph.merge.disconnect()
    graph.master.disconnect()
  } catch {
    /* */
  }
}

export function closeDeckFxGraph(graph: DeckFxGraph | null) {
  if (!graph) return
  disconnectDeckFxGraphNodes(graph)
  void graph.ctx.close()
}

function disconnectDualDeckPartial(graphA: DeckFxGraph | null, graphB: DeckFxGraph | null) {
  if (graphA) disconnectDeckFxGraphNodes(graphA)
  if (graphB) disconnectDeckFxGraphNodes(graphB)
}
