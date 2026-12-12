import { useEffect, useState } from 'react'
import { ArrowLeft, CalendarDays, Lock, MapPin, Tag, Ticket } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { api } from '../services/api'
import type { EventItem } from '../types'
import { formatDateTimeLabel, formatMoney, isFutureEvent } from '../utils/format'

type EventDetailsPageProps = {
  eventId: number
  refreshSignal: number
  bookingBusy: boolean
  onBook: (event: EventItem, tickets: number) => void
  onBack: () => void
}

export function EventDetailsPage({
  eventId,
  refreshSignal,
  bookingBusy,
  onBook,
  onBack,
}: EventDetailsPageProps) {
  const { user, initializing, openAuth } = useAuth()
  const [event, setEvent] = useState<EventItem | null>(null)
  const [tickets, setTickets] = useState(1)
  const [loadedKey, setLoadedKey] = useState<string | null>(null)
  const [error, setError] = useState('')

  const fetchKey = user ? `${user.id}:${eventId}:${refreshSignal}` : null
  const loading = initializing || Boolean(fetchKey && loadedKey !== fetchKey)

  useEffect(() => {
    if (initializing || !user || !fetchKey) return
    let cancelled = false
    api
      .getEvent(eventId)
      .then((data) => {
        if (!cancelled) {
          setEvent(data)
          setTickets(1)
          setError('')
          setLoadedKey(fetchKey)
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load event details')
          setLoadedKey(fetchKey)
        }
      })
    return () => {
      cancelled = true
    }
  }, [initializing, user, eventId, fetchKey])

  if (!user && !initializing) {
    return (
      <section className="glass rounded-3xl p-10 text-center">
        <Lock className="mx-auto mb-3 text-accent" size={28} />
        <h1 className="display text-2xl font-semibold">Sign in to view event details</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Live seat inventory and ticket booking require an authenticated session.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <button type="button" onClick={onBack} className="btn-secondary text-xs">
            Back to events
          </button>
          <button type="button" onClick={() => openAuth('login')} className="btn-primary text-xs">
            Sign in
          </button>
        </div>
      </section>
    )
  }

  if (loading) {
    return <div className="glass h-72 animate-pulse rounded-3xl" />
  }

  if (error || !event) {
    return (
      <div className="glass rounded-3xl p-8 text-center">
        <p className="text-sm text-red-300">{error || 'Event not found.'}</p>
        <button type="button" onClick={onBack} className="btn-secondary mt-5 text-xs">
          <ArrowLeft className="mr-1.5 inline" size={14} />
          Back to events
        </button>
      </div>
    )
  }

  const upcoming = isFutureEvent(event.starts_at)
  const soldOut = event.seats_available <= 0
  const maxSelectable = Math.max(1, Math.min(10, event.seats_available))
  const chosenTickets = Math.min(tickets, maxSelectable)
  const estimatedTotal = Number(event.ticket_price) * chosenTickets

  return (
    <section className="space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="btn-secondary inline-flex items-center gap-2 text-xs"
      >
        <ArrowLeft size={14} />
        Back to events
      </button>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="glass rounded-3xl p-7 lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <span className="rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-widest text-accent">
              {event.category}
            </span>
            <span className="text-xs font-medium text-zinc-400">
              Event code: {event.event_code}
            </span>
          </div>

          <h1 className="display text-3xl font-semibold sm:text-5xl">{event.name}</h1>

          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4">
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <CalendarDays size={15} className="text-accent" />
                Date &amp; time
              </div>
              <div className="mt-2 text-sm font-medium text-white">
                {formatDateTimeLabel(event.starts_at)}
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4">
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <MapPin size={15} className="text-accent" />
                Venue
              </div>
              <div className="mt-2 text-sm font-medium text-white">{event.venue}</div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4">
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <Ticket size={15} className="text-accent" />
                Inventory
              </div>
              <div className="mt-2 text-sm font-medium text-white">
                {event.seats_available} of {event.total_seats} seats remaining
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4">
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <Tag size={15} className="text-accent" />
                Price per ticket
              </div>
              <div className="mt-2 text-sm font-medium text-white">
                {formatMoney(event.ticket_price)}
              </div>
            </div>
          </div>
        </div>

        <aside className="glass flex flex-col justify-between rounded-3xl p-7">
          <div>
            <div className="eyebrow mb-2">Reserve seats</div>
            <h2 className="display text-2xl font-semibold">Book your tickets</h2>
            <p className="mt-2 text-xs text-zinc-400">
              Your unit price is locked at booking time and seats are reserved atomically.
            </p>

            {upcoming && !soldOut ? (
              <div className="mt-6 space-y-4">
                <label className="block text-xs text-zinc-400">
                  Number of tickets
                  <select
                    aria-label="Number of tickets"
                    className="field mt-2"
                    value={chosenTickets}
                    onChange={(e) => setTickets(Number(e.target.value))}
                  >
                    {Array.from({ length: maxSelectable }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? 'ticket' : 'tickets'}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                  <div className="flex items-center justify-between text-xs text-zinc-400">
                    <span>
                      {chosenTickets} × {formatMoney(event.ticket_price)}
                    </span>
                    <span>Total</span>
                  </div>
                  <div className="display mt-1 text-2xl font-semibold text-accent">
                    {formatMoney(estimatedTotal)}
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-6 rounded-2xl border border-red-500/20 bg-red-500/10 p-4 text-xs text-red-200">
                {!upcoming
                  ? 'This event has already started. Ticket sales are closed.'
                  : 'All seats for this event are currently sold out.'}
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={!upcoming || soldOut || bookingBusy}
            onClick={() => onBook(event, chosenTickets)}
            className="btn-primary mt-6 w-full text-sm"
          >
            {!upcoming
              ? 'Event started'
              : soldOut
                ? 'Sold out'
                : bookingBusy
                  ? 'Booking...'
                  : 'Confirm booking'}
          </button>
        </aside>
      </div>
    </section>
  )
}
