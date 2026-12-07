import { Split } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { createTapCounter, toggleParty } from '../party'
import { homeHref } from '../router'

interface HeaderProps {
  /** The tabs, next to the logo on larger screens. */
  nav?: ReactNode
  /** The account menu or a storage hint. */
  right?: ReactNode
  /** Hidden on phones once the tab bar at the bottom takes over (a single trip has its own top bar). */
  hideOnPhones?: boolean
}

/** Sticky top bar with the logo. On phones only on the sign-in pages. */
export function Header({ nav, right, hideOnPhones = false }: HeaderProps) {
  // Easter egg: 5 quick taps on the logo toggle party mode (see src/party.ts).
  const [countTap] = useState(() => createTapCounter())

  return (
    <header
      className={`sticky top-0 z-10 border-b border-line bg-canvas/80 backdrop-blur-md ${hideOnPhones ? 'max-sm:hidden' : ''}`}
    >
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-6">
          <a
            href={homeHref}
            onClick={(event) => {
              if (countTap(event.timeStamp)) toggleParty()
            }}
            className="flex touch-manipulation items-center gap-2.5 rounded-lg text-lg font-semibold tracking-tight select-none"
          >
            <span className="grid size-9 place-items-center rounded-xl bg-primary text-on-primary">
              <Split className="size-5" strokeWidth={2.25} aria-hidden="true" />
            </span>
            Tripsplit
          </a>
          {nav}
        </div>
        {right}
      </div>
    </header>
  )
}
