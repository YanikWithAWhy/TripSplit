import { X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode, type RefObject, type TransitionEvent } from 'react'
import { iconButton } from '../styles'

/** Matches the close transition of .app-dialog in index.css, plus a little slack. */
const EXIT_FALLBACK_MS = 400

/** Pulled down this far (px), or let go this fast (px/ms), a sheet closes. Otherwise it springs back. */
const CLOSE_DISTANCE = 120
const CLOSE_VELOCITY = 0.6
/** Below Tailwind's sm breakpoint dialogs are bottom sheets. */
const PHONE_QUERY = '(max-width: 639.98px)'
/** Touches that start here never move the sheet: text fields, and controls that drag themselves. */
const NO_SWIPE = 'input, textarea, select, [contenteditable], [data-no-swipe]'

interface DialogProps {
  open: boolean
  onClose: () => void
  /** Accessible name, e.g. "Add expense". */
  label: string
  children: ReactNode
}

/**
 * Modal built on the native <dialog> element, which handles focus trapping,
 * Escape and the inert background. Bottom sheet on phones (with a grab handle,
 * pull it down to close), centered on larger screens. Slides in when opening and
 * fades out when closing (see .app-dialog in index.css).
 * The element marked with data-autofocus gets focus when it opens.
 * Give the scrolling part of the content `relative`: otherwise visually hidden
 * inputs (sr-only radios, file inputs) hang off the dialog itself, make it taller
 * than it looks, and focusing one scrolls the whole sheet (and its handle) away.
 */
