import { Activity, Luggage, Plus, Settings, UserRound, Users, type LucideIcon } from 'lucide-react'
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
 * Tab bar at the bottom of the screen on phones, with the add button in the
 * middle. Larger screens use TopNav in the header instead.
 */
export function BottomNav({ active, signedIn, onAdd }: NavProps & { onAdd: () => void }) {
  const items = navItems(signedIn)
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md sm:hidden"
    >
      <div className="mx-auto grid h-16 max-w-md grid-cols-5 items-center px-1">
        {items.slice(0, 2).map((item) => (
          <BottomNavLink key={item.key} item={item} active={item.key === active} />
        ))}
        <div className="flex justify-center">
          <button
            type="button"
            onClick={onAdd}
            aria-label="Add expense"
            data-fab=""
            className="grid size-15 -translate-y-4 touch-manipulation place-items-center rounded-full bg-primary text-on-primary shadow-primary ring-4 ring-canvas transition-[background-color,scale] duration-150 ease-out hover:bg-primary-strong active:scale-[0.94] active:bg-primary-strong"
          >
            <Plus className="size-7" strokeWidth={2.5} aria-hidden="true" />
          </button>
        </div>
        {items.slice(2).map((item) => (
          <BottomNavLink key={item.key} item={item} active={item.key === active} />
        ))}
      </div>
    </nav>
  )
}

function BottomNavLink({ item, active }: { item: NavItem; active: boolean }) {
  const Icon = item.icon
  return (
    <a
      href={item.href}
      aria-current={active ? 'page' : undefined}
      className={`flex h-14 touch-manipulation flex-col items-center justify-center gap-1 rounded-2xl text-xs font-semibold transition-colors duration-150 ${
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
