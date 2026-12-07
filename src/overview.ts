import { todayIso } from './format'
import { computeBalances, settleUp } from './lib'
import type { Cents, Expense, MemberId, Settlement, Transfer } from './lib'
import { createPeople, type People } from './people'
import { findMe, type Trip } from './trips'

/**
 * Views across all trips: the activity feed and the friends list.
 * Pure functions, so they can be unit tested.
 */

interface ActivityBase {
  /** Unique across all trips, for React keys. */
  key: string
  /** Local day, "2026-07-14". */
  day: string
  tripId: string
  tripName: string
  /** Names as seen by the signed-in user ("You" for themselves). */
  people: People
}

export interface ExpenseActivity extends ActivityBase {
  kind: 'expense'
  expense: Expense
}

export interface SettlementActivity extends ActivityBase {
  kind: 'settlement'
  settlement: Settlement
}

export type ActivityItem = ExpenseActivity | SettlementActivity

/** Repayments store a timestamp, expenses a day: both become a local day. */
export function localDay(isoDateOrTimestamp: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoDateOrTimestamp)) return isoDateOrTimestamp
  const date = new Date(isoDateOrTimestamp)
  return Number.isNaN(date.getTime()) ? isoDateOrTimestamp.slice(0, 10) : todayIso(date)
}

/**
 * Expenses (not deleted) and repayments of all trips, newest day first.
 * On the same day, what was added later comes first.
 */
export function activityFeed(trips: Trip[], userId: string | null, limit = 100): ActivityItem[] {
  const items: { item: ActivityItem; order: number }[] = []
  for (const trip of trips) {
    const people = createPeople(trip.members, findMe(trip, userId))
    const base = { tripId: trip.id, tripName: trip.name, people }
    for (const expense of trip.expenses) {
      if (expense.deletedAt) continue
      items.push({
        item: { ...base, kind: 'expense', key: `${trip.id}:e:${expense.id}`, day: expense.date, expense },
        order: items.length,
      })
    }
    for (const settlement of trip.settlements) {
      items.push({
        item: {
          ...base,
          kind: 'settlement',
          key: `${trip.id}:s:${settlement.id}`,
          day: localDay(settlement.date),
          settlement,
        },
        order: items.length,
      })
    }
  }
  return items
    .sort((a, b) => b.item.day.localeCompare(a.item.day) || b.order - a.order)
    .slice(0, limit)
    .map(({ item }) => item)
}

/** One shared trip, seen from the friends list. */
export interface FriendTrip {
  tripId: string
  tripName: string
  /** Their balance in the trip: positive means they get money back. */
  balance: Cents
  /**
   * What they pay you (positive) or you pay them (negative) to settle up,
   * per the suggested payments. Null when you aren't part of the trip.
   */
  withYou: Cents | null
}

export interface Friend {
  /** The account if the person has one, otherwise their name. */
  key: string
  name: string
  username?: string
  /** Most recent trip first. */
  trips: FriendTrip[]
  /** Sum of `withYou` over the trips you share, or null if you share none as a linked person. */
  withYou: Cents | null
  /** Sum of their balances in all trips. */
  balance: Cents
}

function friendKey(member: { name: string; userId?: string }): string {
  return member.userId ? `user:${member.userId}` : `name:${member.name.trim().toLocaleLowerCase()}`
}

function transfersWith(transfers: Transfer[], meId: MemberId, otherId: MemberId): Cents {
  let cents = 0
  for (const t of transfers) {
    if (t.from === otherId && t.to === meId) cents += t.cents
    else if (t.from === meId && t.to === otherId) cents -= t.cents
  }
  return cents
}

/**
 * Everyone you share a trip with (without an account: everyone in your trips),
 * merged across trips by account, or by name for people without one.
 * People with money still open come first, then by name.
 */
export function friendsOverview(trips: Trip[], userId: string | null): Friend[] {
  const friends = new Map<string, Friend>()
  const newestFirst = [...trips].sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  for (const trip of newestFirst) {
    const meId = findMe(trip, userId)
    let balances: Map<MemberId, Cents>
    try {
      balances = computeBalances(
        trip.members.map((m) => m.id),
        trip.expenses,
        trip.settlements,
      )
    } catch {
      // Inconsistent data: the trip page shows the details.
      continue
    }
    const transfers = settleUp(balances)

    for (const member of trip.members) {
      if (member.id === meId) continue
      const key = friendKey(member)
      const friend = friends.get(key) ?? { key, name: member.name, trips: [], withYou: null, balance: 0 }
      if (!friend.username && member.username) friend.username = member.username
      const balance = balances.get(member.id) ?? 0
      const withYou = meId ? transfersWith(transfers, meId, member.id) : null
      friend.trips.push({ tripId: trip.id, tripName: trip.name, balance, withYou })
      friend.balance += balance
      if (withYou !== null) friend.withYou = (friend.withYou ?? 0) + withYou
      friends.set(key, friend)
    }
  }

  const open = (f: Friend) => Math.abs(f.withYou ?? f.balance)
  return [...friends.values()].sort((a, b) => open(b) - open(a) || a.name.localeCompare(b.name))
}

/** Your own money across all trips, for the start screen. */
export interface BalanceSummary {
  /** Your balances summed over all trips: positive means you get money back overall. */
  net: Cents
  /** What others still pay you, netted per person across trips. */
  owedToYou: Cents
  /** What you still pay others, netted per person across trips (a positive amount). */
  youOwe: Cents
  /** People with money still open between you, biggest amount first. */
  open: Friend[]
  /** Trips you're part of. */
  tripCount: number
  /** Of those, the trips where money is still open between you and someone. */
  openTripCount: number
}

/** The friends list summed up from your side: what you get back and owe in all trips. */
export function balanceSummary(trips: Trip[], userId: string): BalanceSummary {
  const friends = friendsOverview(trips, userId)
  let owedToYou = 0
  let youOwe = 0
  const openTrips = new Set<string>()
  for (const friend of friends) {
    const withYou = friend.withYou ?? 0
    if (withYou > 0) owedToYou += withYou
    else youOwe -= withYou
    for (const trip of friend.trips) if ((trip.withYou ?? 0) !== 0) openTrips.add(trip.tripId)
  }
  return {
    net: owedToYou - youOwe,
    owedToYou,
    youOwe,
    open: friends.filter((f) => (f.withYou ?? 0) !== 0),
    tripCount: trips.filter((t) => findMe(t, userId) !== null).length,
    openTripCount: openTrips.size,
  }
}
