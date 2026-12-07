import { describe, expect, it } from 'vitest'
import { activityFeed, friendsOverview, localDay } from './overview'
import { demoTrip, type Trip } from './trips'

const anna = 'user-anna'

/** The example trip, with Anna linked to an account. */
function lakeGarda(): Trip {
  const trip = demoTrip('garda', '2026-07-01T10:00:00.000Z')
  return { ...trip, members: trip.members.map((m) => (m.id === 'anna' ? { ...m, userId: anna } : m)) }
}

function vienna(): Trip {
  return {
    id: 'vienna',
    name: 'Vienna weekend',
    currency: 'EUR',
    members: [
      { id: 'v-anna', name: 'Anna', userId: anna },
      { id: 'v-ben', name: 'ben ' },
    ],
    expenses: [
      {
        id: 'v1',
        title: 'Opera tickets',
        amountCents: 12000,
        paidBy: 'v-ben',
        date: '2026-03-07',
        split: { type: 'equal', memberIds: ['v-anna', 'v-ben'] },
      },
      {
        id: 'v2',
        title: 'Deleted taxi',
        amountCents: 3000,
        paidBy: 'v-anna',
        date: '2026-03-08',
        split: { type: 'equal', memberIds: ['v-anna', 'v-ben'] },
        deletedAt: '2026-03-09T08:00:00.000Z',
      },
    ],
    settlements: [{ id: 's1', from: 'v-anna', to: 'v-ben', amountCents: 2000, date: '2026-03-08T18:30:00' }],
    createdAt: '2026-03-01T10:00:00.000Z',
  }
}

describe('localDay', () => {
  it('keeps plain days and turns timestamps into the local day', () => {
    expect(localDay('2026-07-14')).toBe('2026-07-14')
    expect(localDay('2026-03-08T18:30:00')).toBe('2026-03-08')
  })
})

describe('activityFeed', () => {
  it('lists expenses and repayments of all trips, newest day first, without deleted ones', () => {
    const feed = activityFeed([vienna(), lakeGarda()], anna)
    expect(feed.map((item) => [item.day, item.kind, item.tripName])).toEqual([
      ['2026-07-14', 'expense', 'Lake Garda 2026'],
      ['2026-07-13', 'expense', 'Lake Garda 2026'],
      ['2026-07-12', 'expense', 'Lake Garda 2026'],
      ['2026-07-11', 'expense', 'Lake Garda 2026'],
      ['2026-03-08', 'settlement', 'Vienna weekend'],
      ['2026-03-07', 'expense', 'Vienna weekend'],
    ])
  })

  it('names the signed-in user "You"', () => {
    const [latest] = activityFeed([lakeGarda()], anna).slice(-1)
    expect(latest.kind === 'expense' && latest.people.name(latest.expense.paidBy)).toBe('You')
  })

  it('stops at the limit', () => {
    expect(activityFeed([lakeGarda()], anna, 2)).toHaveLength(2)
  })
})

describe('friendsOverview', () => {
  it('shows what everyone pays you to settle up, per the suggested payments', () => {
    const friends = friendsOverview([lakeGarda()], anna)
    expect(friends.map((f) => [f.name, f.withYou])).toEqual([
      ['David', 27180],
      ['Ben', 15133],
      ['Clara', 7003],
    ])
  })

  it('merges people across trips by name when they have no account', () => {
    const friends = friendsOverview([vienna(), lakeGarda()], anna)
    const ben = friends.find((f) => f.name === 'Ben')
    // Lake Garda: Ben pays Anna €151.33. Vienna: Anna still pays Ben €60 − €20 = €40.
    expect(ben?.trips.map((t) => [t.tripName, t.withYou])).toEqual([
      ['Lake Garda 2026', 15133],
      ['Vienna weekend', -4000],
    ])
    expect(ben?.withYou).toBe(11133)
    expect(friends).toHaveLength(3)
  })

  it('lists everyone with their own balance without an account', () => {
    const friends = friendsOverview([lakeGarda()], null)
    expect(friends.map((f) => [f.name, f.withYou, f.balance])).toEqual([
      ['Anna', null, 49316],
      ['David', null, -27180],
      ['Ben', null, -15133],
      ['Clara', null, -7003],
    ])
  })
})
