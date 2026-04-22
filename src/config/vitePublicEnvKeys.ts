/**
 * Exact Vite public environment variable names (must match `.env` letter-for-letter).
 * Vite only exposes variables prefixed with `VITE_`. Keep in sync with `src/vite-env.d.ts` and `.env.example`.
 */
export const VITE_PUBLIC_ENV_KEYS = {
  SOUNDCLOUD_TRACK_URL: 'VITE_SOUNDCLOUD_TRACK_URL',
  SC_TRACK_TITLE: 'VITE_SC_TRACK_TITLE',
  SC_TRACK_ARTIST: 'VITE_SC_TRACK_ARTIST',
  DECK_PARTY_VIDEOS: 'VITE_DECK_PARTY_VIDEOS',
} as const

export type VitePublicEnvKey = (typeof VITE_PUBLIC_ENV_KEYS)[keyof typeof VITE_PUBLIC_ENV_KEYS]
