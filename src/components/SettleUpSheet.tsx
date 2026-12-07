import { formatCents } from '../lib'
import type { Cents, Member, MemberId, Transfer } from '../lib'
import type { People } from '../people'
import { labelText } from '../styles'
import { BalanceList } from './BalanceList'
import { DialogHeader } from './Dialog'
import { SettleUpList } from './SettleUpList'

interface SettleUpSheetProps {
  transfers: Transfer[]
  members: Member[]
  balances: Map<MemberId, Cents>
  people: People
  leftToSettle: Cents
  onSettle: (transfer: Transfer) => void
  canSettle: (transfer: Transfer) => boolean
  needsLink: boolean
  onUndo?: () => void
  onClose: () => void
}

/** Dialog content: the suggested payments, then everyone's balance. */
export function SettleUpSheet({
  transfers,
  members,
  balances,
  people,
  leftToSettle,
  onSettle,
  canSettle,
  needsLink,
  onUndo,
  onClose,
}: SettleUpSheetProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <DialogHeader title="Settle up" onClose={onClose} />
      <div className="relative min-h-0 flex-1 space-y-8 overflow-y-auto px-5 py-6 sm:px-6">
        <section aria-labelledby="settle-payments">
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h3 id="settle-payments" className={labelText}>
              Payments
            </h3>
            {leftToSettle > 0 && <p className="text-sm text-ink-muted tabular-nums">{formatCents(leftToSettle)} in total</p>}
          </div>
          <SettleUpList
            transfers={transfers}
            people={people}
            onSettle={onSettle}
            canSettle={canSettle}
            needsLink={needsLink}
            onUndo={onUndo}
          />
          {transfers.length > 1 && <p className="mt-4 text-sm text-ink-muted">The fewest payments that even everyone out.</p>}
        </section>
        <section aria-labelledby="settle-everyone">
          <h3 id="settle-everyone" className={`mb-4 ${labelText}`}>
            Everyone
          </h3>
          <BalanceList members={members} balances={balances} people={people} />
        </section>
      </div>
    </div>
  )
}
