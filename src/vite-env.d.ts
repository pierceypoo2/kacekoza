/// <reference types="vite/client" />

declare module 'jsmediatags' {
  type ReadCallbacks = {
    onSuccess: (tag: { tags: { picture?: unknown } }) => void
    onError: (error: unknown) => void
  }
  const jsmediatags: {
    read: (source: Blob | string | File, callbacks: ReadCallbacks) => void
  }
  export default jsmediatags
}

declare module 'virtual:kacekoza-tracks' {
  export const kacekozaTrackEntries: { file: string; art: string | null }[]
  /** URL prefix matching folder casing on disk, e.g. `/tracks`. */
  export const kacekozaTracksPublicBase: string
}

interface ImportMetaEnv {
  readonly VITE_SOUNDCLOUD_TRACK_URL?: string
  readonly VITE_SC_TRACK_TITLE?: string
  readonly VITE_SC_TRACK_ARTIST?: string
  /** Comma- or newline-separated MP4/WebM URLs merged after the built-in party list. */
  readonly VITE_DECK_PARTY_VIDEOS?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
