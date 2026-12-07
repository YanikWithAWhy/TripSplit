const sizes = {
  sm: 'size-8 text-xs',
  md: 'size-9 text-sm',
  lg: 'size-16 text-2xl',
}

const bubble = 'grid shrink-0 place-items-center rounded-full bg-primary-soft font-bold text-primary'

/** Round initial. Decorative: the name is always shown as text next to it. */
export function Avatar({ name, size = 'md' }: { name: string; size?: keyof typeof sizes }) {
  return (
    <span aria-hidden="true" className={`${bubble} ${sizes[size]}`}>
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  )
}

interface AvatarStackProps {
  names: string[]
  max?: number
  /** The ring between the initials, in the color of what they sit on. */
  ring?: 'ring-canvas' | 'ring-surface'
}

/** Overlapping initials, with "+N" when there are more than `max` people. */
export function AvatarStack({ names, max = 4, ring = 'ring-canvas' }: AvatarStackProps) {
  const shown = names.length > max ? names.slice(0, max - 1) : names
  const hidden = names.length - shown.length
  return (
    <span aria-hidden="true" className="flex shrink-0 -space-x-2">
      {shown.map((name, index) => (
        <span key={`${name}-${index}`} className={`rounded-full ring-2 ${ring}`}>
          <Avatar name={name} size="sm" />
        </span>
      ))}
      {hidden > 0 && (
        <span className={`rounded-full ring-2 ${ring}`}>
          <span className={`${bubble} ${sizes.sm}`}>+{hidden}</span>
        </span>
      )}
    </span>
  )
}
