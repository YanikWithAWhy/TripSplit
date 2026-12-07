import type { CSSProperties, ReactNode } from 'react'

export type RingSide = 'in' | 'out'

interface BalanceRingProps {
  /** What others still pay you (grows from the bottom left). */
  incoming: number
  /** What you still pay others (grows from the bottom right). */
  outgoing: number
  /** Accessible summary of the whole ring. */
  label: string
  /** The highlighted side (hovered, tapped, or a row of that side focused in the list). */
  active: RingSide | null
  onActive: (side: RingSide | null) => void
  /** Shown in the hole of the ring. */
  children: ReactNode
}

const SIZE = 240
const CENTER = SIZE / 2
const RADIUS = 100
const STROKE = 24
const ACTIVE_STROKE = 30
/** 628.3. The growth starts from a dash of 0 (see starting:[stroke-dasharray:0_629] below). */
const CIRCUMFERENCE = 2 * Math.PI * RADIUS
/** The ring is open at the bottom; both sides start at the edges of that opening. */
const OPENING = 60
/** 300 degrees: each side gets 150 when the amounts are even. */
const SWEEP = 360 - OPENING
const SWEEP_LENGTH = (SWEEP / 360) * CIRCUMFERENCE
/** Surface gap where the two sides meet, along the ring. */
const GAP = 6
/** A round cap sticks out by half the stroke; in degrees along the ring. */
const CAP_DEGREES = (STROKE / 2 / CIRCUMFERENCE) * 360
/**
 * SVG angles: 0 = 3 o'clock, clockwise, so 90 = 6 o'clock. The left side starts
 * at the left edge of the opening and runs clockwise over the top; shifted by
 * one cap, so its rounded end sits exactly on the edge. The right side is the
 * mirror image, so it grows the other way round from the right edge.
 */
const START = 90 + OPENING / 2 + CAP_DEGREES
const SIDE_TRANSFORM: Record<RingSide, string> = {
  in: `rotate(${START} ${CENTER} ${CENTER})`,
  out: `translate(${SIZE} 0) scale(-1 1) rotate(${START} ${CENTER} ${CENTER})`,
}
const sideColor: Record<RingSide, string> = { in: 'stroke-chart-in', out: 'stroke-chart-out' }

/** A dash of the given visible length (round caps included, which add one stroke). */
const dash = (visible: number) => `${Math.max(0.01, visible - STROKE)} ${CIRCUMFERENCE}`
const TRACK_DASH = dash(SWEEP_LENGTH)

/**
 * What you get back (blue) against what you owe (orange), like a balance: the
 * ring is open at the bottom, blue grows from the bottom left, orange from the
 * bottom right, and they meet where their ratio puts them. Even amounts meet at
 * the tick on top; the more you get back, the further blue reaches round to the
 * right. When it first appears both grow from the bottom; when amounts change
 * they glide to the new split. Hover or tap a side to highlight it. The figures
 * are all written out next to the ring, so for screen readers the ring is one
 * picture with a summary.
 */
export function BalanceRing({ incoming, outgoing, label, active, onActive, children }: BalanceRingProps) {
  const total = incoming + outgoing
  const amounts: Record<RingSide, number> = { in: incoming, out: outgoing }
  const both = incoming > 0 && outgoing > 0

  return (
    <div className="relative mx-auto aspect-square w-full max-w-60">
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        role="img"
        aria-label={label}
        className="size-full overflow-visible"
        onPointerUp={(event) => {
          // Tapping the empty middle clears the highlight.
          if (event.pointerType !== 'mouse' && event.target === event.currentTarget) onActive(null)
        }}
      >
        {total <= 0 && (
          <circle
            cx={CENTER}
            cy={CENTER}
            r={RADIUS}
            fill="none"
            strokeLinecap="round"
            strokeWidth={STROKE}
            strokeDasharray={TRACK_DASH}
            transform={SIDE_TRANSFORM.in}
            className="stroke-raised"
          />
        )}
        {/* Even point: where the two sides meet when you get back as much as you owe. */}
        <line
          x1={CENTER}
          x2={CENTER}
          y1={CENTER - RADIUS + ACTIVE_STROKE / 2 + 3}
          y2={CENTER - RADIUS + ACTIVE_STROKE / 2 + 11}
          strokeWidth={2}
          strokeLinecap="round"
          className="stroke-ink-subtle/70"
        />
        {(['in', 'out'] as const).map((side, index) => {
          const amount = amounts[side]
          if (amount <= 0) return null
          const isActive = active === side
          const visible = both ? SWEEP_LENGTH * (amount / total) - GAP / 2 : SWEEP_LENGTH
          const delay = 150 + index * 120
          const style = {
            '--dash': dash(visible),
            transitionDelay: `${delay}ms, 0ms, 0ms`,
          } as CSSProperties
          return (
            <g key={side} transform={SIDE_TRANSFORM[side]}>
              <circle
                cx={CENTER}
                cy={CENTER}
                r={RADIUS}
                fill="none"
                strokeLinecap="round"
                strokeWidth={isActive ? ACTIVE_STROKE : STROKE}
                style={style}
                className={`${sideColor[side]} pointer-events-none [stroke-dasharray:var(--dash)] [transition:stroke-dasharray_1100ms_var(--ease-out-soft),stroke-width_200ms_ease-out,opacity_200ms_ease-out] starting:[stroke-dasharray:0_629] ${
                  active && !isActive ? 'opacity-35' : ''
                }`}
              />
              {/* Wider, invisible copy as the hover and tap target. */}
              <circle
                cx={CENTER}
                cy={CENTER}
                r={RADIUS}
                fill="none"
                stroke="transparent"
                strokeWidth={44}
                style={style}
                className="cursor-pointer [pointer-events:stroke] [stroke-dasharray:var(--dash)]"
                onPointerEnter={(event) => event.pointerType === 'mouse' && onActive(side)}
                onPointerLeave={(event) => event.pointerType === 'mouse' && onActive(null)}
                onPointerUp={(event) => {
                  if (event.pointerType !== 'mouse') onActive(isActive ? null : side)
                }}
              />
            </g>
          )
        })}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-10 text-center">
        {children}
      </div>
    </div>
  )
}
