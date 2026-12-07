import { ChevronRight, Users } from 'lucide-react'
import { useMemo } from 'react'
import { Avatar } from '../components/Avatar'
import { formatCents } from '../lib'
import type { Cents } from '../lib'
import { stagger } from '../motion'
import { friendsOverview, type Friend } from '../overview'
import { tripHref } from '../router'
import type { Trip } from '../trips'

interface FriendsPageProps {
  trips: Trip[]
  /** Signed-in user's id. Without an account, everyone in the trips is listed. */
  userId: string | null
}

type Tone = 'positive' | 'negative' | 'neutral'

const toneClass: Record<Tone, string> = {
  positive: 'text-primary',
  negative: 'text-negative',
  neutral: 'text-ink-muted',
}

/** What is still open between you and them, or (without an account) their own balance. */
function describe(withYou: Cents | null, balance: Cents): { label: string; amount: string | null; tone: Tone } {
  if (withYou !== null) {
    if (withYou > 0) return { label: 'owes you', amount: formatCents(withYou), tone: 'positive' }
    if (withYou < 0) return { label: 'you owe', amount: formatCents(-withYou), tone: 'negative' }
    return { label: 'settled up', amount: null, tone: 'neutral' }
  }
  if (balance > 0) return { label: 'gets back', amount: formatCents(balance), tone: 'positive' }
  if (balance < 0) return { label: 'owes', amount: formatCents(-balance), tone: 'negative' }
  return { label: 'settled up', amount: null, tone: 'neutral' }
}

/** Everyone you share trips with, and what is still open between you, per trip. */
export function FriendsPage({ trips, userId }: FriendsPageProps) {
  const friends = useMemo(() => friendsOverview(trips, userId), [trips, userId])
  const signedIn = userId !== null

  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6 sm:pt-12">
      <div className="animate-enter">
        <h1 className="text-3xl font-extrabold tracking-[-0.02em] sm:text-4xl">Friends</h1>
        <p className="mt-2 text-ink-muted">
          {signedIn
            ? 'Everyone you share a trip with, and what is still open between you.'
            : 'Everyone in your trips, and what they get back or owe in total.'}
        </p>
      </div>

      {friends.length === 0 ? (
        <div className="mt-8 flex animate-enter flex-col items-center gap-3 rounded-3xl border border-dashed border-line-strong px-6 py-16 text-center">
          <span className="grid size-14 place-items-center rounded-2xl bg-raised text-primary">
            <Users className="size-6" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <h2 className="mt-2 text-lg font-semibold">No friends yet</h2>
          <p className="max-w-sm text-sm text-ink-muted">
            {signedIn
              ? 'Invite people to a trip by their username, and they show up here.'
              : 'Add people to a trip, and they show up here.'}
          </p>
        </div>
      ) : (
        <ul className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {friends.map((friend, index) => (
            <li key={friend.key} className="animate-enter" style={stagger(index, 60)}>
              <FriendCard friend={friend} />
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}

function FriendCard({ friend }: { friend: Friend }) {
  const overall = describe(friend.withYou, friend.balance)
  const tripCount = `${friend.trips.length} ${friend.trips.length === 1 ? 'trip' : 'trips'}`

  return (
    <section aria-label={friend.name} className="h-full rounded-3xl bg-surface p-4 shadow-card sm:p-5">
      <div className="flex items-center gap-3">
        <Avatar name={friend.name} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-semibold">{friend.name}</h2>
          <p className="truncate text-sm text-ink-muted">
            {friend.username ? `@${friend.username} · ${tripCount}` : tripCount}
          </p>
        </div>
        <div className="shrink-0 text-right">
          {overall.amount ? (
            <>
              <p className={`font-bold tabular-nums ${toneClass[overall.tone]}`}>{overall.amount}</p>
              <p className="text-xs text-ink-muted">{overall.label}</p>
            </>
          ) : (
            <p className="text-sm font-medium text-ink-muted">Settled up</p>
          )}
        </div>
      </div>

      <ul className="mt-3 border-t border-line pt-2">
        {friend.trips.map((trip) => {
          const status = describe(trip.withYou, trip.balance)
          return (
            <li key={trip.tripId}>
              <a
                href={tripHref(trip.tripId)}
                className="-mx-2 flex h-11 items-center gap-2 rounded-xl px-2 text-sm transition-colors duration-150 hover:bg-raised/60 active:bg-raised"
              >
                <span className="min-w-0 flex-1 truncate font-medium">{trip.tripName}</span>
                <span className="shrink-0 text-ink-muted tabular-nums">
                  {status.label}
                  {status.amount && <span className={`ml-1 font-semibold ${toneClass[status.tone]}`}>{status.amount}</span>}
                </span>
                <ChevronRight className="size-4 shrink-0 text-ink-muted" aria-hidden="true" />
              </a>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
