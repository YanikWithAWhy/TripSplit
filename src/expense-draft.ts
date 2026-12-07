import { categoryLabel } from './categories'
import { computeShares, ExpenseError, formatCents, parseAmount } from './lib'
import type { Cents, Expense, ExpenseCategory, Member, MemberId, SplitSpec } from './lib'

/**
 * Form state for adding or editing an expense, plus the logic that turns it
 * into a valid expense. Kept free of React so it can be unit tested.
 */

export type SplitType = SplitSpec['type']

export interface ExpenseDraft {
  /** Optional: an empty description falls back to the category's name (see expenseTitle). */
  title: string
  /** Raw input, e.g. "12.50" or "12,50". */
  amount: string
  paidBy: MemberId
  /** ISO date, e.g. "2026-07-14". */
  date: string
  category: ExpenseCategory
  splitType: SplitType
  /** Who the expense is for (the form's second step). Every split type divides between them. */
  participants: MemberId[]
  /** Integer weights for a split by shares, read for the participants. 0 = no share. */
  weights: Record<MemberId, number>
  /** Raw amount inputs for an exact split, read for the participants. Empty = 0. */
  exact: Record<MemberId, string>
}

export type DraftField = 'amount' | 'title' | 'date' | 'paidBy' | 'people' | 'split'
export type DraftErrors = Partial<Record<DraftField, string>>

/**
 * The form's four steps: how much, who paid and for whom, how it's split, and
 * the details (description, category, date and receipt photo).
 */
export type ExpenseStep = 'amount' | 'people' | 'split' | 'details'
export const expenseSteps: ExpenseStep[] = ['amount', 'people', 'split', 'details']
export const stepFields: Record<ExpenseStep, DraftField[]> = {
  amount: ['amount'],
  people: ['paidBy', 'people'],
  split: ['split'],
  details: ['title', 'date'],
}

/** The name the expense is saved under: its description, or else its category ("Food & drink"). */
export function expenseTitle(draft: Pick<ExpenseDraft, 'title' | 'category'>): string {
  return draft.title.trim() || categoryLabel(draft.category)
}

/** The first step with an error, to go back to when saving fails. */
export function firstStepWithError(errors: DraftErrors): ExpenseStep | null {
  return expenseSteps.find((step) => stepFields[step].some((field) => errors[field])) ?? null
}
export type NewExpense = Omit<Expense, 'id'>
export type DraftResult = { ok: true; value: NewExpense } | { ok: false; errors: DraftErrors }

export type ExactStatus =
  | { status: 'no-total' }
  | { status: 'invalid-input' }
  /** Positive: still to assign. Negative: assigned too much. */
  | { status: 'ok'; remaining: Cents }

export const MAX_TITLE_LENGTH = 80
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

/** A blank expense. `payerId` defaults to the first person; the app passes the signed-in user. */
export function emptyDraft(members: Member[], today: string, payerId?: MemberId | null): ExpenseDraft {
  return {
    title: '',
    amount: '',
    paidBy: payerId ?? members[0]?.id ?? '',
    date: today,
    category: 'other',
    splitType: 'equal',
    participants: members.map((m) => m.id),
    weights: Object.fromEntries(members.map((m) => [m.id, 1])),
    exact: Object.fromEntries(members.map((m) => [m.id, ''])),
  }
}

export function draftFromExpense(expense: Expense, members: Member[]): ExpenseDraft {
  const draft: ExpenseDraft = {
    ...emptyDraft(members, expense.date),
    // A title that is just the category's name came from leaving the description empty.
    title: expense.title === categoryLabel(expense.category) ? '' : expense.title,
    amount: centsToInput(expense.amountCents),
    paidBy: expense.paidBy,
    category: expense.category ?? 'other',
    splitType: expense.split.type,
  }

  const { split } = expense
  const ids = members.map((m) => m.id)
  switch (split.type) {
    case 'equal':
      draft.participants = ids.filter((id) => split.memberIds.includes(id))
      break
    case 'shares':
      draft.participants = ids.filter((id) => split.shares.some((s) => s.memberId === id && s.weight > 0))
      // People left out keep 1 share, ready in case they're added back.
      for (const s of split.shares) draft.weights[s.memberId] = s.weight
      break
    case 'exact':
      draft.participants = ids.filter((id) => split.amounts.some((a) => a.memberId === id && a.cents > 0))
      for (const a of split.amounts) if (a.cents > 0) draft.exact[a.memberId] = centsToInput(a.cents)
      break
  }
  return draft
}

