import path from 'node:path'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { kacekozaTracksPlugin } from './vite-plugin-kacekoza-tracks'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

/** Dev / preview: some hosts serve unknown extensions as octet-stream; browsers may refuse WAV playback. */
function publicAudioMimePlugin(): Plugin {
  const setMime = (
    req: { url?: string } | undefined,
    res: { setHeader: (name: string, value: string) => void },
    next: () => void,
  ) => {
    const pathOnly = req?.url?.split('?')[0] ?? ''
    if (/\.(wav|wave)$/i.test(pathOnly)) res.setHeader('Content-Type', 'audio/wav')
    else if (/\.flac$/i.test(pathOnly)) res.setHeader('Content-Type', 'audio/flac')
    else if (/\.mp3$/i.test(pathOnly)) res.setHeader('Content-Type', 'audio/mpeg')
    else if (/\.m4a$/i.test(pathOnly)) res.setHeader('Content-Type', 'audio/mp4')
    else if (/\.aac$/i.test(pathOnly)) res.setHeader('Content-Type', 'audio/aac')
    else if (/\.(ogg|oga)$/i.test(pathOnly)) res.setHeader('Content-Type', 'audio/ogg')
    next()
  }
  return {
    name: 'public-audio-mime',
    configureServer(server) {
      server.middlewares.use(setMime)
    },
    configurePreviewServer(server) {
      server.middlewares.use(setMime)
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  resolve: {
    /* Browser bundle only — main entry pulls NodeFileReader / react-native-fs and breaks Vite. */
    alias: {
      jsmediatags: path.resolve(__dirname, 'node_modules/jsmediatags/dist/jsmediatags.min.js'),
    },
  },
  plugins: [publicAudioMimePlugin(), react(), tailwindcss(), kacekozaTracksPlugin()],
})
