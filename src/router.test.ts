import { describe, expect, it } from 'vitest'
import { accountHref, activityHref, friendsHref, navKeyFor, parseRoute, tripHref } from './router'

describe('parseRoute', () => {
  it('shows the trip list by default', () => {
    expect(parseRoute('')).toEqual({ name: 'trips' })
    expect(parseRoute('#/')).toEqual({ name: 'trips' })
    expect(parseRoute('#/unknown/page')).toEqual({ name: 'trips' })
  })

  it('reads the trip id', () => {
    expect(parseRoute('#/trips/abc-123')).toEqual({ name: 'trip', tripId: 'abc-123' })
    expect(parseRoute('#/trips/abc-123/')).toEqual({ name: 'trip', tripId: 'abc-123' })
  })

  it('round-trips ids with special characters', () => {
    expect(parseRoute(tripHref('a b/c'))).toEqual({ name: 'trip', tripId: 'a b/c' })
  })

  it('ignores malformed ids', () => {
    expect(parseRoute('#/trips/%E0%A4%A')).toEqual({ name: 'trips' })
  })
})

describe('tab pages', () => {
  it('reads the account settings address', () => {
    expect(parseRoute(accountHref)).toEqual({ name: 'account' })
    expect(parseRoute(`${accountHref}/`)).toEqual({ name: 'account' })
    expect(parseRoute('#/accounts')).toEqual({ name: 'trips' })
  })

  it('reads the activity and friends addresses', () => {
    expect(parseRoute(activityHref)).toEqual({ name: 'activity' })
    expect(parseRoute(`${friendsHref}/`)).toEqual({ name: 'friends' })
    expect(parseRoute('#/friends/ben')).toEqual({ name: 'trips' })
  })

  it('highlights the Trips tab on a single trip', () => {
    expect(navKeyFor(parseRoute(tripHref('t1')))).toBe('trips')
    expect(navKeyFor(parseRoute(friendsHref))).toBe('friends')
  })
})
