import { ChevronLeft, ChevronRight, Minus, Plus, Trash2 } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { categories, categoryLabel } from '../categories'
import type { ReceiptStorage } from '../data/receipts'
import { Avatar } from './Avatar'
import { DialogHeader } from './Dialog'
import { useReceiptDraft } from '../useReceiptDraft'
import { ReceiptField } from './ReceiptField'
import { SegmentPill } from './SegmentPill'
import { FieldError } from './FieldError'
import {
  exactStatus,
  expenseSteps,
  firstStepWithError,
  MAX_TITLE_LENGTH,
  previewShares,
  stepFields,
  validateDraft,
} from '../expense-draft'
import type { DraftErrors, DraftField, ExpenseDraft, ExpenseStep, NewExpense, SplitType } from '../expense-draft'
import { formatCents, parseAmount } from '../lib'
import type { Cents, Member, MemberId } from '../lib'
import type { People } from '../people'
import { buttonGhost, buttonPrimary, buttonSecondary, iconButton, labelText, textInput } from '../styles'

const MAX_WEIGHT = 99

const splitTypes: { value: SplitType; label: string; hint: string }[] = [
  { value: 'equal', label: 'Equally', hint: 'Everyone pays the same.' },
  { value: 'shares', label: 'Shares', hint: '2 shares pay twice as much as 1 share.' },
  { value: 'exact', label: 'Exact', hint: 'Enter what each person pays.' },
]

const stepLabels: Record<ExpenseStep, string> = { amount: 'Amount', people: 'People', split: 'Split', details: 'Details' }

/** Order in which fields appear, used to focus the first one with an error. */
const fieldOrder: DraftField[] = ['amount', 'paidBy', 'people', 'split', 'title', 'date']

/** What happened to the receipt photo while saving. */
export interface ReceiptChange {
  /** New photo uploaded for this save. */
  uploaded?: string
  /** Earlier photo the expense no longer uses. */
  replaced?: string
}

interface ExpenseFormProps {
  mode: 'new' | 'edit'
  members: Member[]
  /** Shows the signed-in user as "You". */
  people?: People
  initialDraft: ExpenseDraft
  /** Where a new receipt photo goes: trip and expense (new expenses get their id up front). */
  tripId: string
  expenseId: string
  receipts: ReceiptStorage
  initialReceiptPath?: string
  onSubmit: (expense: NewExpense, receipt: ReceiptChange) => void
  onCancel: () => void
  /** Only in edit mode. */
  onDelete?: () => void
}

/**
 * Adding an expense goes in four steps: the amount, who paid and who it's for,
 * how it's split between them, then the details (an optional description, the
 * category, the date and an optional receipt photo). The step bar at the top
 * jumps between steps; going forward needs the steps before to be complete. A
 * step shows its errors once you try to leave it.
 *
 * Editing shows the same fields as one form, so a quick fix is one scroll away
 * and saving shows every error at once.
 */
