import { useId, type CSSProperties } from 'react'
import { categoryIcon, categoryLabel } from '../categories'
import { formatCents } from '../lib'
import type { Cents, ExpenseCategory } from '../lib'
import type { CategorySpending } from '../spending'
import { labelText } from '../styles'
import { AnimatedAmount } from './AnimatedAmount'

interface SpendingCardProps {
  total: Cents
  /** Number of expenses. */
  count: number
  spending: CategorySpending[]
  /** The category the expense list is filtered by. */
  active: ExpenseCategory | null
  onSelect: (category: ExpenseCategory | null) => void
}

/**
 * What the trip cost, and where the money went: one bar per category on a
 * shared scale (one hue, largest first). With more than one category, a row
 * filters the expense list below.
 */
export function SpendingCard({ total, count, spending, active, onSelect }: SpendingCardProps) {
  const headingId = useId()
  const largest = spending[0]?.cents ?? 1
  const filterable = spending.length > 1

  return (
    <section aria-labelledby={headingId} className="flex w-full flex-col rounded-3xl bg-surface p-5 shadow-card sm:p-6">
      <h2 id={headingId} className={labelText}>
        Spent
      </h2>
      <p className="mt-2 text-3xl font-extrabold tracking-[-0.02em]">
        <AnimatedAmount cents={total} from={0} durationMs={900} format={formatCents} />
      </p>
      <p className="mt-1 text-sm text-ink-muted">
        {count} {count === 1 ? 'expense' : 'expenses'}
        {filterable && ' · tap a category to filter'}
      </p>

      <ul className="mt-4 space-y-1" aria-label="By category">
        {spending.map(({ category, cents }, index) => {
          const Icon = categoryIcon(category)
          const selected = active === category
          const row = (
            <>
              <span
                className={`grid size-9 shrink-0 place-items-center rounded-xl transition-colors duration-150 ${
                  selected ? 'bg-surface text-primary' : 'bg-raised text-primary'
                }`}
              >
                <Icon className="size-4" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-3 text-sm">
                  <span className={`truncate font-semibold ${selected ? 'text-primary' : ''}`}>{categoryLabel(category)}</span>
                  <span className="shrink-0 font-semibold tabular-nums">{formatCents(cents)}</span>
                </span>
                {/* Grows in from the left when it appears (@starting-style). Decorative: the amount is written next to it. */}
                <span aria-hidden="true" className="mt-1.5 block h-1.5 rounded-full bg-raised">
                  <span
                    className="block h-full w-(--share) rounded-full bg-primary transition-[width] duration-700 ease-out-soft starting:w-0"
                    style={{ '--share': `${(cents / largest) * 100}%`, transitionDelay: `${200 + index * 80}ms` } as CSSProperties}
                  />
                </span>
              </span>
            </>
          )
          return (
            <li key={category}>
              {filterable ? (
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onSelect(selected ? null : category)}
                  className={`-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-2xl px-2 py-2 text-left transition-colors duration-150 ${
                    selected ? 'bg-primary-soft' : 'hover:bg-raised/60 active:bg-raised'
                  }`}
                >
                  {row}
                  <span className="sr-only">{selected ? ', shown below' : ', show only these'}</span>
                </button>
              ) : (
                <div className="flex items-center gap-3 py-2">{row}</div>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