/** 1250 → "12.50" */
export function centsToInput(cents: Cents): string {
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`
}

/** The participants, in the group's order. */
function participantsOf(draft: ExpenseDraft, members: Member[]): Member[] {
  return members.filter((m) => draft.participants.includes(m.id))
}

function exactAmounts(draft: ExpenseDraft, members: Member[]) {
  return participantsOf(draft, members).map((member) => {
    const raw = (draft.exact[member.id] ?? '').trim()
    return { member, cents: raw === '' ? 0 : parseAmount(raw) }
  })
}

/** Turns the draft's split settings into a SplitSpec, between the participants in the group's order. */
export function buildSplit(draft: ExpenseDraft, members: Member[]): SplitSpec {
  const taking = participantsOf(draft, members)
  switch (draft.splitType) {
    case 'equal':
      return { type: 'equal', memberIds: taking.map((m) => m.id) }
    case 'shares':
      return {
        type: 'shares',
        shares: taking
          .map((m) => ({ memberId: m.id, weight: draft.weights[m.id] ?? 0 }))
          .filter((s) => s.weight > 0),
      }
    case 'exact': {
      const amounts = exactAmounts(draft, members)
      const invalid = amounts.find((a) => a.cents === null)
      if (invalid) {
        throw new ExpenseError(`Check the amount for ${invalid.member.name}.`)
      }
      return {
        type: 'exact',
        amounts: amounts.flatMap((a) => (a.cents ? [{ memberId: a.member.id, cents: a.cents }] : [])),
      }
    }
  }
}

/** Validates the whole draft. Returns either a ready-to-save expense or one error per field. */
export function validateDraft(draft: ExpenseDraft, members: Member[]): DraftResult {
  const errors: DraftErrors = {}

  const amountCents = parseAmount(draft.amount)
  if (amountCents === null) {
    errors.amount = draft.amount.trim() === '' ? 'Enter an amount.' : 'Enter an amount like 12.50.'
  } else if (amountCents === 0) {
    errors.amount = 'The amount must be greater than 0.'
  }

  const title = expenseTitle(draft)
  if (title.length > MAX_TITLE_LENGTH) {
    errors.title = `Keep it under ${MAX_TITLE_LENGTH} characters.`
  }

  if (!members.some((m) => m.id === draft.paidBy)) {
    errors.paidBy = 'Choose who paid.'
  }

  if (!ISO_DATE.test(draft.date)) {
    errors.date = 'Choose a date.'
  }

  if (participantsOf(draft, members).length === 0) {
    errors.people = 'Choose at least one person.'
  }

  let split: SplitSpec | null = null
  try {
    split = buildSplit(draft, members)
    if (errors.people) {
      // Nothing to split yet; the people step says why.
      split = null
    } else if (split.type === 'shares' && split.shares.length === 0) {
      throw new ExpenseError('Give at least one person a share.')
    }
    if (amountCents && split) {
      if (split.type === 'exact') {
        const assigned = split.amounts.reduce((sum, a) => sum + a.cents, 0)
        if (assigned < amountCents) {
          throw new ExpenseError(`${formatCents(amountCents - assigned)} still has to be assigned.`)
        }
        if (assigned > amountCents) {
          throw new ExpenseError(`That's ${formatCents(assigned - amountCents)} more than the total.`)
        }
      }
      computeShares(amountCents, split)
    }
  } catch (error) {
    if (!(error instanceof ExpenseError)) throw error
    errors.split = error.message
  }

  if (amountCents && split && Object.keys(errors).length === 0) {
    return {
      ok: true,
      value: { title, amountCents, paidBy: draft.paidBy, date: draft.date, category: draft.category, split },
    }
  }
  return { ok: false, errors }
}

/** Each member's share as the form is filled in, or null while the amount or split is incomplete. */
export function previewShares(draft: ExpenseDraft, members: Member[]): Map<MemberId, Cents> | null {
  const amountCents = parseAmount(draft.amount)
  if (!amountCents) return null
  try {
    const shares = computeShares(amountCents, buildSplit(draft, members))
    return new Map(shares.map((s) => [s.memberId, s.cents]))
  } catch {
    return null
  }
}

/** For exact splits: how much of the total is still unassigned. */
export function exactStatus(draft: ExpenseDraft, members: Member[]): ExactStatus {
  const total = parseAmount(draft.amount)
  if (!total) return { status: 'no-total' }
  const amounts = exactAmounts(draft, members)
  if (amounts.some((a) => a.cents === null)) return { status: 'invalid-input' }
  const assigned = amounts.reduce((sum, a) => sum + (a.cents ?? 0), 0)
  return { status: 'ok', remaining: total - assigned }
}
