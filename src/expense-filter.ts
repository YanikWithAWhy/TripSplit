import { categoryLabel } from './categories'
import type { Expense, ExpenseCategory, MemberId } from './lib'

export interface ExpenseFilter {
  /** Null shows all categories. */
  category: ExpenseCategory | null
  /** Free text, matched against title, payer and category. */
  query: string
}

/** Lower case without accents, so "cafe" finds "Café". */
function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase().trim()
}

/**
 * The expenses matching the category and every word of the search text.
 * `payerNames` gives all names a payer may be searched by, e.g. ["You", "Anna"].
 */
export function filterExpenses(
  expenses: Expense[],
  { category, query }: ExpenseFilter,
  payerNames: (id: MemberId) => string[],
): Expense[] {
  const words = normalize(query).split(/\s+/).filter(Boolean)
  return expenses.filter((expense) => {
    if (category && (expense.category ?? 'other') !== category) return false
    if (words.length === 0) return true
    const haystack = normalize(
      [expense.title, categoryLabel(expense.category), ...payerNames(expense.paidBy)].join(' '),
    )
    return words.every((word) => haystack.includes(word))
  })
}
