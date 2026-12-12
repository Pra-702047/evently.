import { useCallback, useEffect, useState } from 'react'
import { AuthModal } from './components/AuthModal'
import { Navbar, type AppPage } from './components/Navbar'
import { ToastBanner } from './components/ToastBanner'
import { AuthProvider, useAuth } from './context/AuthContext'
import { AdminDashboardPage } from './pages/AdminDashboardPage'
import { BookingsPage } from './pages/BookingsPage'
import { DiscoverPage } from './pages/DiscoverPage'
import { EventDetailsPage } from './pages/EventDetailsPage'
import { api } from './services/api'
import type { EventItem } from './types'

function parseHashRoute(): { page: AppPage; eventId: number | null } {
  const hash = window.location.hash.replace(/^#/, '')
  const match = hash.match(/^\/events\/(\d+)$/)
  if (match) {
    return { page: 'details', eventId: Number(match[1]) }
  }
  if (hash === '/bookings') return { page: 'bookings', eventId: null }
  if (hash === '/admin') return { page: 'admin', eventId: null }
  return { page: 'discover', eventId: null }
}

function AppShell() {
  const { user, openAuth, logout } = useAuth()
  const [route, setRoute] = useState<{ page: AppPage; eventId: number | null }>(() =>
    parseHashRoute(),
  )
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [refreshSignal, setRefreshSignal] = useState(0)
  const [bookingEventId, setBookingEventId] = useState<number | null>(null)

  useEffect(() => {
    const onHashChange = () => setRoute(parseHashRoute())
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  const navigate = useCallback((page: AppPage, eventId: number | null = null) => {
    setError('')
    if (page === 'details' && eventId !== null) {
      window.location.hash = `#/events/${eventId}`
    } else if (page === 'bookings') {
      window.location.hash = '#/bookings'
    } else if (page === 'admin') {
      window.location.hash = '#/admin'
    } else {
      window.location.hash = '#/'
    }
    setRoute({ page, eventId })
  }, [])

  const handleBook = useCallback(
    async (event: EventItem, tickets: number) => {
      if (!user) {
        openAuth('login', 'Sign in to reserve your tickets.')
        return
      }
      setError('')
      setNotice('')
      setBookingEventId(event.id)
      try {
        await api.book(event.id, tickets)
        setNotice(`${tickets} ticket${tickets > 1 ? 's' : ''} booked for ${event.name}.`)
        setRefreshSignal((n) => n + 1)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Booking failed')
      } finally {
        setBookingEventId(null)
      }
    },
    [user, openAuth],
  )

  const handleLogout = useCallback(() => {
    logout()
    navigate('discover')
    setNotice('You have signed out.')
  }, [logout, navigate])

  const handleError = useCallback((message: string) => {
    setError(message)
  }, [])

  return (
    <div className="min-h-screen bg-ink text-zinc-100">
      <Navbar
        activePage={route.page}
        onNavigate={(page) => navigate(page)}
        onLogout={handleLogout}
      />

      <main className="mx-auto max-w-7xl px-5 pb-20 pt-10 lg:px-8">
        <div className="mb-6">
          <ToastBanner
            notice={notice}
            error={error}
            onDismissNotice={() => setNotice('')}
            onDismissError={() => setError('')}
          />
        </div>

        {route.page === 'discover' && (
          <DiscoverPage
            refreshSignal={refreshSignal}
            bookingEventId={bookingEventId}
            onBook={(event, tickets) => void handleBook(event, tickets)}
            onViewDetails={(event) => navigate('details', event.id)}
            onError={handleError}
          />
        )}

        {route.page === 'details' && route.eventId !== null && (
          <EventDetailsPage
            eventId={route.eventId}
            refreshSignal={refreshSignal}
            bookingBusy={bookingEventId === route.eventId}
            onBook={(event, tickets) => void handleBook(event, tickets)}
            onBack={() => navigate('discover')}
          />
        )}

        {route.page === 'bookings' && (
          <BookingsPage
            refreshSignal={refreshSignal}
            onExplore={() => navigate('discover')}
            onCancelled={() => {
              setNotice('Booking cancelled and seats released.')
              setRefreshSignal((n) => n + 1)
            }}
            onError={handleError}
          />
        )}

        {route.page === 'admin' && (
          <AdminDashboardPage
            refreshSignal={refreshSignal}
            onEventsMutated={(message) => {
              setNotice(message)
              setRefreshSignal((n) => n + 1)
            }}
            onError={handleError}
            onReturnDiscover={() => navigate('discover')}
          />
        )}
      </main>

      <footer className="border-t border-white/5">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-7 text-xs text-zinc-600 lg:px-8">
          <span className="display text-base font-bold text-zinc-400">
            evently<span className="text-accent">.</span>
          </span>
          <span>Good things happen when you show up.</span>
          <span>© {new Date().getFullYear()} Evently</span>
        </div>
      </footer>

      <AuthModal
        onSuccess={(mode) =>
          setNotice(
            mode === 'register' ? 'Account created. Welcome to Evently!' : 'You are signed in.',
          )
        }
      />
    </div>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  )
}
