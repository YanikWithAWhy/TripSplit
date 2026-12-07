import { ChevronLeft, CircleAlert, Plus, Search, Settings2, X } from 'lucide-react'
import { createElement, useEffect, useMemo, useRef, useState } from 'react'
import { AvatarStack } from '../components/Avatar'
import { BalanceHero } from '../components/BalanceHero'
import { Dialog } from '../components/Dialog'
import { ExpenseDetails } from '../components/ExpenseDetails'
import { ExpenseForm } from '../components/ExpenseForm'
import { ExpenseList } from '../components/ExpenseList'
import { SettleUpDetails } from '../components/SettleUpDetails'
import { SettleUpSheet } from '../components/SettleUpSheet'
import { SpendingCard } from '../components/SpendingCard'
import { TripForm } from '../components/TripForm'
import { categoryIcon, categoryLabel } from '../categories'
import { draftFromExpense, emptyDraft, type NewExpense } from '../expense-draft'
import { filterExpenses } from '../expense-filter'
import { newId } from '../ids'
import { formatDateRange, formatList, todayIso } from '../format'
import { computeBalances, settleUp, totalSpent } from '../lib'
import type { Cents, Expense, ExpenseCategory, MemberId, Transfer } from '../lib'
import type { TripAction } from '../data/actions'
import type { ReceiptStorage } from '../data/receipts'
import { useSocial } from '../data/social'
import type { ReceiptChange } from '../components/ExpenseForm'
import { createPeople } from '../people'
import { stagger } from '../motion'
import { canEditExpense, canSettle, undoableSettlements } from '../permissions'
import { homeHref, navigate } from '../router'
import { spendingByCategory } from '../spending'
import { buttonGhost, buttonPrimary, buttonSecondary, iconButton, labelText, textInput } from '../styles'
import { applyTripDraft, draftInvites, findMe, type Me, type Trip, type TripDraft } from '../trips'

interface TripPageProps {
  trip: Trip
  dispatch: (action: TripAction) => void
  /** The signed-in user, or null in browser-only mode. */
  me: Me | null
  /** Reload trips after changes made outside the store (invitations, leaving). */
  onRemoteChange: () => void
  /** Receipt photos (Supabase Storage or this browser). */
  receipts: ReceiptStorage
  /** Counts the taps on the + in the tab bar for this trip: each new value opens the "Add expense" form. */
  addRequest?: number
}

/**
 * new/edit: the form. view: read-only, for expenses the user may not change.
 * New expenses get their id when the form opens, so a receipt photo can be uploaded for them.
 */
type ExpenseEditor =
  | { mode: 'new'; id: string }
  | { mode: 'edit'; expense: Expense }
  | { mode: 'view'; expense: Expense }
/** The payment being settled, with the balances from when it was picked. */
type Settling = { transfer: Transfer; balances: Map<MemberId, Cents> }

/** How long the "Settled up" state stays visible before going back to the payments. */
const SETTLED_DELAY_MS = 700
/** Height of the sticky top bar on phones (h-14), so the small title appears once the big one is under it. */
const TOP_BAR_PX = 56
/** Up to this many people the header names them all, otherwise it counts them. */
const NAMED_PEOPLE_MAX = 4

/**
 * One trip on one page: its name and people, where you stand (with the way to
 * settle up), what it cost by category, and the expenses by day. Payments and
 * everyone's balances open in a sheet.
 */
