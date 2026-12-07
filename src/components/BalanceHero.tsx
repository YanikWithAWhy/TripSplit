import { ChevronRight, CircleCheck, RotateCcw } from 'lucide-react'
import { formatCents, formatSignedCents } from '../lib'
import type { Cents, MemberId, Transfer } from '../lib'
import type { People } from '../people'
import { stagger } from '../motion'
import { buttonGhost, buttonPrimary, buttonSecondary, labelText } from '../styles'
import { AnimatedAmount } from './AnimatedAmount'
import { Avatar } from './Avatar'

/** More of your own payments than this, and the rest is in the sheet. */
const ROWS_MAX = 4

interface BalanceHeroProps {
  /** Your balance in this trip, or null without one (browser-only mode, or not linked yet). */
  myBalance: Cents | null
  meId: MemberId | null
  /** What everyone together still gets back, for when there is no own balance. */
  leftToSettle: Cents
  transfers: Transfer[]
  people: People
  /** Opens the payments and everyone's balances. */
  onOpen: () => void
  /** Opens one of your payments, ready to settle. */
  onSettle: (transfer: Transfer) => void
  /** Shown once everything is settled, when there are repayments you may undo. */
  onUndo?: () => void
}

/**
 * Where you stand in this trip: your balance, then each of your open payments
 * (tap one to settle it), and the way to everyone's balances.
 */
export function BalanceHero({ myBalance, meId, leftToSettle, transfers, people, onOpen, onSettle, onUndo }: BalanceHeroProps) {
  const mine = meId ? transfers.filter((t) => t.from === meId || t.to === meId) : []
  const label =
    myBalance === null ? 'Left to settle' : myBalance > 0 ? 'You get back' : myBalance < 0 ? 'You owe' : 'Your balance'
  const tone = myBalance === null ? '' : myBalance > 0 ? 'text-primary' : myBalance < 0 ? 'text-negative' : ''
  const detail =
    transfers.length === 0
      ? 'Everyone is settled up'
      : myBalance === 0
        ? "You're even. The others still settle among themselves."
        : `${transfers.length} ${transfers.length === 1 ? 'payment' : 'payments'} to even out`

  return (
    <section aria-label="Your balance" aria-live="polite" className="flex w-full flex-col rounded-3xl bg-surface p-5 shadow-card sm:p-6">
      <p className={labelText}>{label}</p>
      <p className={`mt-2 text-4xl font-extrabold tracking-[-0.03em] break-words ${tone}`}>
        {myBalance === null ? (
          <AnimatedAmount cents={leftToSettle} from={0} durationMs={900} format={formatCents} />
        ) : myBalance === 0 ? (
          'Settled up'
        ) : (
          <AnimatedAmount cents={myBalance} from={0} durationMs={900} format={formatSignedCents} />
        )}
      </p>

      {mine.length > 0 ? (
        <ul className="-mx-2 mt-3">
          {mine.slice(0, ROWS_MAX).map((t, index) => {
            const incoming = t.to === meId
            const other = incoming ? t.from : t.to
            const name = people.name(other)
            const amount = formatCents(t.cents)
            return (
              <li key={`${t.from}-${t.to}`} className="animate-enter" style={stagger(index, 200)}>
                <button
                  type="button"
                  onClick={() => onSettle(t)}
                  aria-label={`${incoming ? `${name} owes you` : `You owe ${name}`} ${amount}: settle up`}
                  className="flex min-h-12 w-full items-center gap-3 rounded-2xl px-2 py-1.5 text-left transition-colors duration-150 hover:bg-raised/60 active:bg-raised"
                >
                  <Avatar name={people.realName(other)} size="sm" />
                  <span className="min-w-0 flex-1 truncate font-semibold">{name}</span>
                  <span className="shrink-0 text-right">
                    <span className={`block font-bold tabular-nums ${incoming ? 'text-primary' : 'text-negative'}`}>{amount}</span>
                    <span className="block text-xs text-ink-muted">{incoming ? 'owes you' : 'you owe'}</span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-ink-muted" aria-hidden="true" />
                </button>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="mt-3 flex items-center gap-2 text-sm text-ink-muted">
          {transfers.length === 0 && <CircleCheck className="size-5 shrink-0 text-primary" strokeWidth={2} aria-hidden="true" />}
          {detail}
        </p>
      )}

      {/* Pinned to the bottom, so it lines up with the card next to it on larger screens. */}
      {transfers.length > 0 ? (
        <div className="mt-auto pt-5">
          <button
            type="button"
            onClick={onOpen}
            className={`w-full ${mine.length > 0 ? buttonSecondary : buttonPrimary}`}
          >
            {mine.length > 0 ? (
              // Your own payments are listed above; this is the whole picture.
              <span>{mine.length > ROWS_MAX ? 'All payments and balances' : 'All balances'}</span>
            ) : (
              <span className="flex items-center gap-2">
                Settle up
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-on-primary/20 px-1.5 text-xs tabular-nums">
                  {transfers.length}
                  <span className="sr-only"> {transfers.length === 1 ? 'open payment' : 'open payments'}</span>
                </span>
              </span>
            )}
            <ChevronRight className="size-4" strokeWidth={2.5} aria-hidden="true" />
          </button>
        </div>
      ) : (
        onUndo && (
          <div className="mt-auto pt-5">
            <button type="button" onClick={onUndo} className={`-ml-2 ${buttonGhost}`}>
              <RotateCcw className="size-4" aria-hidden="true" />
              Undo repayments
            </button>
          </div>
        )
      )}
    </section>
  )
}
