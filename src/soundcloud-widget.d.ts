/** Minimal typings for https://w.soundcloud.com/player/api.js */
export {}

declare global {
  interface SoundCloudCurrentSound {
    title?: string
    artwork_url?: string
    user?: { username?: string }
  }

  interface SoundCloudWidget {
    play(): void
    pause(): void
    setVolume(volume: number): void
    load(url: string, options?: { auto_play?: boolean }): void
    bind(event: string, callback: () => void): void
    unbind?(event: string): void
    /** Next track in a playlist/set (official API name — not skipToNext). */
    next(): void
    /** Previous track in a playlist/set (official API name — not skipToPrevious). */
    prev(): void
    /** Jump to track index (0-based) when the widget has multiple sounds. */
    skip(index: number): void
    getCurrentSound(callback: (sound: SoundCloudCurrentSound | null) => void): void
  }

  interface SoundCloudWidgetFactory {
    (iframe: HTMLIFrameElement): SoundCloudWidget
    Events: {
      READY: string
      PLAY: string
      PAUSE: string
      FINISH: string
    }
  }

  interface Window {
    SC?: {
      Widget: SoundCloudWidgetFactory
    }
  }
}