export function TripPage({ trip, dispatch, me, onRemoteChange, receipts, addRequest }: TripPageProps) {
  const social = useSocial()
  const [pageError, setPageError] = useState<string | null>(null)
  const { members } = trip
  const [expenseEditor, setExpenseEditor] = useState<ExpenseEditor | null>(null)
  const [settleOpen, setSettleOpen] = useState(false)
  const [settling, setSettling] = useState<Settling | null>(null)
  const [editingTrip, setEditingTrip] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<ExpenseCategory | null>(null)

  const meId = findMe(trip, me?.userId)
  const people = useMemo(() => createPeople(members, meId), [members, meId])

  const visible = useMemo(() => trip.expenses.filter((e) => !e.deletedAt), [trip.expenses])
  const balances = useMemo(
    () =>
      computeBalances(
        members.map((m) => m.id),
        trip.expenses,
        trip.settlements,
      ),
    [members, trip.expenses, trip.settlements],
  )
  const transfers = useMemo(() => settleUp(balances), [balances])
  const spending = useMemo(() => spendingByCategory(trip.expenses), [trip.expenses])

  const activeCategory = spending.some((c) => c.category === category) ? category : null
  const filtered = useMemo(
    () =>
      filterExpenses(visible, { category: activeCategory, query }, (id) =>
        people.isMe(id) ? [people.name(id), people.realName(id)] : [people.realName(id)],
      ),
    [visible, activeCategory, query, people],
  )
  const filtering = activeCategory !== null || query.trim() !== ''

  const total = totalSpent(trip.expenses)
  const leftToSettle = [...balances.values()].reduce((sum, c) => (c > 0 ? sum + c : sum), 0)
  const myBalance = meId ? (balances.get(meId) ?? 0) : null
  const undoable = undoableSettlements(trip, meId, me)
  /** Signed in, but not linked to any person in this trip yet. */
  const needsLink = Boolean(me && !meId)
  const dateRange = formatDateRange(visible.map((e) => e.date))
  const now = () => new Date().toISOString()
  // You first, then the others in the trip's order.
  const ordered = meId ? [...members].sort((a, b) => Number(b.id === meId) - Number(a.id === meId)) : members
  const peopleText =
    members.length <= NAMED_PEOPLE_MAX
      ? formatList(ordered.map((m) => people.name(m.id)))
      : `${members.length} people`

  // The small title in the top bar shows once the big one has scrolled away (phones only).
  const titleRef = useRef<HTMLHeadingElement>(null)
  const [titleHidden, setTitleHidden] = useState(false)
  useEffect(() => {
    const title = titleRef.current
    if (!title || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => setTitleHidden(!entry.isIntersecting), {
      rootMargin: `-${TOP_BAR_PX}px 0px 0px 0px`,
    })
    observer.observe(title)
    return () => observer.disconnect()
  }, [])

  // The + in the tab bar (adjusting state while rendering, React's recommended pattern for prop changes).
  const [handledAdd, setHandledAdd] = useState<number | undefined>(undefined)
  if (addRequest !== undefined && addRequest !== handledAdd) {
    setHandledAdd(addRequest)
    setExpenseEditor({ mode: 'new', id: newId() })
  }

  const expensesRef = useRef<HTMLElement>(null)
  const openSearch = () => {
    setSearchOpen(true)
    expensesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const closeSearch = () => {
    setSearchOpen(false)
    setQuery('')
  }
  const clearFilters = () => {
    closeSearch()
    setCategory(null)
  }

  const startNewExpense = () => setExpenseEditor({ mode: 'new', id: newId() })

  const saveExpense = (value: NewExpense, receipt: ReceiptChange) => {
    if (!expenseEditor || expenseEditor.mode === 'view') return
    const existing = expenseEditor.mode === 'edit' ? expenseEditor.expense : null
    const id = existing?.id ?? (expenseEditor.mode === 'new' ? expenseEditor.id : newId())
    // The author stays the same when editing; new expenses belong to the signed-in user.
    const createdBy = existing ? existing.createdBy : me?.userId
    dispatch({
      type: 'saveExpense',
      tripId: trip.id,
      expense: { ...value, id, ...(createdBy ? { createdBy } : {}) },
      ...(receipt.uploaded ? { uploadedReceipt: receipt.uploaded } : {}),
      ...(receipt.replaced ? { replacedReceipt: receipt.replaced } : {}),
    })
    setExpenseEditor(null)
  }

  const openExpense = (expense: Expense) =>
    setExpenseEditor(canEditExpense(expense, trip, me) ? { mode: 'edit', expense } : { mode: 'view', expense })

  const removeExpense = () => {
    if (expenseEditor?.mode !== 'edit') return
    const { id, receiptPath } = expenseEditor.expense
    dispatch({ type: 'deleteExpense', tripId: trip.id, expenseId: id, deletedAt: now(), ...(receiptPath ? { receiptPath } : {}) })
    setExpenseEditor(null)
  }

  const closeSettle = () => {
    setSettleOpen(false)
    setSettling(null)
  }

  const confirmSettle = () => {
    if (!settling) return
    const current = settling
    const { from, to, cents } = current.transfer
    dispatch({
      type: 'addSettlement',
      tripId: trip.id,
      settlement: { id: newId(), from, to, amountCents: cents, date: now() },
    })
    // Back to the payments that are left.
    window.setTimeout(() => setSettling((s) => (s === current ? null : s)), SETTLED_DELAY_MS)
  }

  const undoRepayments =
    undoable.length > 0
      ? () => dispatch({ type: 'removeSettlements', tripId: trip.id, settlementIds: undoable.map((s) => s.id) })
      : undefined

  const saveTrip = (draft: TripDraft) => {
    const { name, members: updatedMembers } = applyTripDraft(draft, trip, { id: trip.id, now: trip.createdAt })
    const invites = draftInvites(draft)
    dispatch({ type: 'updateTripDetails', tripId: trip.id, name, members: updatedMembers, invites })
    setEditingTrip(false)
    // Load the real invitations (and removed people's withdrawn ones) once saved.
    if (invites.length > 0 || trip.invitations?.length) onRemoteChange()
  }

  const deleteTrip = () => {
    navigate(homeHref)
    dispatch({ type: 'deleteTrip', tripId: trip.id })
  }

  // Only the owner deletes a trip; invited friends can leave it instead.
  const isOwner = !me || trip.createdBy === me.userId
  const leaveTrip = async () => {
    if (!social) return
    setEditingTrip(false)
    try {
      await social.leaveTrip(trip.id)
      navigate(homeHref)
      onRemoteChange()
    } catch (error) {
      setPageError(error instanceof Error ? error.message : 'Something went wrong.')
    }
  }

  return (
    <>
      <main className="mx-auto max-w-3xl px-4 pb-10 sm:px-6 sm:pb-16">
        {/* Top bar: sticky on phones (where the app header is hidden), part of the page on larger screens. */}
        <div className="sticky top-0 z-10 -mx-4 flex h-14 items-center gap-1 bg-canvas/80 px-1 backdrop-blur-md sm:static sm:mx-0 sm:h-auto sm:bg-transparent sm:px-0 sm:pt-6 sm:backdrop-blur-none">
          <a href={homeHref} className={`${buttonGhost} shrink-0 px-3 sm:-ml-3`}>
            <ChevronLeft className="size-4" aria-hidden="true" />
            All trips
          </a>
          <p
            aria-hidden="true"
            className={`min-w-0 flex-1 truncate text-center font-bold transition-opacity duration-200 sm:hidden ${
              titleHidden ? 'opacity-100' : 'opacity-0'
            }`}
          >
            {trip.name}
          </p>
          <div className="ml-auto flex shrink-0 items-center">
            <button
              type="button"
              onClick={searchOpen ? closeSearch : openSearch}
              aria-label={searchOpen ? 'Close search' : 'Search expenses'}
              aria-expanded={searchOpen}
              className={`${iconButton} ${searchOpen ? 'bg-primary-soft text-primary hover:bg-primary-soft hover:text-primary' : ''}`}
            >
              <Search className="size-5" aria-hidden="true" />
            </button>
            <button type="button" onClick={() => setEditingTrip(true)} aria-label="Trip settings" className={iconButton}>
              <Settings2 className="size-5" aria-hidden="true" />
            </button>
            <div className="ml-2 hidden sm:block">
              <button type="button" onClick={startNewExpense} className={buttonPrimary}>
                <Plus className="size-4" strokeWidth={2.5} aria-hidden="true" />
                Add expense
              </button>
            </div>
          </div>
        </div>

        <header className="mt-3 animate-enter sm:mt-6">
          <p className={labelText}>{dateRange ?? 'No expenses yet'}</p>
          <h1 ref={titleRef} className="mt-1.5 text-4xl font-extrabold tracking-[-0.03em] break-words sm:text-5xl">
            {trip.name}
          </h1>
          <button
            type="button"
            onClick={() => setEditingTrip(true)}
            className="mt-3 -ml-1.5 inline-flex h-11 max-w-full items-center gap-2.5 rounded-full pr-3 pl-1.5 text-sm font-medium text-ink-muted transition-colors duration-150 hover:bg-raised hover:text-ink"
          >
            <AvatarStack names={ordered.map((m) => m.name)} />
            <span className="truncate">{peopleText}</span>
            <span className="sr-only">, edit trip</span>
          </button>
        </header>

        {pageError && (
          <p role="alert" className="mt-4 flex animate-enter items-start gap-2 rounded-2xl border border-negative/25 bg-negative-soft p-3 text-sm font-medium text-negative">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {pageError}
          </p>
        )}

        {needsLink && (
          <div
            className="mt-4 flex animate-enter flex-wrap items-center justify-between gap-3 rounded-3xl border border-dashed border-line-strong p-4"
            style={stagger(1)}
          >
            <p className="text-sm">
              <span className="font-semibold">Which one is you?</span>{' '}
              <span className="text-ink-muted">Link yourself to a person in this trip to see your balance and settle up.</span>
            </p>
            <button type="button" onClick={() => setEditingTrip(true)} className={buttonSecondary}>
              Choose
            </button>
          </div>
        )}

        {visible.length > 0 && (
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex animate-enter" style={stagger(1)}>
              <BalanceHero
                myBalance={myBalance}
                meId={meId}
                leftToSettle={leftToSettle}
                transfers={transfers}
                people={people}
                onOpen={() => setSettleOpen(true)}
                onSettle={(transfer) => {
                  setSettling({ transfer, balances })
                  setSettleOpen(true)
                }}
                onUndo={undoRepayments}
              />
            </div>
            <div className="flex animate-enter" style={stagger(2)}>
              <SpendingCard
                total={total}
                count={visible.length}
                spending={spending}
                active={activeCategory}
                onSelect={setCategory}
              />
            </div>
          </div>
        )}

        <section ref={expensesRef} aria-labelledby="expenses-heading" className="mt-10 scroll-mt-16 sm:scroll-mt-6">
          <div className="flex min-h-11 animate-enter flex-wrap items-center justify-between gap-x-4 gap-y-2" style={stagger(3)}>
            <h2 id="expenses-heading" className="text-xl font-bold tracking-tight">
              Expenses{' '}
              <span className="font-medium text-ink-muted tabular-nums">
                {filtering ? `${filtered.length} of ${visible.length}` : visible.length}
              </span>
            </h2>
            {activeCategory && (
              <button
                type="button"
                onClick={() => setCategory(null)}
                className="inline-flex h-11 animate-enter items-center gap-1.5 rounded-full bg-primary-soft pr-3 pl-3.5 text-sm font-semibold text-primary transition-opacity duration-150 hover:opacity-80"
              >
                {createElement(categoryIcon(activeCategory), { className: 'size-4', strokeWidth: 2, 'aria-hidden': true })}
                {categoryLabel(activeCategory)}
                <X className="size-4" strokeWidth={2.5} aria-hidden="true" />
                <span className="sr-only">: show all categories</span>
              </button>
            )}
          </div>

          {searchOpen && (
            <div className="mt-3 flex animate-enter items-center gap-2">
              <label className="relative min-w-0 flex-1">
                <span className="sr-only">Search expenses</span>
                <Search
                  className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-ink-subtle"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  autoFocus
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape') closeSearch()
                  }}
                  placeholder="Title, person or category"
                  className={`${textInput} pl-11 [&::-webkit-search-cancel-button]:appearance-none`}
                />
              </label>
              <button type="button" onClick={closeSearch} aria-label="Close search" className={iconButton}>
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>
          )}

          <div className="mt-4" style={stagger(4)}>
            <ExpenseList
              expenses={filtered}
              members={members}
              people={people}
              onEdit={openExpense}
              onClearFilters={filtering ? clearFilters : undefined}
              onAdd={startNewExpense}
            />
          </div>
        </section>
      </main>

      <Dialog
        open={expenseEditor !== null}
        onClose={() => setExpenseEditor(null)}
        label={
          expenseEditor?.mode === 'edit' ? 'Edit expense' : expenseEditor?.mode === 'view' ? 'Expense' : 'Add expense'
        }
      >
        {expenseEditor?.mode === 'view' && (
          <ExpenseDetails
            expense={expenseEditor.expense}
            members={members}
            people={people}
            receipts={receipts}
            onClose={() => setExpenseEditor(null)}
          />
        )}
        {expenseEditor && expenseEditor.mode !== 'view' && (
          <ExpenseForm
            key={expenseEditor.mode === 'edit' ? expenseEditor.expense.id : expenseEditor.id}
            mode={expenseEditor.mode}
            members={members}
            people={people}
            initialDraft={
              expenseEditor.mode === 'edit'
                ? draftFromExpense(expenseEditor.expense, members)
                : emptyDraft(members, todayIso(), meId)
            }
            tripId={trip.id}
            expenseId={expenseEditor.mode === 'edit' ? expenseEditor.expense.id : expenseEditor.id}
            receipts={receipts}
            initialReceiptPath={expenseEditor.mode === 'edit' ? expenseEditor.expense.receiptPath : undefined}
            onSubmit={saveExpense}
            onCancel={() => setExpenseEditor(null)}
            onDelete={expenseEditor.mode === 'edit' ? removeExpense : undefined}
          />
        )}
      </Dialog>

      <Dialog open={settleOpen} onClose={closeSettle} label="Settle up">
        {settleOpen &&
          (settling ? (
            <SettleUpDetails
              transfer={settling.transfer}
              balances={settling.balances}
              people={people}
              onConfirm={confirmSettle}
              onClose={closeSettle}
            />
          ) : (
            <SettleUpSheet
              transfers={transfers}
              members={members}
              balances={balances}
              people={people}
              leftToSettle={leftToSettle}
              onSettle={(transfer) => setSettling({ transfer, balances })}
              canSettle={(transfer) => canSettle(transfer, meId, me)}
              needsLink={needsLink}
              onUndo={undoRepayments}
              onClose={closeSettle}
            />
          ))}
      </Dialog>

      <Dialog open={editingTrip} onClose={() => setEditingTrip(false)} label="Trip settings">
        <TripForm
          trip={trip}
          me={me}
          onSubmit={saveTrip}
          onCancel={() => setEditingTrip(false)}
          onDelete={isOwner ? deleteTrip : undefined}
          onLeave={!isOwner && social ? () => void leaveTrip() : undefined}
        />
      </Dialog>
    </>
  )
}
