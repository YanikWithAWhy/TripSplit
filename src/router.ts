import { useMemo, useSyncExternalStore } from 'react'

/**
 * Tiny hash router: "#/" is the trip list, "#/trips/<id>" a single trip,
 * "#/activity" the latest changes in all trips, "#/friends" the people you
 * share trips with, "#/account" the account settings (or, without an account,
 * the settings of this browser).
 * Hash URLs work on any static host without server configuration.
 */

export type Route =
  | { name: 'trips' }
  | { name: 'trip'; tripId: string }
  | { name: 'activity' }
  | { name: 'friends' }
  | { name: 'account' }

/** The tab of the main navigation a page belongs to: a single trip belongs to "Trips". */
export type NavKey = 'trips' | 'activity' | 'friends' | 'account'

export function navKeyFor(route: Route): NavKey {
  return route.name === 'trip' ? 'trips' : route.name
}

export const homeHref = '#/'
export const tripHref = (tripId: string) => `#/trips/${encodeURIComponent(tripId)}`
export const activityHref = '#/activity'
export const friendsHref = '#/friends'
export const accountHref = '#/account'

const fixedRoutes: [string, Route][] = [
  [activityHref, { name: 'activity' }],
  [friendsHref, { name: 'friends' }],
  [accountHref, { name: 'account' }],
]

export function parseRoute(hash: string): Route {
  const path = hash.replace(/\/$/, '')
  const fixed = fixedRoutes.find(([href]) => href === path)
  if (fixed) return fixed[1]
  const match = /^#\/trips\/([^/?#]+)\/?$/.exec(hash)
  if (match) {
    try {
      return { name: 'trip', tripId: decodeURIComponent(match[1]) }
    } catch {
      // Malformed escape sequence: fall through to the trip list.
    }
  }
  return { name: 'trips' }
}

const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  window.addEventListener('hashchange', listener)
  window.addEventListener('popstate', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('hashchange', listener)
    window.removeEventListener('popstate', listener)
  }
}

/** Changes the page in code, e.g. after creating a trip. Links can simply use href. */
export function navigate(href: string) {
  if (window.location.hash === href) return
  window.history.pushState(null, '', href)
  listeners.forEach((listener) => listener())
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash)
  return useMemo(() => parseRoute(hash), [hash])
}
