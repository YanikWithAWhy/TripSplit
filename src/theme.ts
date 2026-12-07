import { useSyncExternalStore } from 'react'

/**
 * Light or dark design. "system" (the default) follows the setting of the phone or computer,
 * also when it changes while the app is open. The choice is remembered in this browser.
 * The tokens for both themes are in index.css, keyed off <html data-theme>. A small script in
 * index.html sets that attribute before the first paint (so there is no light flash), this
 * module keeps it up to date afterwards.
 */

export type ThemeChoice = 'system' | 'light' | 'dark'
export type Theme = 'light' | 'dark'

/** Keep in sync with the script in index.html. */
export const THEME_STORAGE_KEY = 'tripsplit.theme'
export const THEME_CHOICES: readonly ThemeChoice[] = ['system', 'light', 'dark']

/** Browser bar color on phones: the page background (--color-canvas) of each theme. */
export const THEME_BAR_COLORS: Record<Theme, string> = { light: '#f3f8fb', dark: '#121212' }

/** Anything that isn't a valid stored choice (nothing, old values) means "system". */
export function parseThemeChoice(value: string | null | undefined): ThemeChoice {
  return value === 'light' || value === 'dark' ? value : 'system'
}

export function resolveTheme(choice: ThemeChoice, systemPrefersDark: boolean): Theme {
  if (choice !== 'system') return choice
  return systemPrefersDark ? 'dark' : 'light'
}

const inBrowser = typeof window !== 'undefined'
const darkQuery = inBrowser && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null

function readStored(): ThemeChoice {
  try {
    return parseThemeChoice(localStorage.getItem(THEME_STORAGE_KEY))
  } catch {
    return 'system'
  }
}

let choice: ThemeChoice = inBrowser ? readStored() : 'system'
const listeners = new Set<() => void>()

function apply() {
  if (!inBrowser) return
  const theme = resolveTheme(choice, darkQuery?.matches ?? false)
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_BAR_COLORS[theme])
}

function update(next: ThemeChoice) {
  choice = next
  apply()
  listeners.forEach((listener) => listener())
}

if (inBrowser) {
  apply()
  darkQuery?.addEventListener('change', () => {
    if (choice === 'system') apply()
  })
  // Another tab changed it: follow along.
  window.addEventListener('storage', (event) => {
    if (event.key === THEME_STORAGE_KEY) update(parseThemeChoice(event.newValue))
  })
}

export function setThemeChoice(next: ThemeChoice) {
  update(next)
  try {
    if (next === 'system') localStorage.removeItem(THEME_STORAGE_KEY)
    else localStorage.setItem(THEME_STORAGE_KEY, next)
  } catch {
    // Private mode: the choice just won't survive a reload.
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useThemeChoice(): ThemeChoice {
  return useSyncExternalStore(subscribe, () => choice)
}
