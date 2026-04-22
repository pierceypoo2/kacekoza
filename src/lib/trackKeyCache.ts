const LS_KEY = 'kk-analyzed-keys-v1'
const BPM_KEY = 'kk-analyzed-bpm-v1'

/** Window event + `storage` — fire after key or BPM cache updates. */
export const ANALYSIS_CACHE_CHANGED = 'kk-track-analysis-cache-changed'

function notifyAnalysisCacheChanged(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(ANALYSIS_CACHE_CHANGED))
}

function readRaw(): Record<string, string> {
  if (typeof localStorage === 'undefined') return {}
  try {
    const s = localStorage.getItem(LS_KEY)
    if (!s) return {}
    const o = JSON.parse(s) as unknown
    if (!o || typeof o !== 'object') return {}
    return o as Record<string, string>
  } catch {
    return {}
  }
}

function readBpms(): Record<string, number> {
  if (typeof localStorage === 'undefined') return {}
  try {
    const s = localStorage.getItem(BPM_KEY)
    if (!s) return {}
    const o = JSON.parse(s) as unknown
    if (!o || typeof o !== 'object') return {}
    const out: Record<string, number> = {}
    for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
      const n = typeof v === 'number' ? v : Number(v)
      if (Number.isFinite(n) && n > 0) out[k] = n
    }
    return out
  } catch {
    return {}
  }
}

export function loadAnalyzedKeys(): Record<string, string> {
  return readRaw()
}

export function loadAnalyzedBpms(): Record<string, number> {
  return readBpms()
}

export function saveAnalyzedKey(trackId: string, key: string): void {
  if (typeof localStorage === 'undefined') return
  try {
    const next = { ...readRaw(), [trackId]: key.trim() }
    localStorage.setItem(LS_KEY, JSON.stringify(next))
    notifyAnalysisCacheChanged()
  } catch {
    /* quota / private mode */
  }
}

export function saveAnalyzedBpm(trackId: string, bpm: number): void {
  if (typeof localStorage === 'undefined') return
  if (!Number.isFinite(bpm) || bpm <= 0) return
  try {
    const next = { ...readBpms(), [trackId]: Math.round(bpm * 4) / 4 }
    localStorage.setItem(BPM_KEY, JSON.stringify(next))
    notifyAnalysisCacheChanged()
  } catch {
    /* quota / private mode */
  }
}
