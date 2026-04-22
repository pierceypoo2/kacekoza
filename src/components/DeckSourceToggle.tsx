export type DeckSource = 'stream' | 'library'

type Props = {
  value: DeckSource
  onChange: (next: DeckSource) => void
  className?: string
}

/**
 * Switch between SoundCloud stream catalog and your hosted `deckAudioUrl` library.
 * Spotify is not integrated — stream = SoundCloud only for now.
 */
export function DeckSourceToggle({ value, onChange, className = '' }: Props) {
  return (
    <div
      className={`deck-source-toggle ${className}`.trim()}
      role="group"
      aria-label="Playback source"
    >
      <button
        type="button"
        className={`deck-source-toggle__btn ${value === 'stream' ? 'deck-source-toggle__btn--on' : ''}`}
        onClick={() => onChange('stream')}
        aria-pressed={value === 'stream'}
      >
        SoundCloud
      </button>
      <button
        type="button"
        className={`deck-source-toggle__btn ${value === 'library' ? 'deck-source-toggle__btn--on' : ''}`}
        onClick={() => onChange('library')}
        aria-pressed={value === 'library'}
      >
        My tracks
      </button>
    </div>
  )
}
