import { ChevronLeft, ChevronRight, CircleAlert, Plus, Search, Settings2, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AvatarStack } from '../components/Avatar'
import { AnimatedAmount } from '../components/AnimatedAmount'
import { BalanceList } from '../components/BalanceList'
import { Card } from '../components/Card'
import { Dialog } from '../components/Dialog'
import { ExpenseDetails } from '../components/ExpenseDetails'
import { ExpenseForm } from '../components/ExpenseForm'
import { ExpenseList } from '../components/ExpenseList'
import { SettleUpDetails } from '../components/SettleUpDetails'
import { SettleUpList } from '../components/SettleUpList'
import { TabPanel, Tabs, type TabOption } from '../components/Tabs'
import { TripForm } from '../components/TripForm'
import { categories } from '../categories'
import { draftFromExpense, emptyDraft, type NewExpense } from '../expense-draft'
import { filterExpenses } from '../expense-filter'
import { newId } from '../ids'
import { formatDateRange, formatList, todayIso } from '../format'
import { computeBalances, formatCents, formatSignedCents, settleUp, totalSpent } from '../lib'
import type { Cents, Expense, ExpenseCategory, MemberId, Transfer } from '../lib'
import type { TripAction } from '../data/actions'
import type { ReceiptStorage } from '../data/receipts'
import { useSocial } from '../data/social'
import type { ReceiptChange } from '../components/ExpenseForm'
import { createPeople } from '../people'
import { stagger } from '../motion'
import { canEditExpense, canSettle, undoableSettlements } from '../permissions'
import { homeHref, navigate } from '../router'
import { buttonGhost, buttonPrimary, buttonSecondary, iconButton, textInput } from '../styles'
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
/** The payment being settled, with the balances from when the dialog opened. */
type Settling = { transfer: Transfer; balances: Map<MemberId, Cents> }

type TripTab = 'expenses' | 'balances' | 'settle'

/** How long the "Settled up" state stays visible before the dialog closes. */
const SETTLED_DELAY_MS = 700
/** Height of the sticky top bar on phones (h-14), so the small title appears once the big one is under it. */
const TOP_BAR_PX = 56
const TABS_ID = 'trip'

const amountTone = (cents: Cents) => (cents > 0 ? 'text-primary' : cents < 0 ? 'text-negative' : '')

