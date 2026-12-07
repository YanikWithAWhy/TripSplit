import { Activity, Luggage, Plus, Settings, UserRound, Users, type LucideIcon } from 'lucide-react'
import { useState, type MouseEvent, type MouseEventHandler } from 'react'
import { createTapCounter, toggleParty } from '../party'
import { accountHref, activityHref, friendsHref, homeHref, type NavKey } from '../router'

interface NavItem {
  key: NavKey
  href: string
  label: string
  icon: LucideIcon
}

function navItems(signedIn: boolean): NavItem[] {
  return [
    { key: 'trips', href: homeHref, label: 'Trips', icon: Luggage },
    { key: 'activity', href: activityHref, label: 'Activity', icon: Activity },
    { key: 'friends', href: friendsHref, label: 'Friends', icon: Users },
    signedIn
      ? { key: 'account', href: accountHref, label: 'Account', icon: UserRound }
      : { key: 'account', href: accountHref, label: 'Settings', icon: Settings },
  ]
}

interface NavProps {
  active: NavKey
  /** With an account the last tab is "Account", otherwise "Settings". */
  signedIn: boolean
}

/**
 * Tab bar at the bottom of the screen on phones. Larger screens use TopNav in
 * the header instead.
 */
export function BottomNav({ active, signedIn, onAdd }: NavProps & { onAdd?: () => void }) {
  const items = navItems(signedIn)
  // Easter egg: on phones 5 quick taps on "Trips" toggle party mode, like the logo on larger screens.
  const [countTap] = useState(() => createTapCounter())
  const partyTap = (event: MouseEvent) => {
    if (countTap(event.timeStamp)) toggleParty()
  }
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md sm:hidden"
    >
      <div className="mx-auto flex h-16 max-w-md items-center px-1">
        {items.slice(0, 2).map((item) => (
          <BottomNavLink
            key={item.key}
            item={item}
            active={item.key === active}
            onClick={item.key === 'trips' ? partyTap : undefined}
          />
        ))}
        <AddButton onAdd={onAdd} />
        {items.slice(2).map((item) => (
          <BottomNavLink key={item.key} item={item} active={item.key === active} />
        ))}
      </div>
    </nav>
  )
}

/**
 * The big + in the middle, only in a trip (with `onAdd`). There the tabs move
 * apart to make room and the button springs up while the plus turns into
 * place; leaving the trip reverses it, quicker. The slot stays in the page so
 * both directions can animate; `inert` keeps the hidden button out of reach.
 */
function AddButton({ onAdd }: { onAdd?: () => void }) {
  const shown = onAdd !== undefined
  return (
    <div
      inert={!shown}
      className={`flex h-full min-w-0 basis-0 items-center justify-center transition-[flex-grow] duration-300 ease-out-soft ${
        shown ? 'grow starting:grow-0' : 'grow-0 delay-100'
      }`}
    >
      <span
        className={`transition-[opacity,scale,translate] ${
          shown
            ? 'translate-y-0 scale-100 opacity-100 delay-100 duration-500 ease-spring starting:translate-y-6 starting:scale-25 starting:opacity-0'
            : 'pointer-events-none translate-y-6 scale-25 opacity-0 duration-150 ease-in'
        }`}
      >
        <button
          type="button"
          onClick={onAdd}
          aria-label="Add expense"
          data-fab=""
          className="grid size-15 -translate-y-4 touch-manipulation place-items-center rounded-full bg-primary text-on-primary shadow-primary ring-4 ring-canvas transition-[background-color,scale] duration-150 ease-out hover:bg-primary-strong active:scale-[0.94] active:bg-primary-strong"
        >
          <Plus
            className={`size-7 transition-[rotate] ${
              shown ? 'rotate-0 delay-150 duration-500 ease-spring starting:-rotate-90' : '-rotate-90 duration-150'
            }`}
            strokeWidth={2.5}
            aria-hidden="true"
          />
        </button>
      </span>
    </div>
  )
}

function BottomNavLink({ item, active, onClick }: { item: NavItem; active: boolean; onClick?: MouseEventHandler }) {
  const Icon = item.icon
  return (
    <a
      href={item.href}
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`flex h-14 min-w-0 flex-1 touch-manipulation flex-col items-center justify-center gap-1 rounded-2xl text-xs font-semibold transition-colors duration-150 ${
        active ? 'text-primary' : 'text-ink-muted hover:text-ink'
      }`}
    >
      <span
        className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors duration-200 ${
          active ? 'bg-primary-soft' : ''
        }`}
      >
        <Icon className="size-5" strokeWidth={active ? 2.25 : 1.75} aria-hidden="true" />
      </span>
      {item.label}
    </a>
  )
}

/**
 * The same tabs as links in the header, for larger screens. With an account,
 * the account menu next to it already links to the account page.
 */
export function TopNav({ active, signedIn }: NavProps) {
  const items = navItems(signedIn).filter((item) => !(signedIn && item.key === 'account'))
  return (
    <nav aria-label="Main" className="hidden items-center gap-1 sm:flex">
      {items.map((item) => {
        const Icon = item.icon
        const current = item.key === active
        return (
          <a
            key={item.key}
            href={item.href}
            aria-current={current ? 'page' : undefined}
            className={`inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors duration-150 ${
              current ? 'bg-primary-soft text-primary' : 'text-ink-muted hover:bg-raised hover:text-ink'
            }`}
          >
            <Icon className="size-4" aria-hidden="true" />
            {item.label}
          </a>
        )
      })}
    </nav>
  )
}
