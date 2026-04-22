import { kacekozaTrackEntries, kacekozaTracksPublicBase } from 'virtual:kacekoza-tracks'

/**
 * Your releases: paste each track’s SoundCloud page URL.
 * Optional `artworkUrl`: image on the vinyl label. If omitted, art is loaded from SoundCloud oEmbed
 * using `soundcloudUrl`. You can still set this to override (any HTTPS URL or `/…` under `public/`).
 */
export type Track = {
  id: string
  title: string
  artist: string
  /** Required for stream catalog. Omit for library-only rows (use `artworkUrl` for label art). */
  soundcloudUrl?: string
  artworkUrl?: string
  /** Fallback label colour when there’s no artwork (or it fails to load). */
  labelColor?: string
  /**
   * Same-origin audio (e.g. `/tracks/my-track.mp3` from `public/tracks/`).
   * Library mode uses this for Web Audio (level + future FX). Optional on stream rows.
   */
  deckAudioUrl?: string
  /**
   * When set, dual-deck beat sync uses this BPM instead of auto-detecting from the file.
   */
  bpm?: number
  /**
   * Musical key for harmonic mixing (e.g. `Am`, `F#m`, or Camelot `8A`). Shown on desktop dual-deck.
   * For files in `public/tracks/`: use `Track Name [Am].mp3`, **or** embed key in the file (ID3 **TKEY** / “Initial key”) — the app reads both.
   */
  musicalKey?: string
}

const envTrackUrl = import.meta.env.VITE_SOUNDCLOUD_TRACK_URL?.trim()

/** First slot uses your `.env` URL when set (prepended before the stream library). */
const fromEnv: Track | null = envTrackUrl
  ? {
      id: 'featured',
      title: import.meta.env.VITE_SC_TRACK_TITLE?.trim() || 'Featured',
      artist: import.meta.env.VITE_SC_TRACK_ARTIST?.trim() || 'Kace Koza',
      soundcloudUrl: envTrackUrl,
      labelColor: '#aa3bff',
    }
  : null

/** IveBenSharp — https://soundcloud.com/ivebensharp */
const streamLibrary: Track[] = [
  {
    id: 'ibs-back-to-me',
    title: 'Back to Me',
    artist: 'IveBenSharp',
    soundcloudUrl: 'https://soundcloud.com/ivebensharp/back-to-me-ben',
    labelColor: '#7c3aed',
  },
  {
    id: 'ibs-be-here',
    title: 'Be Here',
    artist: 'IveBenSharp',
    soundcloudUrl: 'https://soundcloud.com/ivebensharp/be-here-ben',
    labelColor: '#db2777',
  },
  {
    id: 'ibs-clear-my-mind',
    title: 'Clear My Mind',
    artist: 'IveBenSharp',
    soundcloudUrl: 'https://soundcloud.com/ivebensharp/clear-my-mind-ben',
    labelColor: '#0d9488',
  },
]

function dedupeByUrl(list: Track[]): Track[] {
  const seen = new Set<string>()
  return list.filter((t) => {
    const k = (t.soundcloudUrl ?? '').toLowerCase()
    if (!k) return true
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

/** SoundCloud-backed catalog (widget + oEmbed art). */
export const streamTracks: Track[] = dedupeByUrl(
  fromEnv ? [fromEnv, ...streamLibrary] : streamLibrary,
)

const LIB_LABEL_COLORS = ['#7c3aed', '#db2777', '#0d9488', '#c084fc', '#ea580c', '#2563eb']

function decodeFilenameBase(base: string): string {
  try {
    return decodeURIComponent(base.replace(/\+/g, ' '))
  } catch {
    return base
  }
}

/** Optional harmonic key in brackets before extension, e.g. `Song [Am].mp3` → key `Am`, title `Song`. */
const BRACKET_KEY_RE = /^(.*?)\s*\[([^\]]+)\]\s*$/i

function parseAudioFilenameMeta(file: string): { title: string; musicalKey?: string; idSlugSource: string } {
  const base = file.replace(/\.[^.]+$/i, '')
  const m = base.match(BRACKET_KEY_RE)
  if (m) {
    const rawTitle = m[1].trim()
    const key = m[2].trim()
    return {
      title: decodeFilenameBase(rawTitle),
      musicalKey: key || undefined,
      idSlugSource: rawTitle,
    }
  }
  return {
    title: decodeFilenameBase(base),
    musicalKey: undefined,
    idSlugSource: base,
  }
}

function idFromSlugSource(slugSource: string): string {
  const slug = slugSource
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return slug ? `kk-${slug}` : `kk-${slugSource.length}`
}

/**
 * Hosted audio: put `.mp3` / `.wav` / `.m4a` / `.flac` (etc.) in `public/tracks/`.
 * Title comes from the **audio file name** (without extension). Optional: `Name [Am].mp3` sets **musical key** (shown on desktop dual-deck) and display title `Name`.
 * Optional: same base name + `.jpg`/`.png`/`.webp` for label art (e.g. `Song [Am].jpg` with `Song [Am].mp3`). `artist` is left empty so only the track name shows.
 */
export const localLibraryTracks: Track[] = kacekozaTrackEntries.map(({ file, art }, i) => {
  const meta = parseAudioFilenameMeta(file)
  return {
    id: idFromSlugSource(meta.idSlugSource),
    title: meta.title,
    artist: '',
    deckAudioUrl: `${kacekozaTracksPublicBase}/${encodeURIComponent(file)}`,
    artworkUrl: art ? `${kacekozaTracksPublicBase}/${encodeURIComponent(art)}` : undefined,
    labelColor: LIB_LABEL_COLORS[i % LIB_LABEL_COLORS.length],
    ...(meta.musicalKey ? { musicalKey: meta.musicalKey } : {}),
  }
})

/** @deprecated Use `streamTracks` or pick by deck mode. */
export const tracks = streamTracks
