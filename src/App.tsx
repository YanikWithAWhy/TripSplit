import type { SupabaseClient } from '@supabase/supabase-js'
import { ChevronRight } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { BottomNav, TopNav } from './components/AppNav'
import { AvatarStack } from './components/Avatar'
import { Dialog, DialogHeader } from './components/Dialog'
import { Header } from './components/Header'
import { PartyLayer } from './components/PartyLayer'
import { AccountMenu, LoadErrorView, LoadingView, SyncErrorBanner } from './components/StatusViews'
import { TripForm } from './components/TripForm'
import type { TripBackend } from './data/backend'
import { createLocalBackend } from './data/local-backend'
import { markPasswordRecovery, setLinkError, setNotice, useAuthFlow } from './data/auth-flow'
import { createSocialApi, SocialContext, useSocial, type IncomingInvitation } from './data/social'
import { createSupabaseBackend } from './data/supabase-backend'
import { supabase } from './data/supabase-client'
import { useProfile } from './data/useProfile'
import { useSession } from './data/useSession'
import { useLiveUpdates } from './data/useLiveUpdates'
import { useTripStore } from './data/useTripStore'
import { AccountPage } from './pages/AccountPage'
import { ActivityPage } from './pages/ActivityPage'
import { CompleteAccountPage } from './pages/CompleteAccountPage'
import { FriendsPage } from './pages/FriendsPage'
import { SetNewPasswordPage } from './pages/SetNewPasswordPage'
import { SettingsPage } from './pages/SettingsPage'
import { SignInPage } from './pages/SignInPage'
import { TripListPage } from './pages/TripListPage'
import { TripPage } from './pages/TripPage'
import { homeHref, navigate, navKeyFor, tripHref, useRoute, type Route } from './router'
import { buttonSecondary } from './styles'
import { applyTripDraft, demoTrip, draftInvites, remapIds, type Me, type Trip, type TripDraft } from './trips'
import { newId } from './ids'

const localBackend = createLocalBackend()

/**
 * With a Supabase project in .env.local: sign-in, data in the account.
 * Without: everything stays in this browser, like before.
 */
export default function App() {
  return (
    <>
      {supabase ? (
        <AccountApp client={supabase} />
      ) : (
        <TripApp
          backend={localBackend}
          me={null}
          headerRight={<span className="text-xs text-ink-subtle">Saved in this browser</span>}
          settingsPage={<SettingsPage />}
        />
      )}
      <PartyLayer />
    </>
  )
}

/**
 * Signed out → sign-in page. Reset link → new password. Confirmed email without
 * username/password yet → finish the account. Otherwise → the trips.
 */
function AccountApp({ client }: { client: SupabaseClient }) {
  const session = useSession(client)
  const { recovering, linkError, notice } = useAuthFlow()
  const profile = useProfile(client, session?.user.id)
  const backend = useMemo(() => createSupabaseBackend(client), [client])
  const social = useMemo(() => createSocialApi(client), [client])
  const signOut = () => {
    void client.auth.signOut()
    navigate(homeHref)
  }

  let content: ReactNode
  if (session === undefined) {
    content = <LoadingView />
  } else if (session === null) {
    content = (
      <SignInPage
        client={client}
        linkError={linkError}
        notice={notice}
        onDismissLinkError={() => {
          setLinkError(null)
          setNotice(null)
        }}
      />
    )
  } else if (recovering) {
    content = (
      <SetNewPasswordPage client={client} email={session.user.email ?? ''} onDone={() => markPasswordRecovery(false)} />
    )
  } else if (profile.state.status === 'loading') {
    content = <LoadingView />
  } else if (profile.state.status === 'failed') {
    content = <LoadErrorView title="Couldn't load your account" message={profile.state.message} onRetry={profile.retry} />
  } else {
    const hasPassword = session.user.user_metadata?.has_password === true
    const { profile: saved } = profile.state
    if (!saved || !hasPassword) {
      content = (
        <CompleteAccountPage
          client={client}
          userId={session.user.id}
          email={session.user.email ?? ''}
          profile={saved}
          hasPassword={hasPassword}
          onProfileSaved={profile.setProfile}
        />
      )
    } else {
      return (
        <SocialContext.Provider value={social}>
          <TripApp
            key={session.user.id}
            backend={backend}
            me={{ userId: session.user.id, name: saved.username }}
            headerRight={<AccountMenu label={`@${saved.username}`} onSignOut={signOut} />}
            settingsPage={
              <AccountPage
                client={client}
                email={session.user.email ?? ''}
                username={saved.username}
                onUsernameChanged={(username) => profile.setProfile({ username })}
                onDeleted={() => {
                  setNotice('Your account has been deleted.')
                  navigate(homeHref)
                }}
                onSignOut={signOut}
              />
            }
          />
        </SocialContext.Provider>
      )
    }
  }

  return (
    <>
      <Header />
      {content}
    </>
  )
}

