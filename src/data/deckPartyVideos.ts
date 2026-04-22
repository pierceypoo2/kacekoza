/**
 * Rotating muted visuals above the vinyl. Built-in CDN URLs + optional env / browser extras.
 * Extra lines: DiscoBallOverlay → “clips” drawer, or `VITE_DECK_PARTY_VIDEOS`.
 */

export type DeckPartyVideo = {
  src: string
  mood: string
}

const EXTRA_STORAGE_KEY = 'kacekoza.deckPartyExtraUrls'

/** Curated 720p Coverr CDN clips (may break if Coverr changes paths). */
const DEFAULT_DECK_PARTY_VIDEOS: DeckPartyVideo[] = [
  {
    src: 'https://cdn.coverr.co/videos/coverr-forest-by-the-beach-2446/720p.mp4',
    mood: 'Forest by the beach',
  },
  {
    src: 'https://cdn.coverr.co/videos/coverr-jumping-in-the-swimming-pool-8235/720p.mp4',
    mood: 'Jumping in the swimming pool',
  },
  {
    src: 'https://cdn.coverr.co/videos/coverr-people-at-a-rave-8099/720p.mp4',
    mood: 'People at a rave',
  },
  {
    src: 'https://cdn.coverr.co/videos/coverr-cheering-crowd-1136/720p.mp4',
    mood: 'Cheering crowd',
  },
  {
    src: 'https://cdn.coverr.co/videos/coverr-pov-crowd-at-a-concert-4932/720p.mp4',
    mood: 'POV crowd at a concert',
  },
  {
    src: 'https://cdn.coverr.co/videos/coverr-live-music-concert-5249/720p.mp4',
    mood: 'Live music concert',
  },
  {
    src: 'https://cdn.coverr.co/videos/coverr-blurred-lights-3400/720p.mp4',
    mood: 'Blurred lights',
  },
  {
    src: 'https://cdn.coverr.co/videos/coverr-bokeh-effect-of-christmas-lights-5984/720p.mp4',
    mood: 'Bokeh Christmas lights',
  },
  {
    src: 'https://cdn.coverr.co/videos/coverr-swimming-pool-5823/720p.mp4',
    mood: 'Swimming pool',
  },
]

function parseEnvUrls(): DeckPartyVideo[] {
  const raw = import.meta.env.VITE_DECK_PARTY_VIDEOS?.trim()
  if (!raw) return []
  return raw
    .split(/\r?\n/)
    .flatMap((line) => line.split(','))
    .map((u) => u.trim())
    .filter(Boolean)
    .map((src, i) => ({ src, mood: `env ${i + 1}` }))
}

export function getSavedExtraClipUrls(): string[] {
  try {
    const s = localStorage.getItem(EXTRA_STORAGE_KEY)
    if (!s) return []
    const p = JSON.parse(s) as unknown
    if (!Array.isArray(p)) return []
    return p.filter((x): x is string => typeof x === 'string' && /^https?:\/\//i.test(x.trim()))
  } catch {
    return []
  }
}

export function setSavedExtraClipUrls(urls: string[]): void {
  const cleaned = urls
    .map((u) => u.trim())
    .filter((u) => /^https?:\/\//i.test(u))
  localStorage.setItem(EXTRA_STORAGE_KEY, JSON.stringify(cleaned))
  window.dispatchEvent(new CustomEvent('kacekoza:deckPartyPlaylist'))
}

export function getDeckPartyPlaylist(): DeckPartyVideo[] {
  const seen = new Set<string>()
  const out: DeckPartyVideo[] = []
  for (const v of DEFAULT_DECK_PARTY_VIDEOS) {
    if (seen.has(v.src)) continue
    seen.add(v.src)
    out.push(v)
  }
  for (const v of parseEnvUrls()) {
    if (seen.has(v.src)) continue
    seen.add(v.src)
    out.push(v)
  }
  let i = 0
  for (const src of getSavedExtraClipUrls()) {
    if (seen.has(src)) continue
    seen.add(src)
    out.push({ src, mood: `extra ${++i}` })
  }
  return out
}