export function ExpenseForm({
  mode,
  members,
  people,
  initialDraft,
  tripId,
  expenseId,
  receipts,
  initialReceiptPath,
  onSubmit,
  onCancel,
  onDelete,
}: ExpenseFormProps) {
  const baseId = useId()
  /** Adding goes step by step; editing is one form with everything on it. */
  const wizard = mode === 'new'
  const [draft, setDraft] = useState(initialDraft)
  const [step, setStep] = useState<ExpenseStep>('amount')
  /** Steps whose errors are shown: once you tried to leave them, or to save. */
  const [revealed, setRevealed] = useState<ExpenseStep[]>([])
  /** Which way the last step change went, for the slide. Null until the first change. */
  const [direction, setDirection] = useState<'forward' | 'back' | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const receipt = useReceiptDraft(initialReceiptPath)
  const [uploading, setUploading] = useState(false)
  /** Field (or the whole step) to focus once it's on screen. */
  const pendingFocus = useRef<DraftField | 'step' | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  /** Set when the form closes, so an upload that finishes afterwards doesn't save anything. */
  const closedRef = useRef(false)
  useEffect(() => {
    closedRef.current = false
    return () => {
      closedRef.current = true
    }
  }, [])

  const result = validateDraft(draft, members)
  const allErrors: DraftErrors = result.ok ? {} : result.errors
  const errors: DraftErrors = Object.fromEntries(
    Object.entries(allErrors).filter(([field]) => revealed.some((s) => stepFields[s].includes(field as DraftField))),
  )
  const shares = previewShares(draft, members)
  // Same people, but named for display ("You"). Validation keeps the real names.
  const shown = people ? members.map((m) => ({ ...m, name: people.name(m.id) })) : members
  const participants = shown.filter((m) => draft.participants.includes(m.id))
  const stepIndex = expenseSteps.indexOf(step)
  const hasErrors = (s: ExpenseStep) => stepFields[s].some((field) => allErrors[field])

  const fieldId = (field: string) => `${baseId}-${field}`
  const errorId = (field: DraftField) => (errors[field] ? `${baseId}-${field}-error` : undefined)
  const update = (patch: Partial<ExpenseDraft>) => setDraft((d) => ({ ...d, ...patch }))

  // After a step change: back to the top, and the cursor where it's needed.
  // On the one-page form: scroll to the field instead.
  useEffect(() => {
    const target = pendingFocus.current
    if (!target) return
    pendingFocus.current = null
    const element = document.getElementById(fieldId(target === 'step' ? `step-${step}` : target))
    if (wizard) scrollRef.current?.scrollTo({ top: 0 })
    element?.focus({ preventScroll: true })
    if (!wizard) {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      element?.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' })
    }
  })

  const show = (target: ExpenseStep) => {
    if (target === step) return
    setDirection(expenseSteps.indexOf(target) > stepIndex ? 'forward' : 'back')
    setStep(target)
  }

  /** Shows a step's errors and puts the cursor in its first wrong field. */
  const revealErrors = (s: ExpenseStep) => {
    setRevealed((r) => (r.includes(s) ? r : [...r, s]))
    pendingFocus.current = fieldOrder.find((f) => stepFields[s].includes(f) && allErrors[f]) ?? 'step'
    show(s)
  }

  const goTo = (target: ExpenseStep) => {
    const blocking = expenseSteps.slice(0, expenseSteps.indexOf(target)).find(hasErrors)
    if (blocking && expenseSteps.indexOf(target) > stepIndex) {
      revealErrors(blocking)
      return
    }
    pendingFocus.current = 'step'
    show(target)
  }

  const save = async () => {
    if (uploading || receipt.preparing) return
    if (!result.ok) {
      if (wizard) {
        const first = firstStepWithError(result.errors)
        if (first) revealErrors(first)
      } else {
        // One form: every error at once, the cursor in the first one.
        // A new array each time, so trying again still re-renders and focuses.
        setRevealed([...expenseSteps])
        pendingFocus.current = fieldOrder.find((f) => result.errors[f]) ?? null
      }
      return
    }

    const photo = receipt.value
    let uploaded: string | undefined
    if (photo.kind === 'new') {
      setUploading(true)
      receipt.setError(undefined)
      try {
        uploaded = await receipts.upload(tripId, expenseId, photo.image)
      } catch (error) {
        setUploading(false)
        receipt.setError(error instanceof Error ? error.message : "Couldn't upload the photo.")
        pendingFocus.current = 'step'
        show('details')
        return
      }
      if (closedRef.current) {
        // Closed while uploading: nothing gets saved, so the photo isn't needed.
        void receipts.remove([uploaded]).catch(() => undefined)
        return
      }
    }

    const receiptPath = uploaded ?? (photo.kind === 'saved' ? photo.path : undefined)
    const replaced = initialReceiptPath && initialReceiptPath !== receiptPath ? initialReceiptPath : undefined
    onSubmit({ ...result.value, ...(receiptPath ? { receiptPath } : {}) }, { uploaded, replaced })
  }

  /** Enter (or the main button): next step while adding, otherwise save. */
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (wizard && step !== 'details') goTo(expenseSteps[stepIndex + 1])
    else void save()
  }

  const next = !wizard || step === 'details' ? null : expenseSteps[stepIndex + 1]
  const splitHint = splitTypes.find((t) => t.value === draft.splitType)?.hint
  const amountCents = parseAmount(draft.amount)
  const payer = shown.find((m) => m.id === draft.paidBy)
  const allIn = participants.length === members.length
  const toggleParticipant = (id: MemberId) =>
    update({
      participants: members
        .map((m) => m.id)
        .filter((m) => (m === id ? !draft.participants.includes(id) : draft.participants.includes(m))),
    })

  return (
    <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
      <DialogHeader title={mode === 'new' ? 'Add expense' : 'Edit expense'} onClose={onCancel} />

      {wizard && (
        <nav aria-label="Steps" className="px-5 pt-2 sm:px-6">
          <ol className="grid grid-cols-4 gap-2">
            {expenseSteps.map((s, index) => {
              const current = s === step
              const failing = revealed.includes(s) && hasErrors(s)
              return (
                <li key={s}>
                  <button
                    type="button"
                    onClick={() => goTo(s)}
                    aria-current={current ? 'step' : undefined}
                    className="flex h-11 w-full flex-col justify-center gap-1.5 rounded-lg text-left"
                  >
                    <span className="h-1 w-full overflow-hidden rounded-full bg-raised">
                      <span
                        className={`block h-full rounded-full transition-[width,background-color] duration-300 ease-out-soft ${
                          failing ? 'bg-negative' : 'bg-primary'
                        } ${index <= stepIndex ? 'w-full' : 'w-0'}`}
                      />
                    </span>
                    <span
                      className={`text-xs font-semibold transition-colors duration-200 ${
                        failing ? 'text-negative' : current ? 'text-ink' : 'text-ink-muted'
                      }`}
                    >
                      {index + 1}. {stepLabels[s]}
                    </span>
                  </button>
                </li>
              )
            })}
          </ol>
        </nav>
      )}

      <div
        ref={scrollRef}
        className={`relative flex min-h-[min(29rem,58dvh)] flex-1 flex-col overflow-x-hidden overflow-y-auto sm:min-h-[26rem] ${
          wizard ? '' : 'divide-y divide-line'
        }`}
      >
        {/* Just the amount, large and in the middle, like on a payment screen. */}
        <StepPanel
          id={fieldId('step-amount')}
          label="Amount"
          current={!wizard || step === 'amount'}
          direction={wizard ? direction : null}
          className={
            wizard
              ? 'flex flex-1 flex-col items-center justify-center pb-10 text-center'
              : 'flex flex-col items-center pt-6 text-center'
          }
        >
          <label htmlFor={fieldId('amount')} className={labelText}>
            {wizard ? 'How much?' : 'Amount'}
          </label>
          <div className="mt-5 flex max-w-full items-baseline justify-center gap-1.5 border-b-2 border-line px-3 pb-2 transition-colors duration-150 focus-within:border-primary has-aria-invalid:border-negative">
            <span className="text-4xl font-bold text-ink-muted sm:text-5xl" aria-hidden="true">
              €
            </span>
            <input
              id={fieldId('amount')}
              // Straight to typing when adding; editing often changes something else.
              data-autofocus={wizard ? true : undefined}
              inputMode="decimal"
              autoComplete="off"
              enterKeyHint={wizard ? 'next' : 'done'}
              placeholder="0.00"
              value={draft.amount}
              onChange={(e) => update({ amount: e.target.value })}
              aria-invalid={errors.amount ? true : undefined}
              aria-describedby={errorId('amount')}
              // Grows with what's typed (digits are all 1ch wide with tabular-nums), so it stays centered.
              style={{ width: `${Math.max(4, draft.amount.length) + 0.5}ch` }}
              className={`h-20 max-w-full min-w-0 bg-transparent text-center font-extrabold tracking-[-0.02em] tabular-nums outline-none placeholder:text-ink-subtle ${
                // Smaller once it gets long, so even 12,345.67 fits on a phone.
                draft.amount.length > 7 ? 'text-5xl sm:text-6xl' : 'text-6xl sm:text-7xl'
              }`}
            />
          </div>
          <FieldError id={errorId('amount')} message={errors.amount} />
        </StepPanel>

        <StepPanel
          id={fieldId('step-people')}
          label="People"
          current={!wizard || step === 'people'}
          direction={wizard ? direction : null}
        >
          <fieldset id={fieldId('paidBy')} tabIndex={-1} aria-describedby={errorId('paidBy')} className="outline-none">
            <legend className={labelText}>Paid by</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {shown.map((m) => (
                <Chip
                  key={m.id}
                  name={fieldId('paid-by')}
                  checked={draft.paidBy === m.id}
                  onChange={() => update({ paidBy: m.id })}
                >
                  {m.name}
                </Chip>
              ))}
            </div>
            <FieldError id={errorId('paidBy')} message={errors.paidBy} />
          </fieldset>

          <fieldset id={fieldId('people')} tabIndex={-1} aria-describedby={errorId('people')} className="outline-none">
            <legend className={labelText}>For whom</legend>
            <div className="mt-1 flex items-center justify-between gap-3 text-sm text-ink-muted">
              <span aria-live="polite">
                {participants.length} of {members.length} {members.length === 1 ? 'person' : 'people'}
              </span>
              <button
                type="button"
                onClick={() => update({ participants: allIn ? [] : members.map((m) => m.id) })}
                className="-mr-2 h-11 rounded-full px-2 font-semibold text-primary transition-colors duration-150 hover:bg-primary-soft"
              >
                {allIn ? 'Clear' : 'Select all'}
              </button>
            </div>
            <ul className={`mt-1 ${rowList}`}>
              {shown.map((m) => {
                const checked = draft.participants.includes(m.id)
                return (
                  <li key={m.id}>
                    <label className="flex min-h-14 cursor-pointer items-center gap-3 px-4">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleParticipant(m.id)}
                        className="size-5 shrink-0 cursor-pointer accent-primary"
                      />
                      <span className={`transition-opacity duration-150 ${checked ? '' : 'opacity-50'}`}>
                        <Avatar name={m.name} size="sm" />
                      </span>
                      <span className={`flex-1 font-medium ${checked ? '' : 'text-ink-muted'}`}>{m.name}</span>
                    </label>
                  </li>
                )
              })}
            </ul>
            <FieldError id={errorId('people')} message={errors.people} />
          </fieldset>
        </StepPanel>

        <StepPanel
          id={fieldId('step-split')}
          label="Split"
          current={!wizard || step === 'split'}
          direction={wizard ? direction : null}
        >
          {/* A reminder of the earlier steps; on the one-page form they're right above. */}
          {wizard && (
            <div className="rounded-2xl bg-raised/60 p-4">
              <p className="text-2xl font-extrabold tracking-[-0.02em]">
                {amountCents ? formatCents(amountCents) : '–'}
              </p>
              <p className="mt-1 text-sm text-ink-muted">
                {[
                  draft.title.trim() || null,
                  payer ? `paid by ${payer.name}` : null,
                  `for ${participants.length} ${participants.length === 1 ? 'person' : 'people'}`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
          )}

          <fieldset id={fieldId('split')} tabIndex={-1} aria-describedby={errorId('split')} className="outline-none">
            <legend className={labelText}>Split</legend>
            <div className="relative mt-2 grid grid-cols-3 gap-1 rounded-full border border-line bg-raised p-1">
              <SegmentPill index={splitTypes.findIndex((t) => t.value === draft.splitType)} count={splitTypes.length} />
              {splitTypes.map((t) => {
                const selected = draft.splitType === t.value
                return (
                  <label key={t.value} className="relative cursor-pointer">
                    <input
                      type="radio"
                      name={fieldId('split-type')}
                      checked={selected}
                      onChange={() => update({ splitType: t.value })}
                      className="peer sr-only"
                    />
                    <span
                      className={`flex h-11 items-center justify-center rounded-full text-sm font-semibold transition-colors duration-300 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary ${
                        selected ? 'text-primary' : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      {t.label}
                    </span>
                  </label>
                )
              })}
            </div>
            <p className="mt-2 text-sm text-ink-muted">{splitHint}</p>

            <div key={draft.splitType} className="mt-3 animate-enter">
              {draft.splitType === 'equal' && <EqualRows members={participants} shares={shares} />}
              {draft.splitType === 'shares' && (
                <ShareRows
                  members={participants}
                  weights={draft.weights}
                  shares={shares}
                  onChange={(weights) => update({ weights })}
                />
              )}
              {draft.splitType === 'exact' && (
                <ExactRows
                  baseId={baseId}
                  members={participants}
                  draft={draft}
                  onChange={(exact) => update({ exact })}
                />
              )}
            </div>
            <FieldError id={errorId('split')} message={errors.split} />
          </fieldset>
        </StepPanel>

        <StepPanel
          id={fieldId('step-details')}
          label="Details"
          current={!wizard || step === 'details'}
          direction={wizard ? direction : null}
        >
          <div>
            <label htmlFor={fieldId('title')} className={labelText}>
              Description
            </label>
            <input
              id={fieldId('title')}
              type="text"
              autoComplete="off"
              enterKeyHint="done"
              maxLength={MAX_TITLE_LENGTH}
              placeholder="e.g. Dinner, taxi, museum tickets"
              value={draft.title}
              onChange={(e) => update({ title: e.target.value })}
              aria-invalid={errors.title ? true : undefined}
              aria-describedby={errors.title ? errorId('title') : fieldId('title-hint')}
              className={`mt-2 ${textInput}`}
            />
            {errors.title ? (
              <FieldError id={errorId('title')} message={errors.title} />
            ) : (
              <p id={fieldId('title-hint')} className="mt-2 text-sm text-ink-muted">
                Optional. Left empty, it's called “{categoryLabel(draft.category)}”.
              </p>
            )}
          </div>

          <fieldset>
            <legend className={labelText}>Category</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {categories.map(({ value, label, icon: Icon }) => (
                <Chip
                  key={value}
                  name={fieldId('category')}
                  checked={draft.category === value}
                  onChange={() => update({ category: value })}
                >
                  <Icon className="size-4" strokeWidth={1.75} aria-hidden="true" />
                  {label}
                </Chip>
              ))}
            </div>
          </fieldset>

          <div>
            <label htmlFor={fieldId('date')} className={labelText}>
              Date
            </label>
            <input
              id={fieldId('date')}
              type="date"
              value={draft.date}
              onChange={(e) => update({ date: e.target.value })}
              aria-invalid={errors.date ? true : undefined}
              aria-describedby={errorId('date')}
              className={`mt-2 ${textInput}`}
            />
            <FieldError id={errorId('date')} message={errors.date} />
          </div>

          <ReceiptField id={fieldId('receipt')} receipts={receipts} draft={receipt} disabled={uploading} />
        </StepPanel>
      </div>

      <div className="flex items-center gap-2 border-t border-line px-5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-6">
        {wizard && stepIndex > 0 ? (
          <button type="button" onClick={() => goTo(expenseSteps[stepIndex - 1])} className={`-ml-2 ${buttonGhost}`}>
            <ChevronLeft className="size-4" aria-hidden="true" />
            Back
          </button>
        ) : onDelete ? (
          confirmingDelete ? (
            <button type="button" onClick={onDelete} className={buttonSecondary}>
              <Trash2 className="size-4" aria-hidden="true" />
              Confirm delete
            </button>
          ) : (
            <button type="button" onClick={() => setConfirmingDelete(true)} className={`-ml-2 ${buttonGhost}`}>
              <Trash2 className="size-4" aria-hidden="true" />
              Delete
            </button>
          )
        ) : (
          <div className="hidden sm:block">
            <button type="button" onClick={onCancel} className={buttonSecondary}>
              Cancel
            </button>
          </div>
        )}
        <div className="ml-auto flex gap-2">
          {next ? (
            <button type="submit" className={buttonPrimary}>
              Next
              <ChevronRight className="size-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={uploading || receipt.preparing}
              className={`${buttonPrimary} disabled:cursor-wait disabled:opacity-60`}
            >
              {uploading ? 'Uploading photo…' : mode === 'new' ? 'Add expense' : 'Save'}
            </button>
          )}
        </div>
      </div>
    </form>
  )
}

interface StepPanelProps {
  id: string
  label: string
  current: boolean
  direction: 'forward' | 'back' | null
  /** Layout of the content; by default fields stacked with space between. */
  className?: string
  children: ReactNode
}

/**
 * One step. All of them stay mounted (hidden when not current), so nothing typed
 * gets lost; the one coming in slides from the side you're heading to.
 */
function StepPanel({ id, label, current, direction, className = 'space-y-7', children }: StepPanelProps) {
  const slide = direction === 'forward' ? 'animate-step-forward' : direction === 'back' ? 'animate-step-back' : ''
  return (
    <section
      id={id}
      tabIndex={-1}
      aria-label={label}
      hidden={!current}
      className={`px-5 py-5 outline-none sm:px-6 ${className} ${slide}`}
    >
      {children}
    </section>
  )
}

interface ChipProps {
  name: string
  checked: boolean
  onChange: () => void
  children: ReactNode
}

/** Radio button that looks like a pill. Selected: light blue, otherwise outlined. */
function Chip({ name, checked, onChange, children }: ChipProps) {
  return (
    <label className="cursor-pointer">
      <input type="radio" name={name} checked={checked} onChange={onChange} className="peer sr-only" />
      <span
        className={`inline-flex h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors duration-150 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary ${
          checked ? 'border-primary bg-primary-soft text-primary' : 'border-line bg-surface text-ink-muted hover:border-line-strong hover:text-ink'
        }`}
      >
        {children}
      </span>
    </label>
  )
}

const rowList = 'divide-y divide-line rounded-2xl border border-line'

function ShareAmount({ cents }: { cents: Cents | undefined }) {
  return (
    <span className={`text-sm tabular-nums ${cents === undefined ? 'text-ink-subtle' : 'text-ink-muted'}`}>
      {cents === undefined ? '–' : formatCents(cents)}
    </span>
  )
}

interface EqualRowsProps {
  members: Member[]
  shares: Map<MemberId, Cents> | null
}

/** The people chosen in step 2, each with their part of the amount. */
function EqualRows({ members, shares }: EqualRowsProps) {
  return (
    <ul className={rowList}>
      {members.map((m) => (
        <li key={m.id} className="flex min-h-14 items-center gap-3 px-4">
          <Avatar name={m.name} size="sm" />
          <span className="flex-1 font-medium">{m.name}</span>
          <ShareAmount cents={shares?.get(m.id)} />
        </li>
      ))}
    </ul>
  )
}

interface ShareRowsProps {
  members: Member[]
  weights: Record<MemberId, number>
  shares: Map<MemberId, Cents> | null
  onChange: (weights: Record<MemberId, number>) => void
}

function ShareRows({ members, weights, shares, onChange }: ShareRowsProps) {
  const set = (id: MemberId, weight: number) =>
    onChange({ ...weights, [id]: Math.min(MAX_WEIGHT, Math.max(0, weight)) })

  return (
    <ul className={rowList}>
      {members.map((m) => {
        const weight = weights[m.id] ?? 0
        return (
          <li key={m.id} className="flex min-h-14 items-center gap-3 py-1.5 pr-2 pl-4">
            <div className="min-w-0 flex-1">
              <p className={`font-medium ${weight > 0 ? '' : 'text-ink-muted'}`}>{m.name}</p>
              <ShareAmount cents={weight > 0 ? shares?.get(m.id) : undefined} />
            </div>
            <button
              type="button"
              onClick={() => set(m.id, weight - 1)}
              disabled={weight === 0}
              aria-label={`Fewer shares for ${m.name}`}
              className={iconButton}
            >
              <Minus className="size-4" aria-hidden="true" />
            </button>
            <output aria-label={`Shares for ${m.name}`} className="w-6 text-center font-semibold tabular-nums">
              {weight}
            </output>
            <button
              type="button"
              onClick={() => set(m.id, weight + 1)}
              disabled={weight >= MAX_WEIGHT}
              aria-label={`More shares for ${m.name}`}
              className={iconButton}
            >
              <Plus className="size-4" aria-hidden="true" />
            </button>
          </li>
        )
      })}
    </ul>
  )
}

interface ExactRowsProps {
  baseId: string
  members: Member[]
  draft: ExpenseDraft
  onChange: (exact: Record<MemberId, string>) => void
}

function ExactRows({ baseId, members, draft, onChange }: ExactRowsProps) {
  const status = exactStatus(draft, members)

  let statusLabel = 'Enter the amount first'
  let statusValue: string | null = null
  if (status.status === 'invalid-input') {
    statusLabel = 'Check the amounts above'
  } else if (status.status === 'ok') {
    statusLabel = status.remaining === 0 ? 'Adds up' : status.remaining > 0 ? 'Left to assign' : 'Too much assigned'
    statusValue = formatCents(Math.abs(status.remaining))
  }

  return (
    <>
      <ul className={rowList}>
        {members.map((m) => {
          const inputId = `${baseId}-exact-${m.id}`
          return (
            <li key={m.id} className="flex min-h-14 items-center gap-3 py-1.5 pr-2 pl-4">
              <label htmlFor={inputId} className="flex-1 font-medium">
                {m.name}
              </label>
              <div className="flex h-11 w-32 items-center gap-1 rounded-xl border border-line bg-surface px-3 transition-colors duration-150 focus-within:border-primary">
                <span className="text-ink-muted" aria-hidden="true">
                  €
                </span>
                <input
                  id={inputId}
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0.00"
                  value={draft.exact[m.id] ?? ''}
                  onChange={(e) => onChange({ ...draft.exact, [m.id]: e.target.value })}
                  className="w-full min-w-0 bg-transparent text-right text-base tabular-nums outline-none placeholder:text-ink-subtle"
                />
              </div>
            </li>
          )
        })}
      </ul>
      <p className="mt-3 flex items-center justify-between px-1 text-sm" aria-live="polite">
        <span className="text-ink-muted">{statusLabel}</span>
        {statusValue && <span className="font-semibold tabular-nums">{statusValue}</span>}
      </p>
    </>
  )
}
