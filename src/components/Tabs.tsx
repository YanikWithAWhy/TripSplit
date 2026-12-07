import { useRef, type KeyboardEvent, type ReactNode } from 'react'
import { SegmentPill } from './SegmentPill'

export interface TabOption<T extends string> {
  value: T
  label: string
  /** Small count next to the label, e.g. open payments. Hidden when 0. */
  badge?: number
  /** Read out after the badge, e.g. "open payments". */
  badgeLabel?: string
}

interface TabsProps<T extends string> {
  /** Accessible name of the tab list. */
  label: string
  tabs: TabOption<T>[]
  value: T
  onChange: (value: T) => void
  /** Prefix for the ids, the same as for the TabPanels. */
  idPrefix: string
}

const tabPanelId = (idPrefix: string, value: string) => `${idPrefix}-panel-${value}`
const tabId = (idPrefix: string, value: string) => `${idPrefix}-tab-${value}`

/** The content of one tab. Hidden panels stay mounted, so a search keeps its text. */
export function TabPanel({
  idPrefix,
  value,
  selected,
  className,
  children,
}: {
  idPrefix: string
  value: string
  selected: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <div
      role="tabpanel"
      id={tabPanelId(idPrefix, value)}
      aria-labelledby={tabId(idPrefix, value)}
      hidden={!selected}
      className={className}
    >
      {children}
    </div>
  )
}

/**
 * Segmented tab list (WAI-ARIA tabs): the selected tab sits on a sliding pill.
 * Arrow keys, Home and End move between tabs and select them.
 */
export function Tabs<T extends string>({ label, tabs, value, onChange, idPrefix }: TabsProps<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const index = Math.max(0, tabs.findIndex((tab) => tab.value === value))

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const last = tabs.length - 1
    const next =
      event.key === 'ArrowRight'
        ? index === last ? 0 : index + 1
        : event.key === 'ArrowLeft'
          ? index === 0 ? last : index - 1
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : null
    if (next === null) return
    event.preventDefault()
    onChange(tabs[next].value)
    refs.current[next]?.focus()
  }

  return (
    <div
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className="relative grid gap-1 rounded-full border border-line bg-raised p-1"
      style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
    >
      <SegmentPill index={index} count={tabs.length} />
      {tabs.map((tab, i) => {
        const selected = i === index
        return (
          <button
            key={tab.value}
            ref={(element) => {
              refs.current[i] = element
            }}
            type="button"
            role="tab"
            id={tabId(idPrefix, tab.value)}
            aria-selected={selected}
            aria-controls={tabPanelId(idPrefix, tab.value)}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.value)}
            className={`relative flex h-11 min-w-0 touch-manipulation items-center justify-center gap-1.5 rounded-full px-2 text-sm font-semibold transition-colors duration-300 ${
              selected ? 'text-primary' : 'text-ink-muted hover:text-ink'
            }`}
          >
            <span className="truncate">{tab.label}</span>
            {Boolean(tab.badge) && (
              <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-bold text-on-primary tabular-nums">
                {tab.badge}
                {tab.badgeLabel && <span className="sr-only"> {tab.badgeLabel}</span>}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
