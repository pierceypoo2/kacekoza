import { useState } from 'react'

function formToUrlEncoded(form: HTMLFormElement): string {
  const fd = new FormData(form)
  const p = new URLSearchParams()
  fd.forEach((value, key) => {
    p.append(key, typeof value === 'string' ? value : value.name)
  })
  return p.toString()
}

type CollabFormProps = {
  /** When false, hide the “kace koza” header row (e.g. under Contact us drawer). */
  showHeader?: boolean
}

/**
 * Netlify Forms: pair with a hidden static twin in `index.html` (same `name` + fields)
 * so Netlify discovers the form at deploy. Submits as `application/x-www-form-urlencoded`.
 */
export function CollabForm({ showHeader = true }: CollabFormProps) {
  const [status, setStatus] = useState<'idle' | 'sending' | 'ok' | 'err'>('idle')

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    setStatus('sending')
    try {
      const res = await fetch('/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formToUrlEncoded(form),
      })
      if (res.ok) setStatus('ok')
      else setStatus('err')
    } catch {
      setStatus('err')
    }
  }

  if (status === 'ok') {
    return (
      <p className="kk-collab-form__thanks" role="status">
        Thanks — received.
      </p>
    )
  }

  return (
    <form
      name="collab"
      method="POST"
      action="/"
      data-netlify="true"
      data-netlify-honeypot="bot-field"
      className="kk-collab-form relative"
      onSubmit={onSubmit}
    >
      <input type="hidden" name="form-name" value="collab" />
      {showHeader ? (
        <div className="kk-collab-form__head">
          <span className="kk-collab-form__brand">kace koza</span>
          <span className="kk-collab-form__hint">Collab, link, or hello</span>
        </div>
      ) : null}

      <div className="kk-collab-form__grid">
        <label className="kk-collab-form__label">
          <span className="kk-collab-form__label-text">name</span>
          <input
            className="kk-collab-form__input"
            type="text"
            name="name"
            autoComplete="name"
            required
          />
        </label>

        <label className="kk-collab-form__label">
          <span className="kk-collab-form__label-text">email</span>
          <input
            className="kk-collab-form__input"
            type="email"
            name="email"
            autoComplete="email"
            required
          />
        </label>

        <label className="kk-collab-form__label kk-collab-form__label--full">
          <span className="kk-collab-form__label-text">message</span>
          <textarea
            className="kk-collab-form__textarea"
            name="message"
            rows={2}
            required
          />
        </label>
      </div>

      <label className="kk-collab-form__hp" aria-hidden="true">
        <span>Don’t fill this out if you’re human:</span>
        <input type="text" name="bot-field" tabIndex={-1} autoComplete="off" />
      </label>

      <div className="kk-collab-form__footer">
        {status === 'err' ? (
          <p className="kk-collab-form__err" role="alert">
            Something went wrong. Try again.
          </p>
        ) : (
          <span className="kk-collab-form__footer-spacer" aria-hidden />
        )}
        <button type="submit" className="kk-collab-form__submit" disabled={status === 'sending'}>
          {status === 'sending' ? 'Sending…' : 'Send'}
        </button>
      </div>
    </form>
  )
}