export function TripPage({ trip, dispatch, me, onRemoteChange, receipts, addRequest }: TripPageProps) {
  const social = useSocial()
  const [pageError, setPageError] = useState<string | null>(null)
  const { members } = trip
  const [expenseEditor, setExpenseEditor] = useState<ExpenseEditor | null>(null)
  const [settling, setSettling] = useState<Settling | null>(null)
  const [editingTrip, setEditingTrip] = useState(false)
  const [tab, setTab] = useState<TripTab>('expenses')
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

  // Category chips only for categories this trip uses, and only when there is a choice.
  const usedCategories = useMemo(
    () => categories.filter((c) => visible.some((e) => (e.category ?? 'other') === c.value)),
    [visible],
  )
  const activeCategory = usedCategories.some((c) => c.value === category) ? category : null
  const filtered = useMemo(
    () =>
      filterExpenses(visible, { category: activeCategory, query }, (id) =>
        people.isMe(id) ? [people.name(id), people.realName(id)] : [people.realName(id)],
      ),
    [visible, activeCategory, query, people],
  )
  const filtering = activeCategory !== null || query.trim() !== ''

  const total = totalSpent(trip.expenses)
  const perPerson = Math.round(total / Math.max(1, members.length))
  const leftToSettle = [...balances.values()].reduce((sum, c) => (c > 0 ? sum + c : sum), 0)
  const myBalance = meId ? (balances.get(meId) ?? 0) : null
  const undoable = undoableSettlements(trip, meId, me)
  /** Signed in, but not linked to any person in this trip yet. */
  const needsLink = Boolean(me && !meId)
  const dateRange = formatDateRange(visible.map((e) => e.date))
  const now = () => new Date().toISOString()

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

  // Switching tabs while the tab bar is stuck to the top: start the new tab at its beginning.
  const tabsAnchorRef = useRef<HTMLDivElement>(null)
  const tabsBarRef = useRef<HTMLDivElement>(null)
  const selectTab = (next: TripTab) => {
    setTab(next)
    const anchor = tabsAnchorRef.current
    const bar = tabsBarRef.current
    if (anchor && bar && anchor.getBoundingClientRect().top < bar.getBoundingClientRect().top - 1) {
      anchor.scrollIntoView({ block: 'start' })
    }
  }

  const openSearch = () => {
    setSearchOpen(true)
    selectTab('expenses')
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

  const confirmSettle = () => {
    if (!settling) return
    const current = settling
    const { from, to, cents } = current.transfer
    dispatch({
      type: 'addSettlement',
      tripId: trip.id,
      settlement: { id: newId(), from, to, amountCents: cents, date: now() },
    })
    window.setTimeout(() => setSettling((s) => (s === current ? null : s)), SETTLED_DELAY_MS)
  }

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

  const tabs: TabOption<TripTab>[] = [
    { value: 'expenses', label: 'Expenses' },
    { value: 'balances', label: 'Balances' },
    {
      value: 'settle',
      label: 'Settle up',
      badge: transfers.length,
      badgeLabel: transfers.length === 1 ? 'open payment' : 'open payments',
    },
  ]

  /** Label and amount of the balance tile and card: your own balance, or what is left without you. */
  const balanceLabel =
    myBalance === null ? 'Left to settle' : myBalance > 0 ? 'You get back' : myBalance < 0 ? 'You owe' : 'Your balance'
  const balanceAmount =
    myBalance === null ? (
      <AnimatedAmount cents={leftToSettle} format={formatCents} />
    ) : myBalance === 0 ? (
      'Settled up'
    ) : (
      <AnimatedAmount cents={myBalance} format={formatSignedCents} />
    )

  const owedBy = meId ? transfers.filter((t) => t.to === meId).map((t) => people.realName(t.from)) : []
  const owesTo = meId ? transfers.filter((t) => t.from === meId).map((t) => people.realName(t.to)) : []
  const balanceDetail =
    myBalance !== null && myBalance > 0 && owedBy.length > 0
      ? `${formatList(owedBy)} still ${owedBy.length === 1 ? 'owes' : 'owe'} you`
      : myBalance !== null && myBalance < 0 && owesTo.length > 0
        ? `You still owe ${formatList(owesTo)}`
        : transfers.length === 0
          ? 'Everyone is settled up'
          : myBalance === 0
            ? "You're even. The others still settle among themselves."
            : `${transfers.length} ${transfers.length === 1 ? 'payment' : 'payments'} to even out`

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

        <section className="mt-2 animate-enter sm:mt-4">
          <h1 ref={titleRef} className="text-3xl font-extrabold tracking-[-0.02em] break-words sm:text-4xl">
            {trip.name}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-muted">
            <button
              type="button"
              onClick={() => setEditingTrip(true)}
              className="-ml-1.5 inline-flex h-11 items-center gap-2 rounded-full pr-3 pl-1.5 font-medium transition-colors duration-150 hover:bg-raised hover:text-ink"
            >
              <AvatarStack names={members.map((m) => m.name)} />
              {members.length} {members.length === 1 ? 'person' : 'people'}
              <span className="sr-only">, edit trip</span>
            </button>
            {dateRange && <span>{dateRange}</span>}
          </div>
        </section>

        {pageError && (
          <p role="alert" className="mt-4 flex animate-enter items-start gap-2 rounded-2xl border border-negative/25 bg-negative-soft p-3 text-sm font-medium text-negative">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {pageError}
          </p>
        )}

        {needsLink && (
          <div
            className="mt-4 flex animate-enter flex-wrap items-center justify-between gap-3 rounded-2xl border border-line-strong p-4"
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

        <div ref={tabsAnchorRef} className="scroll-mt-14 sm:scroll-mt-16" />
        <div
          ref={tabsBarRef}
          className="sticky top-14 z-[9] -mx-4 mt-3 animate-enter bg-canvas/80 px-4 py-2 backdrop-blur-md sm:top-16 sm:mx-0 sm:px-0"
          style={stagger(1)}
        >
          <Tabs label="Trip" tabs={tabs} value={tab} onChange={selectTab} idPrefix={TABS_ID} />
        </div>

        <TabPanel idPrefix={TABS_ID} value="expenses" selected={tab === 'expenses'} className="mt-3">
          <section aria-label="Summary" className="grid animate-enter grid-cols-2 gap-3" style={stagger(2)}>
            <div className="rounded-3xl bg-highlight p-4 text-on-highlight shadow-primary sm:p-5">
              <p className="text-xs font-semibold tracking-[0.12em] text-on-highlight/85 uppercase">Total</p>
              <p className="mt-2 text-xl font-extrabold tracking-[-0.02em] tabular-nums min-[400px]:text-2xl sm:text-3xl">
                <AnimatedAmount cents={total} format={formatCents} />
              </p>
              <p className="mt-1 text-sm text-on-highlight/85">
                {visible.length} {visible.length === 1 ? 'expense' : 'expenses'}
                <span className="block tabular-nums">{formatCents(perPerson)} per person</span>
              </p>
            </div>
            <div aria-live="polite" className="flex">
              <button
                type="button"
                onClick={() => selectTab('balances')}
                className="flex w-full flex-col rounded-3xl bg-surface p-4 text-left shadow-card transition-[box-shadow,scale] duration-150 hover:shadow-lift active:scale-[0.98] sm:p-5"
              >
                <span className="text-xs font-semibold tracking-[0.12em] text-ink-muted uppercase">{balanceLabel}</span>
                <span
                  className={`mt-2 text-xl font-extrabold tracking-[-0.02em] tabular-nums min-[400px]:text-2xl sm:text-3xl ${
                    myBalance === null ? '' : amountTone(myBalance)
                  }`}
                >
                  {balanceAmount}
                </span>
                <span className="mt-auto flex items-center gap-0.5 pt-1 text-sm font-semibold text-primary">
                  Balances
                  <ChevronRight className="size-4" aria-hidden="true" />
                </span>
              </button>
            </div>
          </section>

          {searchOpen && (
            <div className="mt-4 flex animate-enter items-center gap-2">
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

          {usedCategories.length > 1 && (
            <div
              role="group"
              aria-label="Filter by category"
              className="-mx-4 mt-4 flex animate-enter gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0"
              style={stagger(3)}
            >
              <FilterChip pressed={activeCategory === null} onClick={() => setCategory(null)}>
                All
              </FilterChip>
              {usedCategories.map(({ value, label, icon: Icon }) => (
                <FilterChip key={value} pressed={activeCategory === value} onClick={() => setCategory(value)}>
                  <Icon className="size-4" strokeWidth={2} aria-hidden="true" />
                  {label}
                </FilterChip>
              ))}
            </div>
          )}

          <div className="mt-5" style={stagger(3)}>
            <ExpenseList
              expenses={filtered}
              members={members}
              people={people}
              onEdit={openExpense}
              onClearFilters={filtering ? clearFilters : undefined}
              onAdd={startNewExpense}
            />
          </div>
        </TabPanel>

        <TabPanel idPrefix={TABS_ID} value="balances" selected={tab === 'balances'} className="mt-3 space-y-4">
          <div aria-live="polite" className="animate-enter rounded-3xl bg-highlight p-5 text-on-highlight shadow-primary sm:p-6">
            <p className="text-xs font-semibold tracking-[0.12em] text-on-highlight/85 uppercase">{balanceLabel}</p>
            <p className="mt-2 text-4xl font-extrabold tracking-[-0.03em] tabular-nums sm:text-5xl">{balanceAmount}</p>
            <p className="mt-2 text-sm text-on-highlight/85">{balanceDetail}</p>
            {transfers.length > 0 && (
              <button
                type="button"
                onClick={() => selectTab('settle')}
                className="mt-5 inline-flex h-11 items-center gap-1.5 rounded-full bg-on-highlight pr-4 pl-5 text-sm font-bold text-highlight transition-[scale,opacity] duration-150 hover:opacity-90 active:scale-[0.97]"
              >
                Settle up
                <ChevronRight className="size-4" strokeWidth={2.5} aria-hidden="true" />
              </button>
            )}
          </div>
          <div className="animate-enter" style={stagger(1, 60)}>
            <Card title="Everyone">
              <BalanceList members={members} balances={balances} people={people} />
            </Card>
          </div>
        </TabPanel>

        <TabPanel idPrefix={TABS_ID} value="settle" selected={tab === 'settle'} className="mt-3 space-y-3">
          <div className="animate-enter">
            <Card title="Suggested payments" meta={leftToSettle > 0 ? `${formatCents(leftToSettle)} in total` : undefined}>
              <SettleUpList
                transfers={transfers}
                people={people}
                onSettle={(transfer) => setSettling({ transfer, balances })}
                canSettle={(transfer) => canSettle(transfer, meId, me)}
                needsLink={needsLink}
                onUndo={
                  undoable.length > 0
                    ? () =>
                        dispatch({
                          type: 'removeSettlements',
                          tripId: trip.id,
                          settlementIds: undoable.map((s) => s.id),
                        })
                    : undefined
                }
              />
            </Card>
          </div>
          {transfers.length > 1 && (
            <p className="px-1 text-sm text-ink-muted">The fewest payments that even everyone out.</p>
          )}
        </TabPanel>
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

      <Dialog open={settling !== null} onClose={() => setSettling(null)} label="Settle up">
        {settling && (
          <SettleUpDetails
            transfer={settling.transfer}
            balances={settling.balances}
            people={people}
            onConfirm={confirmSettle}
            onClose={() => setSettling(null)}
          />
        )}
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

function FilterChip({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`inline-flex h-11 shrink-0 touch-manipulation items-center gap-1.5 rounded-full border px-4 text-sm font-semibold transition-colors duration-150 ${
        pressed
          ? 'border-primary bg-primary-soft text-primary'
          : 'border-line bg-surface text-ink-muted hover:border-line-strong hover:text-ink'
      }`}
    >
      {children}
    </button>
  )
}
