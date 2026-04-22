/**
 * SoundCloud oEmbed returns a thumbnail; artwork URLs often include a size token
 * like `-t50x50`. Swap for a larger variant when possible.
 */
export function upscaleSoundCloudArtworkUrl(url: string): string {
  try {
    const u = new URL(url)
    if (!u.hostname.endsWith('sndcdn.com')) return url
    return url.replace(/-t\d+x\d+(?=\.(jpg|jpeg|png|webp))/i, '-t500x500')
  } catch {
    return url
  }
}

export async function fetchSoundCloudThumbnailUrl(trackPageUrl: string): Promise<string | null> {
  const o = new URL('https://soundcloud.com/oembed')
  o.searchParams.set('format', 'json')
  o.searchParams.set('url', trackPageUrl)
  const res = await fetch(o.toString())
  if (!res.ok) return null
  const data = (await res.json()) as { thumbnail_url?: string }
  const raw = data.thumbnail_url
  if (!raw || typeof raw !== 'string') return null
  return upscaleSoundCloudArtworkUrl(raw)
}
