import { ChevronRight, Luggage, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { AnimatedAmount } from '../components/AnimatedAmount'
import { Avatar, AvatarStack } from '../components/Avatar'
import { BalanceRing, type RingSide } from '../components/BalanceRing'
import { InvitationCard } from '../components/InvitationCard'
import type { IncomingInvitation } from '../data/social'
import { formatDateRange } from '../format'
import { computeBalances, formatCents, formatSignedCents, totalSpent } from '../lib'
import { stagger } from '../motion'
import { balanceSummary, type BalanceSummary, type Friend } from '../overview'
import { friendsHref, tripHref } from '../router'
import { buttonPrimary, buttonSecondary, labelText } from '../styles'
import { findMe, type Me, type Trip } from '../trips'

interface TripListPageProps {
  trips: Trip[]
  /** The signed-in user, for their own balance. Null without an account. */
  me: Me | null
  /** Invitations from friends, waiting for an answer. */
  invitations?: IncomingInvitation[]
  onRespond?: (invitation: IncomingInvitation, accept: boolean) => Promise<void>
  onNewTrip: () => void
  /** Only without accounts: a demo trip with made-up people. */
  onAddDemo?: () => void
}

/**
 * The start screen: where you stand across all trips (what you get back or owe,
 * and with whom), then the trips themselves.
 */
export function TripListPage({ trips, me, invitations = [], onRespond, onNewTrip, onAddDemo }: TripListPageProps) {
  const userId = me?.userId ?? null
  const sorted = [...trips].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const summary = useMemo(() => (userId ? balanceSummary(trips, userId) : null), [trips, userId])
  const totals = useMemo(() => tripTotals(trips), [trips])

  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6 sm:pt-12">
      <div className="animate-enter">
        <h1 className="text-3xl font-extrabold tracking-[-0.02em] break-words sm:text-4xl">
          {me ? `Hi, ${me.name}` : 'Overview'}
        </h1>
        <p className="mt-2 text-ink-muted">
          {trips.length === 0
            ? 'Track and split shared costs.'
            : summary && summary.tripCount > 0
              ? 'Where you stand across all your trips.'
              : 'All your trips at a glance.'}
        </p>
      </div>

      {invitations.length > 0 && onRespond && (
        <section aria-labelledby="invitations-heading" className="mt-8">
          <h2 id="invitations-heading" className={`animate-enter ${labelText}`}>
            {invitations.length === 1 ? 'Invitation' : `${invitations.length} invitations`}
          </h2>
          <ul className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {invitations.map((invitation, index) => (
              <li key={invitation.id} className="animate-enter" style={stagger(index, 40)}>
                <InvitationCard invitation={invitation} onRespond={onRespond} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {trips.length > 0 && (
        <div className={`mt-6 grid grid-cols-1 gap-4 sm:mt-8 ${summary && summary.tripCount > 0 ? '' : 'sm:grid-cols-2'}`}>
          {summary && summary.tripCount > 0 ? <BalanceOverview summary={summary} /> : <TotalsCard totals={totals} />}
        </div>
      )}

      {trips.length === 0 ? (
        <div className="mt-8 flex animate-enter flex-col items-center gap-3 rounded-3xl border border-dashed border-line-strong px-6 py-16 text-center">
          <span className="grid size-14 place-items-center rounded-2xl bg-raised text-primary">
            <Luggage className="size-6" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <h2 className="mt-2 text-lg font-semibold">No trips yet</h2>
          <p className="max-w-sm text-sm text-ink-muted">
            Create a trip, add the people who are coming, and keep track of who paid for what.
          </p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            <button type="button" onClick={onNewTrip} className={buttonPrimary}>
              <Plus className="size-4" strokeWidth={2.5} aria-hidden="true" />
              New trip
            </button>
            {onAddDemo && (
              <button type="button" onClick={onAddDemo} className={buttonSecondary}>
                Add demo trip
              </button>
            )}
          </div>
        </div>
      ) : (
        <section aria-labelledby="trips-heading" className="mt-10">
          <div className="flex animate-enter items-center justify-between gap-4" style={stagger(3)}>
            <h2 id="trips-heading" className="text-xl font-bold tracking-tight">
              Your trips <span className="font-medium text-ink-muted tabular-nums">{trips.length}</span>
            </h2>
            <button type="button" onClick={onNewTrip} className={buttonSecondary}>
              <Plus className="size-4" strokeWidth={2.5} aria-hidden="true" />
              New trip
            </button>
          </div>
          <ul className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {sorted.map((trip, index) => (
              <li key={trip.id} className="animate-enter" style={stagger(index, 140)}>
                <TripCard trip={trip} userId={userId} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}

// ---------------------------------------------------------------------------
// Your balance: the ring and who it is with

function stillOpenIn(openTrips: number, trips: number): string {
  if (trips === 1) return 'Still open in your trip'
  if (openTrips === trips) return trips === 2 ? 'Still open in both trips' : `Still open in all ${trips} trips`
  return `Still open in ${openTrips} of ${trips} trips`
}

const swatch: Record<RingSide, string> = { in: 'bg-chart-in', out: 'bg-chart-out' }
const sideOf = (friend: Friend): RingSide => ((friend.withYou ?? 0) > 0 ? 'in' : 'out')
const centerLabel = 'text-xs font-semibold tracking-[0.12em] text-ink-muted uppercase'
/** Long amounts get a smaller size, so they fit in the ring's hole. */
const centerAmount = (text: string) =>
  `mt-1 font-extrabold tracking-[-0.02em] ${text.length > 9 ? 'text-2xl' : 'text-3xl'}`

/**
 * The start screen's chart: a circle of what you get back (left) against what
 * you owe (right), in proportion, your overall balance in the middle, the two
 * totals below and the people with money open next to it.
 */
function BalanceOverview({ summary }: { summary: BalanceSummary }) {
  const { net, owedToYou, youOwe, open, tripCount, openTripCount } = summary
  const [active, setActive] = useState<RingSide | null>(null)
  const settled = open.length === 0
  const netText = settled ? 'Settled up' : formatSignedCents(net)
  const peopleOn = (side: RingSide) => open.filter((f) => sideOf(f) === side).length
  const highlighted = active ? { cents: active === 'in' ? owedToYou : youOwe, people: peopleOn(active) } : null

  const ringLabel = settled
    ? 'Everything is settled up.'
    : `People owe you ${formatCents(owedToYou)} and you owe ${formatCents(youOwe)}, so ${
        net >= 0 ? `you get back ${formatCents(net)}` : `you owe ${formatCents(-net)}`
      } in total.`

  return (
    <section
      aria-labelledby="balance-heading"
      className="animate-enter rounded-3xl bg-surface p-5 shadow-card sm:p-6"
      style={stagger(1)}
    >
      <h2 id="balance-heading" className="sr-only">
        Your balance
      </h2>
      <div className={`grid grid-cols-1 gap-6 ${settled ? '' : 'sm:grid-cols-2 sm:items-center sm:gap-8'}`}>
        <div className="mx-auto w-full max-w-sm">
          <BalanceRing incoming={owedToYou} outgoing={youOwe} label={ringLabel} active={active} onActive={setActive}>
            {active && highlighted ? (
              <div key={active} className="w-full animate-enter [animation-duration:220ms]">
                <p className={centerLabel}>{active === 'in' ? 'Owed to you' : 'You owe'}</p>
                <p className={centerAmount(formatCents(highlighted.cents))}>{formatCents(highlighted.cents)}</p>
                <p className="mt-1 text-xs text-ink-muted">
                  {highlighted.people === 0
                    ? 'Nobody'
                    : `${active === 'in' ? 'from' : 'to'} ${highlighted.people} ${highlighted.people === 1 ? 'person' : 'people'}`}
                </p>
              </div>
            ) : (
              <div key="total" className="w-full animate-enter [animation-duration:220ms]">
                <p className={centerLabel}>{net > 0 ? 'You get back' : net < 0 ? 'You owe' : 'Your balance'}</p>
                <p className={centerAmount(netText)}>
                  {settled ? netText : <AnimatedAmount cents={net} from={0} durationMs={900} format={formatSignedCents} />}
                </p>
                <p className="mt-1 text-xs text-balance text-ink-muted">
                  {settled
                    ? `Nothing open in ${tripCount === 1 ? 'your trip' : `your ${tripCount} trips`}`
                    : stillOpenIn(openTripCount, tripCount)}
                </p>
              </div>
            )}
          </BalanceRing>
          {/* Left and right, like the two sides of the circle. */}
          <dl className="mt-5 grid grid-cols-2 gap-3">
            <LegendItem side="in" label="Owed to you" cents={owedToYou} active={active} onActive={setActive} />
            <LegendItem side="out" label="You owe" cents={youOwe} active={active} onActive={setActive} />
          </dl>
        </div>
        {!settled && <OpenWithList open={open} active={active} onActive={setActive} />}
      </div>
    </section>
  )
}

interface LegendItemProps {
  side: RingSide
  label: string
  cents: number
  active: RingSide | null
  onActive: (side: RingSide | null) => void
}

function LegendItem({ side, label, cents, active, onActive }: LegendItemProps) {
  return (
    <div
      onMouseEnter={() => onActive(side)}
      onMouseLeave={() => onActive(null)}
      className={`rounded-2xl px-3 py-2.5 transition-[background-color,opacity] duration-200 ${
        active === side ? 'bg-raised' : 'bg-raised/60'
      } ${active && active !== side ? 'opacity-60' : ''}`}
    >
      <dt className="flex items-center gap-2 text-sm text-ink-muted">
        <span className={`size-2.5 shrink-0 rounded-full ${swatch[side]}`} aria-hidden="true" />
        {label}
      </dt>
      <dd className="mt-0.5 text-lg font-bold tabular-nums">
        <AnimatedAmount cents={cents} from={0} durationMs={900} format={formatCents} />
      </dd>
    </div>
  )
}

const OPEN_LIST_MAX = 5

interface OpenWithListProps {
  open: Friend[]
  active: RingSide | null
  onActive: (side: RingSide | null) => void
}

/** The people you still get money from or owe money to, biggest first. Pointing at a row lights up its side of the circle. */
function OpenWithList({ open, active, onActive }: OpenWithListProps) {
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <h3 className={labelText}>Still open</h3>
        <a
          href={friendsHref}
          className="-mr-2 inline-flex h-11 items-center gap-0.5 rounded-full px-2 text-sm font-semibold text-primary transition-colors duration-150 hover:bg-primary-soft"
        >
          {open.length > OPEN_LIST_MAX ? `All ${open.length}` : 'Friends'}
          <ChevronRight className="size-4" aria-hidden="true" />
        </a>
      </div>
      <ul className="mt-1">
        {open.slice(0, OPEN_LIST_MAX).map((friend, index) => (
          <OpenWithRow
            key={friend.key}
            friend={friend}
            index={index}
            highlighted={active === sideOf(friend)}
            onActive={(on) => onActive(on ? sideOf(friend) : null)}
          />
        ))}
      </ul>
    </div>
  )
}

interface OpenWithRowProps {
  friend: Friend
  index: number
  highlighted: boolean
  onActive: (on: boolean) => void
}

function OpenWithRow({ friend, index, highlighted, onActive }: OpenWithRowProps) {
  const withYou = friend.withYou ?? 0
  const side = sideOf(friend)
  const openTrips = friend.trips.filter((t) => (t.withYou ?? 0) !== 0)
  // One trip: straight there to settle up. Several: the friends page shows them per trip.
  const single = openTrips.length === 1 ? openTrips[0] : null

  return (
    <li className="animate-enter" style={stagger(index, 260)}>
      <a
        href={single ? tripHref(single.tripId) : friendsHref}
        onMouseEnter={() => onActive(true)}
        onMouseLeave={() => onActive(false)}
        onFocus={() => onActive(true)}
        onBlur={() => onActive(false)}
        className={`-mx-2 flex min-h-14 items-center gap-3 rounded-2xl px-2 py-2 transition-colors duration-150 active:bg-raised ${
          highlighted ? 'bg-raised/60' : ''
        }`}
      >
        <Avatar name={friend.name} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{friend.name}</span>
          <span className="block truncate text-sm text-ink-muted">
            {single ? single.tripName : `${openTrips.length} trips`}
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span className={`block font-bold tabular-nums ${withYou > 0 ? 'text-primary' : 'text-negative'}`}>
            {formatCents(Math.abs(withYou))}
          </span>
          <span className="flex items-center justify-end gap-1.5 text-xs text-ink-muted">
            <span className={`size-2 rounded-full ${swatch[side]}`} aria-hidden="true" />
            {withYou > 0 ? 'owes you' : 'you owe'}
          </span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-ink-muted" aria-hidden="true" />
      </a>
    </li>
  )
}

// ---------------------------------------------------------------------------
// Without an own balance

const eyebrow = 'text-xs font-semibold tracking-[0.12em] text-on-highlight/85 uppercase'

interface TripTotals {
  spent: number
  leftToSettle: number
  expenses: number
  trips: number
}

function tripTotals(trips: Trip[]): TripTotals {
  const totals: TripTotals = { spent: 0, leftToSettle: 0, expenses: 0, trips: trips.length }
  for (const trip of trips) {
    const stats = tripStats(trip, null)
    totals.spent += stats.total
    totals.leftToSettle += stats.leftToSettle
    totals.expenses += stats.count
  }
  return totals
}

/** Without an account (or not linked in any trip) there is no own balance: totals of all trips instead. */
function TotalsCard({ totals }: { totals: TripTotals }) {
  return (
    <section
      aria-label="All trips"
      aria-live="polite"
      className="flex animate-enter flex-col rounded-3xl bg-highlight p-5 text-on-highlight shadow-primary sm:p-6"
      style={stagger(1)}
    >
      <p className={eyebrow}>Total spent</p>
      <p className="mt-2 text-4xl font-extrabold tracking-[-0.02em] break-words sm:text-5xl">
        <AnimatedAmount cents={totals.spent} format={formatCents} />
      </p>
      <p className="mt-1 text-sm text-on-highlight/85">
        {totals.expenses} {totals.expenses === 1 ? 'expense' : 'expenses'} in {totals.trips}{' '}
        {totals.trips === 1 ? 'trip' : 'trips'}
      </p>
      <dl className="mt-5 border-t border-on-highlight/20 pt-4">
        <dt className="text-sm text-on-highlight/85">Left to settle</dt>
        <dd className="mt-0.5 text-lg font-bold tabular-nums">
          {totals.expenses > 0 && totals.leftToSettle === 0 ? 'Settled up' : formatCents(totals.leftToSettle)}
        </dd>
      </dl>
    </section>
  )
}

// ---------------------------------------------------------------------------
// Trip cards

function tripStats(trip: Trip, userId: string | null) {
  const visible = trip.expenses.filter((e) => !e.deletedAt)
  const meId = findMe(trip, userId)
  let leftToSettle = 0
  let myBalance: number | null = null
  try {
    const balances = computeBalances(
      trip.members.map((m) => m.id),
      trip.expenses,
      trip.settlements,
    )
    for (const cents of balances.values()) if (cents > 0) leftToSettle += cents
    if (meId) myBalance = balances.get(meId) ?? 0
  } catch {
    // Inconsistent data: the trip page shows the details.
  }
  return {
    count: visible.length,
    total: totalSpent(trip.expenses),
    leftToSettle,
    myBalance,
    dateRange: formatDateRange(visible.map((e) => e.date)),
  }
}

function TripCard({ trip, userId }: { trip: Trip; userId: string | null }) {
  const stats = tripStats(trip, userId)
  const people = `${trip.members.length} ${trip.members.length === 1 ? 'person' : 'people'}`

  return (
    <a
      href={tripHref(trip.id)}
      className="group flex h-full flex-col rounded-3xl bg-surface p-5 shadow-card transition-[box-shadow,translate] duration-200 ease-out-soft hover:-translate-y-0.5 hover:shadow-lift active:translate-y-0 sm:p-6"
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-xl font-semibold tracking-tight">{trip.name}</h3>
          <p className="mt-1 text-sm text-ink-muted">{stats.dateRange ?? 'No expenses yet'}</p>
        </div>
        <ChevronRight
          className="mt-1 size-5 shrink-0 text-ink-muted transition-transform duration-150 group-hover:translate-x-0.5"
          aria-hidden="true"
        />
      </div>

      <div className="mt-4 flex items-center gap-3">
        <AvatarStack names={trip.members.map((m) => m.name)} ring="ring-surface" />
        <span className="text-sm text-ink-muted">{people}</span>
      </div>

      <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-line pt-4 text-sm">
        <div>
          <dt className="text-ink-muted">Total spent</dt>
          <dd className="mt-0.5 text-lg font-semibold tabular-nums">{formatCents(stats.total)}</dd>
        </div>
        {stats.myBalance === null ? (
          <div>
            <dt className="text-ink-muted">Left to settle</dt>
            <dd className="mt-0.5 text-lg font-semibold tabular-nums">
              {stats.count > 0 && stats.leftToSettle === 0 ? 'Settled up' : formatCents(stats.leftToSettle)}
            </dd>
          </div>
        ) : (
          <div>
            <dt className="text-ink-muted">
              {stats.myBalance > 0 ? 'You get back' : stats.myBalance < 0 ? 'You owe' : 'Your balance'}
            </dt>
            <dd className="mt-0.5 text-lg font-semibold tabular-nums">
              {stats.myBalance === 0 ? 'Settled up' : formatSignedCents(stats.myBalance)}
            </dd>
          </div>
        )}
      </dl>
    </a>
  )
}
