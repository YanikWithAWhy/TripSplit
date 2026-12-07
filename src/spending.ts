import type { Cents, Expense, ExpenseCategory } from './lib'

export interface CategorySpending {
  category: ExpenseCategory
  cents: Cents
}

/** What a trip spent per category, largest first. Deleted expenses and empty categories are left out. */
export function spendingByCategory(expenses: Expense[]): CategorySpending[] {
  const totals = new Map<ExpenseCategory, Cents>()
  for (const expense of expenses) {
    if (expense.deletedAt) continue
    const category = expense.category ?? 'other'
    totals.set(category, (totals.get(category) ?? 0) + expense.amountCents)
  }
  return [...totals]
    .filter(([, cents]) => cents > 0)
    .map(([category, cents]) => ({ category, cents }))
    .sort((a, b) => b.cents - a.cents)
}
