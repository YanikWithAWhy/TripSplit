import { describe, expect, it } from 'vitest'
import type { Expense } from './lib'
import { spendingByCategory } from './spending'

const expense = (patch: Partial<Expense>): Expense => ({
  id: 'x',
  title: 'x',
  amountCents: 1000,
  paidBy: 'anna',
  date: '2026-07-14',
  split: { type: 'equal', memberIds: ['anna'] },
  ...patch,
})

describe('spendingByCategory', () => {
  it('adds up each category, largest first', () => {
    expect(
      spendingByCategory([
        expense({ category: 'food', amountCents: 1200 }),
        expense({ category: 'transport', amountCents: 5000 }),
        expense({ category: 'food', amountCents: 800 }),
      ]),
    ).toEqual([
      { category: 'transport', cents: 5000 },
      { category: 'food', cents: 2000 },
    ])
  })

  it('counts expenses without a category as other and skips deleted ones', () => {
    expect(
      spendingByCategory([expense({ amountCents: 300 }), expense({ category: 'food', deletedAt: '2026-07-15' })]),
    ).toEqual([{ category: 'other', cents: 300 }])
  })

  it('is empty without expenses', () => {
    expect(spendingByCategory([])).toEqual([])
  })
})
