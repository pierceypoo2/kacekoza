import fs from 'node:fs'
import path from 'node:path'
import type { Plugin, ViteDevServer } from 'vite'

const VIRTUAL_ID = 'virtual:kacekoza-tracks'
const RESOLVED = '\0' + VIRTUAL_ID

const AUDIO_RE = /\.(mp3|wav|m4a|flac|aac|ogg|aiff|aif)$/i

function normPath(p: string) {
  return path.normalize(p).replace(/\\/g, '/').toLowerCase()
}

/**
 * `public/tracks` (case-insensitive folder name `tracks`).
 */
export function getPublicTracksDirAbs(projectRoot: string): string | null {
  const publicDir = path.join(projectRoot, 'public')
  if (!fs.existsSync(publicDir)) return null
  const tracksName = fs
    .readdirSync(publicDir)
    .find((n) => n.toLowerCase() === 'tracks' && fs.statSync(path.join(publicDir, n)).isDirectory())
  if (!tracksName) return null
  return path.join(publicDir, tracksName)
}

function scanTrackFilenamesFromDir(dir: string): string[] {
  return fs
    .readdirSync(dir)
    .filter((f) => !f.startsWith('.') && AUDIO_RE.test(f))
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
}

const ART_EXT = ['.jpg', '.jpeg', '.png', '.webp'] as const

/** Same basename as audio, e.g. `Song.mp3` + `Song.jpg` in `public/tracks/`. */
function findArtFilename(tracksDir: string, audioFile: string): string | null {
  const base = audioFile.replace(/\.[^.]+$/i, '')
  const listing = fs.readdirSync(tracksDir)
  const byLower = new Map(listing.map((n) => [n.toLowerCase(), n]))
  for (const ext of ART_EXT) {
    const key = (base + ext).toLowerCase()
    const hit = byLower.get(key)
    if (hit) return hit
  }
  return null
}

function scanTrackEntriesFromDir(tracksDir: string): { file: string; art: string | null }[] {
  return scanTrackFilenamesFromDir(tracksDir).map((file) => ({
    file,
    art: findArtFilename(tracksDir, file),
  }))
}

/** URL path under site root for the tracks directory (matches `public/` folder casing). */
function publicUrlPathForTracksDir(projectRoot: string, tracksDirAbs: string): string {
  const rel = path.relative(path.join(projectRoot, 'public'), tracksDirAbs)
  if (rel.startsWith('..')) return '/tracks'
  const parts = rel.split(path.sep).filter(Boolean)
  return '/' + parts.map((p) => encodeURIComponent(p)).join('/')
}

function isUnderDir(file: string, dirAbs: string) {
  const f = normPath(path.resolve(file))
  const d = normPath(path.resolve(dirAbs))
  return f === d || f.startsWith(d + '/')
}

function reloadKacekozaTracks(server: ViteDevServer) {
  const mod = server.moduleGraph.getModuleById(RESOLVED)
  if (mod) server.moduleGraph.invalidateModule(mod)
  server.ws.send({ type: 'full-reload', path: '*' })
}

export function kacekozaTracksPlugin(): Plugin {
  let root = process.cwd()

  return {
    name: 'kacekoza-tracks',
    configResolved(config) {
      root = path.resolve(config.root)
    },
    resolveId(id) {
      if (id === VIRTUAL_ID) return RESOLVED
    },
    load(id) {
      if (id !== RESOLVED) return
      const tracksDir = getPublicTracksDirAbs(root)
      const entries = tracksDir ? scanTrackEntriesFromDir(tracksDir) : []
      const base = tracksDir ? publicUrlPathForTracksDir(root, tracksDir) : '/tracks'
      return `export const kacekozaTrackEntries = ${JSON.stringify(entries)}
export const kacekozaTracksPublicBase = ${JSON.stringify(base)}`
    },
    configureServer(server) {
      const publicDir = path.join(root, 'public')
      if (fs.existsSync(publicDir)) server.watcher.add(publicDir)

      server.watcher.on('all', (event, file) => {
        if (typeof file !== 'string') return
        const tracksDir = getPublicTracksDirAbs(root)
        if (!tracksDir) return
        if (!isUnderDir(file, tracksDir)) return
        if (event !== 'add' && event !== 'unlink' && event !== 'change') return
        reloadKacekozaTracks(server)
      })
    },
  }
}
