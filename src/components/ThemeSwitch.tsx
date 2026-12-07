import { Monitor, Moon, Sun, type LucideIcon } from 'lucide-react'
import { useId } from 'react'
import { labelText } from '../styles'
import { Card } from './Card'
import { setThemeChoice, THEME_CHOICES, useThemeChoice, type ThemeChoice } from '../theme'
import { SegmentPill } from './SegmentPill'

const options: Record<ThemeChoice, { label: string; icon: LucideIcon }> = {
  system: { label: 'System', icon: Monitor },
  light: { label: 'Light', icon: Sun },
  dark: { label: 'Dark', icon: Moon },
}

/** The theme setting with a short explanation, for the account and settings pages. */
export function AppearanceCard() {
  return (
    <Card title="Appearance">
      <p className="mb-4 text-sm text-ink-muted">
        System follows the light or dark setting of your device. Saved on this device.
      </p>
      <ThemeSwitch />
    </Card>
  )
}

/** System / Light / Dark as a segmented control. Applies and saves right away, on this device. */
export function ThemeSwitch() {
  const choice = useThemeChoice()
  const name = useId()

  return (
    <fieldset>
      <legend className={labelText}>Theme</legend>
      <div className="relative mt-2 grid grid-cols-3 gap-1 rounded-full border border-line bg-raised p-1">
        <SegmentPill index={THEME_CHOICES.indexOf(choice)} count={THEME_CHOICES.length} />
        {THEME_CHOICES.map((value) => {
          const { label, icon: Icon } = options[value]
          const selected = value === choice
          return (
            <label key={value} className="relative cursor-pointer">
              <input
                type="radio"
                name={name}
                checked={selected}
                onChange={() => setThemeChoice(value)}
                className="peer sr-only"
              />
              <span
                className={`flex h-11 items-center justify-center gap-2 rounded-full text-sm font-semibold transition-colors duration-300 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary ${
                  selected ? 'text-primary' : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                {label}
              </span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
