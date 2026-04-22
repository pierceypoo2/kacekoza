import { useEffect, useId, useRef, useState } from 'react'
import { CollabForm } from './CollabForm'

/**
 * Toggle below the digital deck: “Contact us” + chevron, expands to Netlify form.
 */
export function CollabContactDrawer() {
  const [open, setOpen] = useState(false)
  const panelId = useId().replace(/:/g, '')
  const toggleRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false)
        queueMicrotask(() => toggleRef.current?.focus())
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <div className="kk-contact-drawer">
      <button
        ref={toggleRef}
        type="button"
        className="kk-contact-drawer__toggle"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="kk-contact-drawer__toggle-text">Contact us</span>
        <span
          className={`kk-contact-drawer__chevron ${open ? 'kk-contact-drawer__chevron--open' : ''}`}
          aria-hidden
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M6 9l6 6 6-6" />
          </svg>
        </span>
      </button>

      <div
        id={panelId}
        role="region"
        aria-label="Contact form"
        aria-hidden={!open}
        className={`kk-contact-drawer__panel ${open ? 'kk-contact-drawer__panel--open' : ''}`}
      >
        <div className="kk-contact-drawer__panel-inner" inert={!open || undefined}>
          <div className="kk-contact-drawer__form-wrap">
            <p className="kk-contact-drawer__microhint">Collab, link, or hello</p>
            <CollabForm showHeader={false} />
          </div>
        </div>
      </div>
    </div>
  )
}
