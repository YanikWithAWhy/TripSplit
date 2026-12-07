import { describe, expect, it } from 'vitest'
import html from '../index.html?raw'
import { parseThemeChoice, resolveTheme, THEME_BAR_COLORS, THEME_STORAGE_KEY } from './theme'

describe('parseThemeChoice', () => {
  it('keeps light and dark', () => {
    expect(parseThemeChoice('light')).toBe('light')
    expect(parseThemeChoice('dark')).toBe('dark')
  })

  it('falls back to system for anything else', () => {
    expect(parseThemeChoice(null)).toBe('system')
    expect(parseThemeChoice(undefined)).toBe('system')
    expect(parseThemeChoice('')).toBe('system')
    expect(parseThemeChoice('DARK')).toBe('system')
    expect(parseThemeChoice('system')).toBe('system')
  })
})

describe('resolveTheme', () => {
  it('follows the device for system', () => {
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
  })

  it('ignores the device for a fixed choice', () => {
    expect(resolveTheme('light', true)).toBe('light')
    expect(resolveTheme('dark', false)).toBe('dark')
  })
})

describe('index.html', () => {
  it('reads the same storage key before the first paint', () => {
    expect(html).toContain(`'${THEME_STORAGE_KEY}'`)
  })

  it('uses the same browser bar colors as src/theme.ts', () => {
    expect(html).toContain(`dark ? '${THEME_BAR_COLORS.dark}' : '${THEME_BAR_COLORS.light}'`)
  })
})
