import { useEffect, useRef, useState } from 'react'
import { prefersReducedMotion } from '../motion'

const DURATION_MS = 550

interface AnimatedAmountProps {
  cents: number
  format: (cents: number) => string
  /** Counts up from this value when it first appears (e.g. 0), instead of starting at `cents`. */
  from?: number
  durationMs?: number
}

/**
 * An amount that counts to its new value when it changes (e.g. after adding an
 * expense or settling up). Screen readers only get the final value.
 */
export function AnimatedAmount({ cents, format, from: initial, durationMs = DURATION_MS }: AnimatedAmountProps) {
  const [shown, setShown] = useState(initial ?? cents)
  const shownRef = useRef(initial ?? cents)

  useEffect(() => {
    const from = shownRef.current
    if (from === cents) return
    const duration = prefersReducedMotion() ? 0 : durationMs
    const start = performance.now()
    let frame = requestAnimationFrame(function tick(now) {
      const progress = duration === 0 ? 1 : Math.min(1, (now - start) / duration)
      const eased = 1 - (1 - progress) ** 3
      const value = Math.round(from + (cents - from) * eased)
      shownRef.current = value
      setShown(value)
      if (progress < 1) frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [cents, durationMs])

  return (
    <>
      <span aria-hidden="true">{format(shown)}</span>
      <span className="sr-only">{format(cents)}</span>
    </>
  )
}