export function Dialog({ open, onClose, label, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  // The content shown while open. Kept after closing, so it fades out instead of vanishing.
  const [kept, setKept] = useState<ReactNode>(open ? children : null)
  const [closing, setClosing] = useState(false)
  const [wasOpen, setWasOpen] = useState(open)

  // Adjusting state while rendering, when the props change (React's recommended pattern).
  if (open !== wasOpen) {
    setWasOpen(open)
    setClosing(!open)
  }
  if (open && children !== kept) setKept(children)

  useSwipeToClose(ref, onClose)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      // A sheet that was swiped away last time still sits below the screen.
      dialog.style.removeProperty('translate')
      dialog.style.removeProperty('transition')
      dialog.showModal()
      dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  // Fallback in case no transitionend arrives (e.g. reduced motion or an older browser).
  useEffect(() => {
    if (!closing) return
    const timer = window.setTimeout(() => {
      setClosing(false)
      setKept(null)
    }, EXIT_FALLBACK_MS)
    return () => window.clearTimeout(timer)
  }, [closing])

  const finishClosing = (event: TransitionEvent<HTMLDialogElement>) => {
    if (event.target !== event.currentTarget || event.propertyName !== 'opacity' || open) return
    setClosing(false)
    setKept(null)
  }

  return (
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClose={onClose}
      onTransitionEnd={finishClosing}
      className="app-dialog m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-hidden rounded-t-3xl bg-surface p-0 text-ink shadow-lift open:flex open:flex-col sm:m-auto sm:max-h-[88dvh] sm:max-w-lg sm:rounded-3xl"
    >
      <div aria-hidden="true" className="flex shrink-0 justify-center pt-2 sm:hidden">
        <span className="h-1 w-10 rounded-full bg-line-strong" />
      </div>
      {open ? children : closing ? kept : null}
    </dialog>
  )
}

/** Title row with a close button, for the top of a dialog. */
export function DialogHeader({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line py-2 pr-3 pl-5 sm:pl-6">
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      <button type="button" onClick={onClose} aria-label="Close" className={iconButton}>
        <X className="size-5" aria-hidden="true" />
      </button>
    </div>
  )
}

/** The element that scrolls the touched content, if any (inside the dialog). */
function scrollerOf(target: Element, dialog: HTMLElement): Element | null {
  for (let el: Element | null = target; el && el !== dialog; el = el.parentElement) {
    const { overflowY } = getComputedStyle(el)
    if ((overflowY === 'auto' || overflowY === 'scroll') && el.scrollHeight > el.clientHeight) return el
  }
  return null
}

interface SwipeGesture {
  x: number
  y: number
  scroller: Element | null
  dragging: boolean
  /** How far the sheet is pulled down. */
  pulled: number
  lastY: number
  lastTime: number
  /** Downward speed at the last move, px/ms. */
  velocity: number
}

/**
 * Pull a bottom sheet down to close it, like a native one (phones only). The
 * gesture starts on the handle or the header, or anywhere in the content while
 * it is scrolled to the top, as long as the finger goes mostly down; going up
 * scrolls the content as usual. Touch events rather than pointer events: the
 * browser would otherwise take the gesture over for scrolling and cancel it.
 */
function useSwipeToClose(ref: RefObject<HTMLDialogElement | null>, onClose: () => void) {
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  })

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    const phone = window.matchMedia(PHONE_QUERY)
    let gesture: SwipeGesture | null = null
    let settleTimer = 0

    const onStart = (event: TouchEvent) => {
      gesture = null
      const target = event.target instanceof Element ? event.target : null
      if (!phone.matches || !dialog.open || event.touches.length !== 1 || !target || target.closest(NO_SWIPE)) return
      const touch = event.touches[0]
      gesture = {
        x: touch.clientX,
        y: touch.clientY,
        scroller: scrollerOf(target, dialog),
        dragging: false,
        pulled: 0,
        lastY: touch.clientY,
        lastTime: event.timeStamp,
        velocity: 0,
      }
    }

    const onMove = (event: TouchEvent) => {
      if (!gesture || event.touches.length !== 1) return
      const touch = event.touches[0]
      if (!gesture.dragging) {
        const dx = touch.clientX - gesture.x
        const dy = touch.clientY - gesture.y
        if (Math.hypot(dx, dy) < 10) return
        const atTop = !gesture.scroller || gesture.scroller.scrollTop <= 0
        if (dy <= 0 || Math.abs(dx) > dy || !atTop) {
          gesture = null
          return
        }
        gesture.dragging = true
        // Count from here, so the sheet doesn't jump by the 10 px it took to decide.
        gesture.y = touch.clientY
        window.clearTimeout(settleTimer)
        dialog.style.transition = 'none'
      }
      event.preventDefault()
      const elapsed = event.timeStamp - gesture.lastTime
      if (elapsed > 0) gesture.velocity = (touch.clientY - gesture.lastY) / elapsed
      gesture.lastY = touch.clientY
      gesture.lastTime = event.timeStamp
      gesture.pulled = Math.max(0, touch.clientY - gesture.y)
      dialog.style.translate = `0 ${gesture.pulled}px`
    }

    const onEnd = () => {
      const done = gesture
      gesture = null
      if (!done?.dragging) return
      if (done.pulled > CLOSE_DISTANCE || (done.velocity > CLOSE_VELOCITY && done.pulled > 24)) {
        // Off the bottom edge, while the dialog's own closing fades it out.
        dialog.style.transition =
          'translate 260ms var(--ease-out-soft), opacity 220ms ease-out, display 260ms allow-discrete, overlay 260ms allow-discrete'
        dialog.style.translate = '0 100%'
        onCloseRef.current()
      } else {
        dialog.style.transition = 'translate 320ms var(--ease-spring)'
        dialog.style.removeProperty('translate')
        // Back to the transitions from index.css for opening and closing.
        settleTimer = window.setTimeout(() => dialog.style.removeProperty('transition'), 340)
      }
    }

    // Interrupted (e.g. by the system): spring back rather than close.
    const onCancel = () => {
      if (gesture) gesture.pulled = gesture.velocity = 0
      onEnd()
    }

    dialog.addEventListener('touchstart', onStart, { passive: true })
    dialog.addEventListener('touchmove', onMove, { passive: false })
    dialog.addEventListener('touchend', onEnd)
    dialog.addEventListener('touchcancel', onCancel)
    return () => {
      window.clearTimeout(settleTimer)
      dialog.removeEventListener('touchstart', onStart)
      dialog.removeEventListener('touchmove', onMove)
      dialog.removeEventListener('touchend', onEnd)
      dialog.removeEventListener('touchcancel', onCancel)
    }
  }, [ref])
}
