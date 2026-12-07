import { RefreshCw, TriangleAlert } from 'lucide-react'
import { Component, type ErrorInfo, type ReactNode } from 'react'
import { buttonPrimary } from '../styles'

interface ErrorBoundaryState {
  error: Error | null
}

/**
 * Last line of defence: an unexpected error while showing a page would otherwise
 * leave the screen empty, because React then removes everything. Shows the error
 * and a reload button instead, which also helps on phones without a console.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return { error: error instanceof Error ? error : new Error(String(error)) }
  }

  override componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('Tripsplit stopped because of an error', error, info.componentStack)
  }

  override render() {
    const { error } = this.state
    if (!error) return this.props.children
    return (
      <main
        role="alert"
        className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-3 px-4 text-center"
      >
        <TriangleAlert className="size-6 text-negative" strokeWidth={1.75} aria-hidden="true" />
        <h1 className="text-2xl font-bold">Something went wrong</h1>
        <p className="text-ink-muted">Reloading the page usually helps.</p>
        <p className="max-w-full rounded-xl bg-raised px-3 py-2 font-mono text-xs break-words text-ink-muted">
          {error.message}
        </p>
        <button type="button" onClick={() => window.location.reload()} className={`mt-3 ${buttonPrimary}`}>
          <RefreshCw className="size-4" aria-hidden="true" />
          Reload
        </button>
      </main>
    )
  }
}
