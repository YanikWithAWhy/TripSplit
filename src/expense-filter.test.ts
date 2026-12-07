import { describe, expect, it } from 'vitest'
import { filterExpenses } from './expense-filter'
import { exampleTrip } from './lib/example-trip'
import type { Expense } from './lib'

const expenses: Expense[] = [
  ...exampleTrip.expenses,
  {
    id: 'e5',
    title: 'Café Mozart',
    amountCents: 1200,
    paidBy: 'anna',
    date: '2026-07-14',
    split: { type: 'equal', memberIds: ['anna', 'ben'] },
  },
]
const names = (id: string) => (id === 'anna' ? ['You', 'Anna'] : [id.charAt(0).toUpperCase() + id.slice(1)])
const titles = (list: Expense[]) => list.map((e) => e.title)

describe('filterExpenses', () => {
  it('keeps everything without a filter', () => {
    expect(filterExpenses(expenses, { category: null, query: '  ' }, names)).toHaveLength(5)
  })

  it('filters by category, treating a missing category as "other"', () => {
    expect(titles(filterExpenses(expenses, { category: 'food', query: '' }, names))).toEqual(['Dinner by the lake'])
    expect(titles(filterExpenses(expenses, { category: 'other', query: '' }, names))).toEqual(['Café Mozart'])
  })

  it('searches title, payer and category, ignoring case and accents', () => {
    expect(titles(filterExpenses(expenses, { category: null, query: 'cafe' }, names))).toEqual(['Café Mozart'])
    expect(titles(filterExpenses(expenses, { category: null, query: 'you' }, names))).toEqual([
      'Holiday apartment',
      'Café Mozart',
    ])
    expect(titles(filterExpenses(expenses, { category: null, query: 'transport clara' }, names))).toEqual([
      'Rental car',
    ])
  })

  it('combines category and search text', () => {
    expect(filterExpenses(expenses, { category: 'food', query: 'david' }, names)).toEqual([])
  })
})
