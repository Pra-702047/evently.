import { useEffect, useState } from 'react'
import { CalendarDays, MapPin, Ticket } from 'lucide-react'
import { ConfirmModal } from '../components/ConfirmModal'
import { useAuth } from '../context/AuthContext'
import { api } from '../services/api'
import type { Booking } from '../types'
import { formatDateTimeLabel, formatMoney, isFutureEvent } from '../utils/format'

type BookingsPageProps = {
  refreshSignal: number
  onExplore: () => void
  onCancelled: (booking: Booking) => void
  onError: (message: string) => void
}

export function BookingsPage({
  refreshSignal,
  onExplore,
  onCancelled,
  onError,
}: BookingsPageProps) {
  const { user, openAuth } = useAuth()
  const [bookings, setBookings] = useState<Booking[]>([])
  const [loadedKey, setLoadedKey] = useState<string | null>(null)
  const [confirmTarget, setConfirmTarget] = useState<Booking | null>(null)
  const [cancelling, setCancelling] = useState(false)

  const fetchKey = user ? `${user.id}:${refreshSignal}` : null
  const loading = Boolean(fetchKey && loadedKey !== fetchKey)

  useEffect(() => {
    if (!user || !fetchKey) return
    let cancelled = false
    api
      .bookings(50, 0)
      .then((res) => {
        if (!cancelled) {
          setBookings(res.items)
          setLoadedKey(fetchKey)
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadedKey(fetchKey)
          onError(err instanceof Error ? err.message : 'Unable to load bookings')
        }
      })
    return () => {
      cancelled = true
    }
  }, [user, fetchKey, onError])

  if (!user) {
    return (
      <section className="glass rounded-3xl p-10 text-center">
        <Ticket className="mx-auto mb-3 text-accent" size={28} />
        <h1 className="display text-2xl font-semibold">Sign in to view your bookings</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Your confirmed tickets and cancellation options are tied to your account.
        </p>
        <button
          type="button"
          onClick={() => openAuth('login')}
          className="btn-primary mt-6 text-sm"
        >
          Sign in
        </button>
      </section>
    )
  }

  const handleConfirmCancel = async () => {
    if (!confirmTarget) return
    setCancelling(true)
    try {
      const updated = await api.cancel(confirmTarget.id)
      setBookings((prev) => prev.map((b) => (b.id === updated.id ? updated : b)))
      setConfirmTarget(null)
      onCancelled(updated)
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Cancellation failed')
    } finally {
      setCancelling(false)
    }
  }

  return (
    <section>
      <div className="eyebrow mb-2">Your reservations</div>
      <h1 className="display text-4xl font-semibold">
        My bookings<span className="text-accent">.</span>
      </h1>
      <p className="mt-2 text-sm text-zinc-500">
        Ticket prices are locked at booking time. Confirmed bookings can be cancelled any time
        before the event starts.
      </p>

      {loading ? (
        <div className="mt-8 space-y-3">
          {[0, 1].map((idx) => (
            <div key={idx} className="glass h-28 animate-pulse rounded-2xl" />
          ))}
        </div>
      ) : bookings.length ? (
        <div className="mt-8 space-y-4">
          {bookings.map((booking) => {
            const ev = booking.event
            const upcoming = ev ? isFutureEvent(ev.starts_at) : false
            const cancellable = booking.status === 'confirmed' && upcoming

            return (
              <article
                key={booking.id}
                className="glass flex flex-wrap items-center justify-between gap-5 rounded-2xl p-6"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                    <span>Booking #{booking.id}</span>
                    {ev && <span>· {ev.event_code}</span>}
                    <span>· Booked {formatDateTimeLabel(booking.booked_at)}</span>
                  </div>
                  <h2 className="display text-xl font-semibold">
                    {ev?.name || `Event #${booking.event_id}`}
                  </h2>
                  {ev && (
                    <div className="flex flex-wrap gap-4 text-xs text-zinc-400">
                      <span className="flex items-center gap-1.5">
                        <CalendarDays size={13} className="text-accent" />
                        {formatDateTimeLabel(ev.starts_at)}
                      </span>
                      <span className="flex items-center gap-1.5">
                        <MapPin size={13} className="text-accent" />
                        {ev.venue}
                      </span>
                    </div>
                  )}
                  <p className="pt-1 text-xs text-zinc-300">
                    {booking.tickets} {booking.tickets === 1 ? 'ticket' : 'tickets'} ×{' '}
                    {formatMoney(booking.unit_price)} ={' '}
                    <span className="font-semibold text-white">
                      {formatMoney(booking.total_price)}
                    </span>
                  </p>
                </div>

                <div className="flex flex-col items-start gap-2 sm:items-end">
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-medium ${
                        booking.status === 'confirmed'
                          ? 'bg-accent/15 text-accent'
                          : 'bg-zinc-700/40 text-zinc-400'
                      }`}
                    >
                      {booking.status}
                    </span>
                    <span className="rounded-full border border-white/10 px-3 py-1 text-[11px] text-zinc-400">
                      {booking.status === 'cancelled'
                        ? 'Seats restored'
                        : cancellable
                          ? 'Eligible for cancellation'
                          : 'Event already started'}
                    </span>
                  </div>

                  {cancellable && (
                    <button
                      type="button"
                      onClick={() => setConfirmTarget(booking)}
                      className="btn-secondary mt-1 text-xs hover:border-red-400/50 hover:text-red-200"
                    >
                      Cancel booking
                    </button>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      ) : (
        <div className="mt-8 rounded-2xl border border-dashed border-white/10 py-16 text-center">
          <Ticket className="mx-auto mb-3 text-zinc-600" size={28} />
          <p className="text-sm text-zinc-400">You have not booked any events yet.</p>
          <button type="button" onClick={onExplore} className="btn-primary mt-4 text-xs">
            Explore events
          </button>
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmTarget)}
        title="Confirm cancellation"
        description={
          confirmTarget
            ? `Cancel Booking #${confirmTarget.id} (${confirmTarget.tickets} ${
                confirmTarget.tickets === 1 ? 'ticket' : 'tickets'
              })? Released seats will immediately return to inventory.`
            : ''
        }
        confirmLabel="Yes, cancel booking"
        busy={cancelling}
        onConfirm={() => void handleConfirmCancel()}
        onClose={() => setConfirmTarget(null)}
      />
    </section>
  )
}
