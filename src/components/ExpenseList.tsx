import { Paperclip, Plus, ReceiptText, SearchX } from 'lucide-react'
import { categoryIcon } from '../categories'
import { describeSplit, formatDay } from '../format'
import { formatCents } from '../lib'
import { stagger } from '../motion'
import type { Expense, Member } from '../lib'
import type { People } from '../people'
import { buttonPrimary, buttonSecondary, labelText } from '../styles'

interface ExpenseListProps {
  /** Only non-deleted expenses, already filtered. */
  expenses: Expense[]
  members: Member[]
  people: People
  onEdit: (expense: Expense) => void
  /** Set while a search or category filter hides expenses: the empty state offers to clear it. */
  onClearFilters?: () => void
  /** Offered in the empty state of a trip without expenses. */
  onAdd?: () => void
}

/** Expenses grouped by day (newest first), each day as a card with its total. */
export function ExpenseList({ expenses, members, people, onEdit, onClearFilters, onAdd }: ExpenseListProps) {
  if (expenses.length === 0) {
    return onClearFilters ? (
      <div className="flex animate-enter flex-col items-center gap-2 rounded-3xl border border-dashed border-line-strong px-6 py-10 text-center">
        <SearchX className="size-6 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
        <p className="font-medium">No matching expenses</p>
        <p className="text-sm text-ink-muted">Try another word or category.</p>
        <button type="button" onClick={onClearFilters} className={`mt-2 ${buttonSecondary}`}>
          Show all expenses
        </button>
      </div>
    ) : (
      <div className="flex animate-enter flex-col items-center gap-2 rounded-3xl border border-dashed border-line-strong px-6 py-10 text-center">
        <ReceiptText className="size-6 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
        <p className="font-medium">No expenses yet</p>
        <p className="text-sm text-ink-muted">Add the first one to see who owes whom.</p>
        {onAdd && (
          <button type="button" onClick={onAdd} className={`mt-2 ${buttonPrimary}`}>
            <Plus className="size-4" strokeWidth={2.5} aria-hidden="true" />
            Add expense
          </button>
        )}
      </div>
    )
  }

  const days = [...new Set(expenses.map((e) => e.date))].sort().reverse()

  return (
    <div className="space-y-5">
      {days.map((day, dayIndex) => {
        // Within a day, the one added last comes first.
        const onDay = expenses.filter((e) => e.date === day).reverse()
        const dayTotal = onDay.reduce((sum, e) => sum + e.amountCents, 0)
        return (
          <section key={day} className="animate-enter" style={stagger(dayIndex, 40)}>
            <h3 className="flex items-baseline justify-between gap-3 px-1">
              <span className={labelText}>{formatDay(day)}</span>
              {/* A day with one expense would just repeat its amount. */}
              {onDay.length > 1 && (
                <span className="text-sm font-semibold text-ink-muted tabular-nums">
                  <span className="sr-only">Total: </span>
                  {formatCents(dayTotal)}
                </span>
              )}
            </h3>
            <ul className="mt-2 divide-y divide-line rounded-3xl bg-surface p-2 shadow-card">
              {onDay.map((expense) => {
                const Icon = categoryIcon(expense.category)
                return (
                  <li key={expense.id}>
                    <button
                      type="button"
                      onClick={() => onEdit(expense)}
                      className="flex w-full items-center gap-3 rounded-2xl px-2 py-3 text-left transition-colors duration-150 hover:bg-raised/60 active:bg-raised"
                    >
                      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-raised text-primary">
                        <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="sr-only">Edit: </span>
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span className="truncate font-medium">{expense.title}</span>
                          {expense.receiptPath && (
                            <>
                              <Paperclip className="size-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
                              <span className="sr-only">(receipt attached)</span>
                            </>
                          )}
                        </span>
                        <span className="block truncate text-sm text-ink-muted">
                          {people.name(expense.paidBy)} paid · {describeSplit(expense.split, members, people)}
                        </span>
                      </span>
                      <span className="shrink-0 font-bold tabular-nums">{formatCents(expense.amountCents)}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
