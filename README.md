# kacekoza

React + TypeScript + Vite front end for the DJ deck experience (SoundCloud-backed library, dual-deck mode, mixer, and party visuals).

## Deck party videos (strip above the vinyl)

Rotating **muted** background clips use a **built-in list** in [`src/data/deckPartyVideos.ts`](src/data/deckPartyVideos.ts) (direct `https://…` MP4/WebM URLs).

- **More clips in the browser:** under the top-right disco / track buttons, tap the tiny **clips ▼** label to open a drawer — one `https://…` URL per line — **Save** appends them (stored in `localStorage`). Broken URLs are skipped for the rest of the session after a load error.
- **Env:** `VITE_DECK_PARTY_VIDEOS` merges extra URLs after the built-in list (comma- or newline-separated).

These visuals are **not** rows in the **Tracks** panel (music only).

Other env knobs are documented in [`.env.example`](.env.example).

### Exact `VITE_*` keys (copy-paste)

Names are **case-sensitive**. Put them in `.env` or `.env.local` at the **project root** (same folder as `package.json`). The same strings are listed in TypeScript in [`src/vite-env.d.ts`](src/vite-env.d.ts) and as constants in [`src/config/vitePublicEnvKeys.ts`](src/config/vitePublicEnvKeys.ts).

| Exact key | What it does |
|-----------|----------------|
| `VITE_SOUNDCLOUD_TRACK_URL` | Full SoundCloud **track page** URL; becomes the first record when using the default stack. |
| `VITE_SC_TRACK_TITLE` | Optional label for that env track in the UI. |
| `VITE_SC_TRACK_ARTIST` | Optional artist label for that env track. |
| `VITE_DECK_PARTY_VIDEOS` | Extra party-strip video URLs merged after the built-in list. |

Example:

```bash
VITE_SOUNDCLOUD_TRACK_URL=https://soundcloud.com/artist/track-name
VITE_SC_TRACK_TITLE=My featured track
VITE_SC_TRACK_ARTIST=Artist name
VITE_DECK_PARTY_VIDEOS=https://example.com/loop.mp4
```

After changing env vars, restart `npm run dev` (Vite reads them at build/start).

---

## Scripts

| Command        | Description        |
| -------------- | ------------------ |
| `npm run dev`  | Dev server + HMR   |
| `npm run build`| Typecheck + production bundle |
| `npm run preview` | Preview production build |
| `npm run lint` | ESLint             |

---

## React + TypeScript + Vite

This project uses the standard Vite React setup with HMR and ESLint.

### React Compiler

The React Compiler is not enabled in this template because of its impact on dev and build performance. To enable it, see the [React Compiler installation docs](https://react.dev/learn/react-compiler/installation).

### Expanding the ESLint configuration

For production apps, consider enabling type-aware lint rules. See the [Vite React TypeScript template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) and ESLint docs for `recommendedTypeChecked` / `strictTypeChecked` and optional `eslint-plugin-react-x` / `eslint-plugin-react-dom`.