interface TripAppProps {
  backend: TripBackend
  /** The signed-in user, or null in browser-only mode. */
  me: Me | null
  headerRight: ReactNode
  /** The account page, or without an account the settings of this browser. */
  settingsPage: ReactNode
}

const pageTitles: Record<Exclude<Route['name'], 'trip'>, string> = {
  trips: 'Tripsplit',
  activity: 'Activity · Tripsplit',
  friends: 'Friends · Tripsplit',
  account: 'Settings · Tripsplit',
}

const newestFirst = (trips: Trip[]) => [...trips].sort((a, b) => b.createdAt.localeCompare(a.createdAt))

function TripApp({ backend, me, headerRight, settingsPage }: TripAppProps) {
  const route = useRoute()
  const { trips, loadState, syncError, dispatch, reload, refresh } = useTripStore(backend)
  const [creatingTrip, setCreatingTrip] = useState(false)
  /** "Add expense" from outside a trip: first choose the trip. */
  const [pickingTrip, setPickingTrip] = useState(false)
  /** The + in the tab bar: the trip whose "Add expense" form should open, counted up per tap. */
  const [addRequest, setAddRequest] = useState<{ tripId: string; count: number } | null>(null)
  const social = useSocial()
  const [invitations, setInvitations] = useState<IncomingInvitation[]>([])

  const loadInvitations = useCallback(() => {
    social?.myInvitations().then(setInvitations, () => {
      // Keep the last known invitations when offline.
    })
  }, [social])

  /** Picks up changes made by others or outside the store. */
  const syncFromServer = useCallback(() => {
    void refresh()
    loadInvitations()
  }, [refresh, loadInvitations])

  useEffect(() => {
    loadInvitations()
  }, [loadInvitations])

  // Someone else changed something in one of the trips: reload in the background.
  useLiveUpdates(social, syncFromServer)

  // Coming back to the app (other tab, phone unlocked): show what friends changed meanwhile.
  useEffect(() => {
    if (!social) return
    const onVisible = () => {
      if (document.visibilityState === 'visible') syncFromServer()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [social, syncFromServer])

  const respondToInvitation = async (invitation: IncomingInvitation, accept: boolean) => {
    if (!social) return
    const tripId = await social.respond(invitation.id, accept)
    setInvitations((list) => list.filter((i) => i.id !== invitation.id))
    if (accept) {
      await refresh()
      navigate(tripHref(tripId))
    }
  }

  const trip = route.name === 'trip' ? trips.find((t) => t.id === route.tripId) : undefined
  // Leaving the trip drops the request, so coming back later doesn't open the form again.
  if (addRequest && !(route.name === 'trip' && route.tripId === addRequest.tripId)) setAddRequest(null)
  const title = trip
    ? `${trip.name} · Tripsplit`
    : route.name === 'account' && me
      ? 'Account · Tripsplit'
      : pageTitles[route.name === 'trip' ? 'trips' : route.name]

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [route])

  useEffect(() => {
    document.title = title
  }, [title])

  const now = () => new Date().toISOString()

  const createTrip = (draft: TripDraft) => {
    const draftTrip = applyTripDraft(draft, null, { id: newId(), now: now() })
    // The database sets the owner itself; this keeps the screen right until the next reload.
    const created = me ? { ...draftTrip, createdBy: me.userId } : draftTrip
    const invites = draftInvites(draft)
    dispatch({ type: 'createTrip', trip: created, invites })
    setCreatingTrip(false)
    navigate(tripHref(created.id))
    if (invites.length > 0) syncFromServer()
  }

  // Only offered without accounts: a real account has no use for made-up people.
  const addDemoTrip = () =>
    dispatch({ type: 'createTrip', trip: remapIds(demoTrip('', now()), newId) })

  const requestAdd = (tripId: string) => setAddRequest((r) => ({ tripId, count: (r?.count ?? 0) + 1 }))
  const addExpenseTo = (tripId: string) => {
    navigate(tripHref(tripId))
    requestAdd(tripId)
  }

  /** The + in the tab bar: straight into the open trip, otherwise pick one first. */
  const addExpense = () => {
    if (trip) requestAdd(trip.id)
    else if (trips.length === 0) setCreatingTrip(true)
    else if (trips.length === 1) addExpenseTo(trips[0].id)
    else setPickingTrip(true)
  }

  let content: ReactNode
  if (route.name === 'account') {
    content = settingsPage
  } else if (loadState === 'failed' && trips.length === 0) {
    content = <LoadErrorView message={syncError ?? 'Unknown error.'} onRetry={() => void reload()} />
  } else if (loadState === 'loading' && trips.length === 0) {
    content = <LoadingView label="Loading trips…" />
  } else if (route.name === 'trips') {
    content = (
      <TripListPage
        trips={trips}
        userId={me?.userId ?? null}
        invitations={invitations}
        onRespond={respondToInvitation}
        onNewTrip={() => setCreatingTrip(true)}
        onAddDemo={me ? undefined : addDemoTrip}
      />
    )
  } else if (route.name === 'activity') {
    content = <ActivityPage trips={trips} userId={me?.userId ?? null} />
  } else if (route.name === 'friends') {
    content = <FriendsPage trips={trips} userId={me?.userId ?? null} />
  } else if (trip) {
    content = (
      <TripPage
        key={trip.id}
        trip={trip}
        dispatch={dispatch}
        me={me}
        onRemoteChange={syncFromServer}
        receipts={backend.receipts}
        addRequest={addRequest?.tripId === trip.id ? addRequest.count : undefined}
      />
    )
  } else {
    content = <TripNotFound />
  }

  const active = navKeyFor(route)
  const signedIn = me !== null

  return (
    <>
      <Header nav={<TopNav active={active} signedIn={signedIn} />} right={headerRight} hideOnPhones={Boolean(trip)} />
      {/* Room for the tab bar on phones. */}
      <div className="pb-[calc(4rem+env(safe-area-inset-bottom))] sm:pb-0">{content}</div>
      <BottomNav active={active} signedIn={signedIn} onAdd={addExpense} />
      {syncError && loadState === 'ready' && <SyncErrorBanner message={syncError} onReload={() => void reload()} />}

      <Dialog open={creatingTrip} onClose={() => setCreatingTrip(false)} label="New trip">
        <TripForm me={me} onSubmit={createTrip} onCancel={() => setCreatingTrip(false)} />
      </Dialog>

      <Dialog open={pickingTrip} onClose={() => setPickingTrip(false)} label="Add expense to which trip?">
        <DialogHeader title="Add expense to…" onClose={() => setPickingTrip(false)} />
        <ul className="overflow-y-auto p-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] sm:p-3">
          {newestFirst(trips).map((t) => (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => {
                  setPickingTrip(false)
                  addExpenseTo(t.id)
                }}
                className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left transition-colors duration-150 hover:bg-raised/60 active:bg-raised"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{t.name}</span>
                  <span className="block text-sm text-ink-muted">
                    {t.members.length} {t.members.length === 1 ? 'person' : 'people'}
                  </span>
                </span>
                <AvatarStack names={t.members.map((m) => m.name)} />
                <ChevronRight className="size-5 shrink-0 text-ink-muted" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </Dialog>
    </>
  )
}

function TripNotFound() {
  return (
    <main className="animate-enter mx-auto flex max-w-5xl flex-col items-center gap-3 px-4 pt-24 text-center sm:px-6">
      <h1 className="text-2xl font-bold">Trip not found</h1>
      <p className="text-ink-muted">It may have been deleted, or you don't have access to it.</p>
      <a href={homeHref} className={`mt-3 ${buttonSecondary}`}>
        Back to all trips
      </a>
    </main>
  )
}
