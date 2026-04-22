import { useEffect, useRef, useState } from 'react'

type Props = {
  /** When false, glow eases down to a soft idle. */
  active: boolean
  /** 0–100: extra blur / ambient wash (visual only, “reverb”). */
  reverb: number
}

/**
 * Soft radial gradients behind the record. Color drift and “beat” pulses are
 * simulated (SoundCloud’s iframe doesn’t expose audio for real analysis).
 */
export function BeatGlow({ active, reverb }: Props) {
  const layerRef = useRef<HTMLDivElement>(null)
  const reverbRef = useRef(reverb)
  const simRef = useRef({
    hue: 285,
    intensity: 0.18,
    scale: 1,
    elapsed: 0,
  })

  const [reducedMotion] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )

  useEffect(() => {
    reverbRef.current = reverb
  }, [reverb])

  useEffect(() => {
    if (!reducedMotion) return
    const el = layerRef.current
    if (!el) return
    const s = simRef.current
    const h2 = (s.hue + 48) % 360
    el.style.background = `
      radial-gradient(circle at 44% 36%, hsla(275, 85%, 52%, 0.35) 0%, transparent 45%),
      radial-gradient(circle at 58% 62%, hsla(${h2}, 80%, 48%, 0.28) 0%, transparent 50%)
    `
    el.style.opacity = active ? '0.55' : '0.28'
    el.style.transform = 'translate(-50%, -50%) scale(1)'
    const blurPx = 44 + (reverb / 100) * 52
    el.style.filter = `blur(${blurPx}px)`
  }, [active, reverb, reducedMotion])

  useEffect(() => {
    if (reducedMotion) return
    const el = layerRef.current
    if (!el) return

    let raf = 0
    let last = performance.now()

    const tick = (now: number) => {
      const dt = Math.min(0.055, (now - last) / 1000)
      last = now
      const s = simRef.current
      let backbeat = 0
      let hat = 0

      if (active) {
        s.elapsed += dt
        const bpm = 114 + 12 * Math.sin(s.elapsed * 0.22)
        const phase = s.elapsed * (bpm / 60) * Math.PI * 2
        const kick = Math.pow(Math.max(0, Math.sin(phase)), 16)
        backbeat = Math.pow(Math.max(0, Math.sin(phase * 2 + 0.9)), 9)
        hat = Math.pow(Math.max(0, Math.sin(phase * 4 + 0.35)), 6)

        const spinBoost = kick * 200 + backbeat * 95 + hat * 42
        s.hue = (s.hue + dt * (22 + spinBoost)) % 360
        if (s.hue < 0) s.hue += 360

        s.intensity += (0.32 + kick * 0.48 + backbeat * 0.2 + hat * 0.08 - s.intensity) * 0.18
        s.scale += (1 + kick * 0.16 + backbeat * 0.07 + hat * 0.035 - s.scale) * 0.22
      } else {
        s.intensity += (0.1 - s.intensity) * 0.06
        s.scale += (1 - s.scale) * 0.07
        s.hue = (s.hue + dt * 6) % 360
      }

      const h2 = ((s.hue + 52 + backbeat * 18) % 360 + 360) % 360
      const h3 = ((s.hue - 38 + hat * 25) % 360 + 360) % 360
      const rev = reverbRef.current / 100
      const wash = rev * 0.22 * s.intensity

      el.style.background = `
        radial-gradient(circle at 40% 34%, hsla(${s.hue}, 96%, 58%, ${s.intensity * 0.88}) 0%, transparent 44%),
        radial-gradient(circle at 64% 58%, hsla(${h2}, 92%, 54%, ${s.intensity * 0.62}) 0%, transparent 50%),
        radial-gradient(circle at 52% 70%, hsla(${h3}, 88%, 48%, ${s.intensity * 0.35}) 0%, transparent 42%),
        radial-gradient(circle at 50% 50%, hsla(${(s.hue + 120) % 360}, 70%, 62%, ${wash}) 0%, transparent 58%)
      `
      el.style.opacity = String(0.42 + s.intensity * 0.48 + rev * 0.06)
      el.style.transform = `translate(-50%, -50%) scale(${s.scale})`
      const blurPx = 44 + rev * 58
      el.style.filter = `blur(${blurPx}px)`

      raf = requestAnimationFrame(tick)
    }

    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [active, reducedMotion])

  return (
    <div
      ref={layerRef}
      className="beat-glow-layer pointer-events-none absolute left-1/2 top-1/2 -z-0"
      aria-hidden
    />
  )
}
