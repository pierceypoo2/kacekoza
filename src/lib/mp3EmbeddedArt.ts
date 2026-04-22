import jsmediatags from 'jsmediatags'

function firstStringTag(tags: Record<string, unknown>, ids: string[]): string | null {
  for (const id of ids) {
    const v = tags[id]
    if (typeof v === 'string') {
      const s = v.trim()
      if (s.length > 0) return s
    }
  }
  return null
}

/**
 * Reads ID3 `TKEY` (initial key) or common aliases from the same audio file as embedded art.
 * Works for typical MP3; other formats depend on jsmediatags support.
 */
export function getEmbeddedMusicalKey(audioUrl: string): Promise<string | null> {
  return new Promise((resolve) => {
    fetch(audioUrl)
      .then((r) => {
        if (!r.ok) throw new Error('fetch failed')
        return r.arrayBuffer()
      })
      .then((buffer) => {
        const fileBlob = new Blob([buffer])
        jsmediatags.read(fileBlob, {
          onSuccess: (tag) => {
            const tags = tag.tags as Record<string, unknown>
            const key =
              firstStringTag(tags, [
                'TKEY',
                'tkey',
                'key',
                'INITIALKEY',
                'initialkey',
                'initial_key',
              ]) ?? null
            resolve(key)
          },
          onError: () => resolve(null),
        })
      })
      .catch(() => resolve(null))
  })
}

/**
 * Reads ID3 APIC (embedded cover) from an MP3 URL and returns a data URL for use in <img> / SVG <image>.
 */
export function getEmbeddedArtworkDataUrl(audioUrl: string): Promise<string | null> {
  return new Promise((resolve) => {
    fetch(audioUrl)
      .then((r) => {
        if (!r.ok) throw new Error('fetch failed')
        return r.arrayBuffer()
      })
      .then((buffer) => {
        const fileBlob = new Blob([buffer])
        jsmediatags.read(fileBlob, {
          onSuccess: (tag) => {
            const pic = tag.tags.picture as
              | { data: Uint8Array | ArrayBuffer; format: string }
              | undefined
            if (!pic?.data) {
              resolve(null)
              return
            }
            const u8 = pic.data instanceof Uint8Array ? pic.data : new Uint8Array(pic.data)
            const mime = pic.format || 'image/jpeg'
            const imageBlob = new Blob([new Uint8Array(u8)], { type: mime })
            const reader = new FileReader()
            reader.onload = () => {
              resolve(typeof reader.result === 'string' ? reader.result : null)
            }
            reader.onerror = () => resolve(null)
            reader.readAsDataURL(imageBlob)
          },
          onError: () => resolve(null),
        })
      })
      .catch(() => resolve(null))
  })
}
