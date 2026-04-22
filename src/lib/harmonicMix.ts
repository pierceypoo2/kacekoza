/**
 * Camelot wheel codes (1A–12A minor, 1B–12B major) for display next to key names.
 * https://en.wikipedia.org/wiki/Camelot_Wheel
 */

export type CamelotCode = { num: number; letter: 'A' | 'B' }

const MINOR_BY_NUM: Record<number, string[]> = {
  1: ['abm', 'g#m'],
  2: ['ebm', 'd#m'],
  3: ['bbm', 'a#m'],
  4: ['fm'],
  5: ['cm'],
  6: ['gm'],
  7: ['dm'],
  8: ['am'],
  9: ['em'],
  10: ['bm'],
  11: ['f#m', 'gbm'],
  12: ['c#m', 'dbm'],
}

const MAJOR_BY_NUM: Record<number, string[]> = {
  1: ['b'],
  2: ['f#', 'gb'],
  3: ['db', 'c#'],
  4: ['ab', 'g#'],
  5: ['eb', 'd#'],
  6: ['bb', 'a#'],
  7: ['f'],
  8: ['c'],
  9: ['g'],
  10: ['d'],
  11: ['a'],
  12: ['e'],
}

function buildLookup(): Map<string, CamelotCode> {
  const m = new Map<string, CamelotCode>()
  for (const [nStr, aliases] of Object.entries(MINOR_BY_NUM)) {
    const num = Number(nStr)
    for (const a of aliases) m.set(a, { num, letter: 'A' })
  }
  for (const [nStr, aliases] of Object.entries(MAJOR_BY_NUM)) {
    const num = Number(nStr)
    for (const a of aliases) m.set(a, { num, letter: 'B' })
  }
  return m
}

const KEY_LOOKUP = buildLookup()

export function parseKeyToCamelot(raw: string): CamelotCode | null {
  const s = raw.trim()
  if (!s) return null

  const camelot = s.match(/^(\d{1,2})\s*([ABab])$/)
  if (camelot) {
    const num = parseInt(camelot[1] ?? '', 10)
    const L = (camelot[2] ?? 'a').toUpperCase()
    if (num >= 1 && num <= 12 && (L === 'A' || L === 'B')) {
      return { num, letter: L as 'A' | 'B' }
    }
  }

  let t = s.toLowerCase().replace(/\s+/g, '')
  if (t.endsWith('major')) t = t.slice(0, -5)
  else t = t.replace(/minor$/i, 'm').replace(/min$/i, 'm')

  if (t === 'min' || t === 'm' || t === '') return null

  const hit = KEY_LOOKUP.get(t)
  if (hit) return hit

  if (!t.endsWith('m')) {
    const maj = KEY_LOOKUP.get(t)
    if (maj?.letter === 'B') return maj
  }

  return null
}

export function formatCamelot(c: CamelotCode): string {
  return `${c.num}${c.letter}`
}

/**
 * Tonal key plus Camelot when parseable: `Am · 8A`, or `12B` if the label is already Camelot-only.
 */
export function formatKeyDisplay(raw: string | null | undefined): string {
  const k = raw?.trim()
  if (!k) return '—'
  const c = parseKeyToCamelot(k)
  if (!c) return k
  const code = formatCamelot(c)
  const compact = k.replace(/\s/g, '')
  if (/^\d{1,2}[ABab]$/.test(compact)) return code
  return `${k} · ${code}`
}
