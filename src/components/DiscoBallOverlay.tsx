import { useMemo, useState } from 'react'
import { DISCO_BALL_IMAGE } from '../data/discoBallPhoto'
import { getSavedExtraClipUrls, setSavedExtraClipUrls } from '../data/deckPartyVideos'

function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

type Props = {
  onOpenTrackList?: () => void
}

/**
 * Upper-right: disco lights, track list, and a tiny expandable “clips” drawer for extra video URLs.
 */
export function DiscoBallOverlay({ onOpenTrackList }: Props) {
  const [active, setActive] = useState(false)
  const [clipsOpen, setClipsOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const reducedMotion = useMemo(() => prefersReducedMotion(), [])

  const openClips = () => {
    setClipsOpen((v) => {
      const next = !v
      if (next) setDraft(getSavedExtraClipUrls().join('\n'))
      return next
    })
  }

  const saveClips = () => {
    const lines = draft
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => /^https?:\/\//i.test(l))
    setSavedExtraClipUrls(lines)
    setClipsOpen(false)
  }

  return (
    <>
      <div className="fixed right-[max(0.5rem,env(safe-area-inset-right))] top-[max(0.5rem,env(safe-area-inset-top))] z-[120] flex flex-col items-end gap-0">
        <div className="flex flex-row items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActive((v) => !v)}
            className="disco-ball-toggle flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/18 bg-[#0f1118]/92 p-px shadow-[0_0_10px_rgba(168,85,247,0.16),inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-sm transition hover:border-white/30 hover:bg-[#141822]/95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] active:scale-95"
            aria-pressed={active}
            aria-label={active ? 'Turn off disco lights' : 'Turn on disco lights'}
          >
            <img
              src={DISCO_BALL_IMAGE}
              width={64}
              height={64}
              alt=""
              className="disco-ball-toggle__img h-[1.125rem] w-[1.125rem] rounded-full object-cover object-center ring-1 ring-white/20"
              draggable={false}
              title="Disco lights"
            />
          </button>
          {onOpenTrackList ? (
            <button
              type="button"
              onClick={onOpenTrackList}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-white/18 bg-[#0f1118]/92 text-[#c8d0dc] shadow-[0_0_10px_rgba(168,85,247,0.12),inset_0_1px_0_rgba(255,255,255,0.05)] backdrop-blur-sm transition hover:border-white/30 hover:bg-[#141822]/95 hover:text-[#f0f4f8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] active:scale-[0.98]"
              aria-label="Open track list"
            >
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden
              >
                <path
                  d="M4 7h16M4 12h16M4 17h16"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          ) : null}
        </div>

        <button
          type="button"
          onClick={openClips}
          className="mt-0.5 max-w-[4.5rem] truncate rounded px-0.5 py-0 font-mono text-[6px] font-bold uppercase tracking-[0.22em] text-slate-600 opacity-80 transition hover:text-slate-400 hover:opacity-100"
          aria-expanded={clipsOpen}
          aria-controls="disco-ball-clips-panel"
          title="Extra party video URLs (one https line each)"
        >
          {clipsOpen ? 'clips ▲' : 'clips ▼'}
        </button>

        {clipsOpen ? (
          <div
            id="disco-ball-clips-panel"
            className="mt-0.5 flex w-[min(16rem,calc(100vw-2rem))] flex-col gap-1 rounded-md border border-white/12 bg-[#0a0a10]/96 p-1.5 shadow-lg backdrop-blur-sm"
          >
            <p className="px-0.5 text-left font-mono text-[6px] uppercase leading-tight tracking-wide text-slate-600">
              Extra https URLs (appended to built-in list)
            </p>
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={4}
              spellCheck={false}
              placeholder="https://…"
              className="min-h-[3.5rem] w-full resize-y rounded border border-white/10 bg-black/50 px-1 py-0.5 font-mono text-[8px] leading-snug text-slate-300 placeholder:text-slate-700 focus:border-white/25 focus:outline-none"
            />
            <div className="flex justify-end gap-1">
              <button
                type="button"
                onClick={() => setClipsOpen(false)}
                className="rounded border border-white/10 px-1 py-0.5 font-mono text-[6px] font-bold uppercase text-slate-500 hover:text-slate-400"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveClips}
                className="rounded border border-[#ff7a18]/35 bg-[#1a1510]/90 px-1.5 py-0.5 font-mono text-[6px] font-bold uppercase text-[#ffb020] hover:border-[#ff7a18]/55"
              >
                Save
              </button>
            </div>
          </div>
        ) : null}
      </div>

      {active ? (
        <>
          <div
            className={`disco-ball-screen-fx ${reducedMotion ? 'disco-ball-screen-fx--reduced' : ''}`}
            aria-hidden
          />
          <div
            className={`disco-ball-facet-grid ${reducedMotion ? 'disco-ball-facet-grid--reduced' : ''}`}
            aria-hidden
          />
          <div className="disco-ball-rig" aria-hidden>
            <div className="disco-ball-drop">
              <div className="disco-ball-string" />
              <div className="disco-ball-huge-wrap">
                <img
                  src={DISCO_BALL_IMAGE}
                  width={512}
                  height={512}
                  alt=""
                  className="disco-ball-huge-img"
                  draggable={false}
                />
              </div>
            </div>
          </div>
        </>
      ) : null}
    </>
  )
}
