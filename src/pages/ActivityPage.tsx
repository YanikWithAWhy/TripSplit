import { Activity, HandCoins, Paperclip } from 'lucide-react'
import { createElement, useMemo } from 'react'
import { categoryIcon } from '../categories'
import { formatDay } from '../format'
import { formatCents } from '../lib'
import { stagger } from '../motion'
import { activityFeed, type ActivityItem } from '../overview'
import { tripHref } from '../router'
import { labelText } from '../styles'
import type { Trip } from '../trips'

interface ActivityPageProps {
  trips: Trip[]
  /** Signed-in user's id, so their own entries say "You". */
  userId: string | null
}

/** The latest expenses and repayments of all trips, grouped by day. */
export function ActivityPage({ trips, userId }: ActivityPageProps) {
  const feed = useMemo(() => activityFeed(trips, userId), [trips, userId])
  const days: { day: string; items: ActivityItem[] }[] = []
  for (const item of feed) {
    const last = days[days.length - 1]
    if (last?.day === item.day) last.items.push(item)
    else days.push({ day: item.day, items: [item] })
  }

  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6 sm:pt-12">
      <div className="animate-enter">
        <h1 className="text-3xl font-extrabold tracking-[-0.02em] sm:text-4xl">Activity</h1>
        <p className="mt-2 text-ink-muted">The latest expenses and repayments in all your trips.</p>
      </div>

      {days.length === 0 ? (
        <div className="mt-8 flex animate-enter flex-col items-center gap-3 rounded-3xl border border-dashed border-line-strong px-6 py-16 text-center">
          <span className="grid size-14 place-items-center rounded-2xl bg-raised text-primary">
            <Activity className="size-6" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <h2 className="mt-2 text-lg font-semibold">Nothing here yet</h2>
          <p className="max-w-sm text-sm text-ink-muted">
            As soon as someone adds an expense or pays someone back, it shows up here.
          </p>
        </div>
      ) : (
        <div className="mt-8 space-y-6">
          {days.map(({ day, items }, dayIndex) => (
            <section key={day} className="animate-enter" style={stagger(dayIndex, 60)}>
              <h2 className={`px-1 ${labelText}`}>
                {formatDay(day)}
              </h2>
              <ul className="mt-2 divide-y divide-line rounded-3xl bg-surface p-2 shadow-card">
                {items.map((item) => (
                  <li key={item.key}>
                    <ActivityRow item={item} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </main>
  )
}

function ActivityRow({ item }: { item: ActivityItem }) {
  const { people } = item
  const icon = createElement(item.kind === 'expense' ? categoryIcon(item.expense.category) : HandCoins, {
    className: 'size-5',
    strokeWidth: 1.75,
    'aria-hidden': true,
  })
  let title: string
  let detail: string
  let cents: number
  let receipt = false
  if (item.kind === 'expense') {
    const { expense } = item
    title = expense.title
    detail = `${people.name(expense.paidBy)} paid · ${item.tripName}`
    cents = expense.amountCents
    receipt = Boolean(expense.receiptPath)
  } else {
    const { settlement } = item
    title = `${people.name(settlement.from)} paid ${people.inline(settlement.to)} back`
    detail = `Repayment · ${item.tripName}`
    cents = settlement.amountCents
  }

  return (
    <a
      href={tripHref(item.tripId)}
      className="flex items-center gap-3 rounded-2xl px-2 py-3 transition-colors duration-150 hover:bg-raised/60 active:bg-raised"
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-raised text-primary">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate font-medium">{title}</span>
          {receipt && (
            <>
              <Paperclip className="size-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
              <span className="sr-only">(receipt attached)</span>
            </>
          )}
        </span>
        <span className="block truncate text-sm text-ink-muted">{detail}</span>
      </span>
      <span className="shrink-0 font-bold tabular-nums">{formatCents(cents)}</span>
    </a>
  )
}
