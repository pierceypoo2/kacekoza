/**
 * Legacy Web Audio helpers (unused — local deck uses HTML5 `audio.volume` only).
 * Kept for reference if FX routing is added later.
 */

export type DeckGraph = {
  ctx: AudioContext
  source: MediaElementAudioSourceNode
  master: GainNode
}

export function createDeckGraph(audio: HTMLAudioElement): DeckGraph | null {
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctx) return null

  const ctx = new Ctx()
  const source = ctx.createMediaElementSource(audio)
  const master = ctx.createGain()

  source.connect(master)
  master.connect(ctx.destination)

  return { ctx, source, master }
}

/** UI channel level 0–100 → master gain. */
export function applyDeckGains(g: DeckGraph, chLevelUi: number) {
  const ch = Math.max(0, Math.min(100, chLevelUi))
  g.master.gain.value = ch / 100
}

export async function resumeIfNeeded(ctx: AudioContext) {
  if (ctx.state === 'suspended') {
    await ctx.resume()
  }
}

export function closeDeckGraph(graph: DeckGraph | null) {
  if (!graph) return
  try {
    graph.source.disconnect()
    graph.master.disconnect()
  } catch {
    /* */
  }
  void graph.ctx.close()
}
