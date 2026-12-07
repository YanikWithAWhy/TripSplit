import { Card } from '../components/Card'
import { AppearanceCard } from '../components/ThemeSwitch'

/** Without an account: the settings of this browser. With one, the account page takes this place. */
export function SettingsPage() {
  return (
    <main className="mx-auto max-w-2xl animate-enter px-4 pt-8 pb-10 sm:px-6 sm:pt-12">
      <h1 className="text-3xl font-extrabold tracking-[-0.02em] sm:text-4xl">Settings</h1>
      <p className="mt-2 text-ink-muted">You use Tripsplit without an account.</p>

      <div className="mt-8 grid grid-cols-1 gap-4">
        <AppearanceCard />
        <Card title="Your data">
          <p className="text-sm text-ink-muted">
            Trips and receipt photos are saved only in this browser, on this device. Clearing the browser's data for
            this site deletes them.
          </p>
        </Card>
      </div>
    </main>
  )
}
