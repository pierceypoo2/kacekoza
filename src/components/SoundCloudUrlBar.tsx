type Props = {
  value: string
  onChange: (v: string) => void
  onCommit: () => void
}

/**
 * Small SoundCloud URL field (stream mode only). Placed above Contact us.
 */
export function SoundCloudUrlBar({ value, onChange, onCommit }: Props) {
  return (
    <form
      className="kk-sc-url-bar"
      onSubmit={(e) => {
        e.preventDefault()
        onCommit()
      }}
    >
      <label htmlFor="kk-sc-url" className="sr-only">
        SoundCloud track or playlist URL
      </label>
      <input
        id="kk-sc-url"
        name="soundcloud-url"
        type="url"
        inputMode="url"
        autoComplete="off"
        spellCheck={false}
        placeholder="soundcloud.com/…"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => onCommit()}
        className="kk-sc-url-bar__input"
      />
    </form>
  )
}
