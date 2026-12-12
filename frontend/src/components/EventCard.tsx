import { useState } from 'react'
import { CalendarDays, MapPin, Ticket } from 'lucide-react'
import type { EventItem } from '../types'
import { formatDateLabel, formatMoney, isFutureEvent } from '../utils/format'

const GRADIENTS = [
  'bg-gradient-to-br from-fuchsia-950 via-purple-950 to-zinc-900',
  'bg-gradient-to-br from-emerald-950 via-teal-950 to-zinc-900',
  'bg-gradient-to-br from-amber-950 via-orange-950 to-zinc-900',
]

type EventCardProps = {
  event: EventItem
  index: number
  bookingBusy?: boolean
  onBook: (event: EventItem, tickets: number) => void
  onViewDetails: (event: EventItem) => void
}

export function EventCard({
  event,
  index,
  bookingBusy = false,
  onBook,
  onViewDetails,
}: EventCardProps) {
  const [tickets, setTickets] = useState(1)
  const upcoming = isFutureEvent(event.starts_at)
  const soldOut = event.seats_available <= 0
  const canBook = upcoming && !soldOut && !bookingBusy
  const maxSelectable = Math.max(1, Math.min(8, event.seats_available))

  const buttonLabel = !upcoming
    ? 'Event started'
    : soldOut
      ? 'Sold out'
      : bookingBusy
        ? 'Booking...'
        : 'Book'

  return (
    <article className="event-card glass flex flex-col overflow-hidden rounded-2xl">
      <div className={`relative flex h-40 items-end overflow-hidden p-5 ${GRADIENTS[index % 3]}`}>
        <div className="absolute -right-6 -top-10 h-40 w-40 rounded-full border-[24px] border-white/5" />
        <div className="absolute right-10 top-5 h-24 w-24 rounded-full border border-white/10" />
        <span className="relative rounded-full border border-white/20 bg-black/30 px-3 py-1 text-[10px] font-semibold uppercase tracking-[.18em]">
          {event.category}
        </span>
        <span className="absolute right-5 top-5 rounded-full bg-black/30 px-2.5 py-0.5 text-[11px] font-medium text-white/80">
          {event.event_code}
        </span>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="display text-xl font-semibold leading-snug">{event.name}</h3>
          {soldOut ? (
            <span className="shrink-0 rounded-full bg-red-500/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-red-300">
              Sold out
            </span>
          ) : event.seats_available <= 10 ? (
            <span className="shrink-0 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300">
              Low stock
            </span>
          ) : null}
        </div>

        <div className="mt-4 space-y-2 text-xs text-zinc-400">
          <div className="flex items-center gap-2">
            <CalendarDays size={14} className="shrink-0 text-accent" />
            <span>{formatDateLabel(event.starts_at)}</span>
          </div>
          <div className="flex items-center gap-2">
            <MapPin size={14} className="shrink-0 text-accent" />
            <span>{event.venue}</span>
          </div>
          <div className="flex items-center gap-2">
            <Ticket size={14} className="shrink-0 text-accent" />
            <span>
              {event.seats_available} of {event.total_seats} seats left
            </span>
          </div>
        </div>

        <div className="mt-auto pt-5">
          <div className="flex items-center justify-between border-t border-white/10 pt-4">
            <div>
              <div className="text-[10px] uppercase tracking-widest text-zinc-500">
                Ticket price
              </div>
              <div className="display text-xl font-semibold">{formatMoney(event.ticket_price)}</div>
            </div>

            <div className="flex items-center gap-2">
              {!soldOut && upcoming && (
                <select
                  aria-label={`Tickets for ${event.name}`}
                  className="field w-[64px] px-2 py-2 text-sm"
                  value={Math.min(tickets, maxSelectable)}
                  onChange={(e) => setTickets(Number(e.target.value))}
                >
                  {Array.from({ length: maxSelectable }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                disabled={!canBook}
                onClick={() => onBook(event, Math.min(tickets, maxSelectable))}
                className="btn-primary px-4 py-2.5 text-xs"
              >
                {buttonLabel}
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onViewDetails(event)}
            className="mt-3 w-full rounded-xl border border-white/10 py-2 text-xs font-medium text-zinc-300 transition hover:border-accent/40 hover:text-white"
          >
            View details
          </button>
        </div>
      </div>
    </article>
  )
}
