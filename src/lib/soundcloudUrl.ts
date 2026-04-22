import type { Track } from '../data/tracks'

function hashUrl(s: string): string {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0
  return Math.abs(h).toString(36)
}

/** Public SoundCloud track or set URL (path after domain). */
export function isSoundCloudTrackUrl(s: string): boolean {
  try {
    const u = new URL(s.trim())
    const host = u.hostname.replace(/^www\./, '')
    if (host !== 'soundcloud.com' && host !== 'on.soundcloud.com') return false
    return u.pathname.replace(/\/+$/, '').length > 2
  } catch {
    return false
  }
}

/** Playlist / set URL (`…/sets/…`) — widget can skip between tracks in the set. */
export function isSoundCloudPlaylistUrl(s: string): boolean {
  try {
    const u = new URL(s.trim())
    const host = u.hostname.replace(/^www\./, '')
    if (host !== 'soundcloud.com' && host !== 'on.soundcloud.com') return false
    return /\/sets\//i.test(u.pathname)
  } catch {
    return false
  }
}

export function trackFromSoundcloudUrl(url: string): Track {
  const u = url.trim()
  return {
    id: `sc-inline-${hashUrl(u)}`,
    title: 'SoundCloud',
    artist: '',
    soundcloudUrl: u,
    labelColor: '#7c3aed',
  }
}
