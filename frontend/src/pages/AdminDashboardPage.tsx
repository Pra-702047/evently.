import { useEffect, useState } from 'react'
import { Edit3, Plus, ShieldAlert, ShieldCheck, Trash2, Users } from 'lucide-react'
import { AddSeatsModal } from '../components/AddSeatsModal'
import { ConfirmModal } from '../components/ConfirmModal'
import { EventFormModal } from '../components/EventFormModal'
import { useAuth } from '../context/AuthContext'
import { api } from '../services/api'
import type { EventCreatePayload, EventItem, EventUpdatePayload } from '../types'
import { formatDateTimeLabel, formatMoney, isFutureEvent } from '../utils/format'

type AdminDashboardPageProps = {
  refreshSignal: number
  onEventsMutated: (message: string) => void
  onError: (message: string) => void
  onReturnDiscover: () => void
}

export function AdminDashboardPage({
  refreshSignal,
  onEventsMutated,
  onError,
  onReturnDiscover,
}: AdminDashboardPageProps) {
  const { user } = useAuth()
  const [events, setEvents] = useState<EventItem[]>([])
  const [loadedSignal, setLoadedSignal] = useState<number | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [editingEvent, setEditingEvent] = useState<EventItem | null>(null)
  const [addSeatsEvent, setAddSeatsEvent] = useState<EventItem | null>(null)
  const [deleteEvent, setDeleteEvent] = useState<EventItem | null>(null)
  const [busy, setBusy] = useState(false)

  const isAdmin = user?.role === 'admin'
  const loading = Boolean(isAdmin && loadedSignal !== refreshSignal)

  useEffect(() => {
    if (!isAdmin) return
    let cancelled = false
    api
      .adminEvents(100, 0)
      .then((res) => {
        if (!cancelled) {
          setEvents(res.items)
          setLoadedSignal(refreshSignal)
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadedSignal(refreshSignal)
          onError(err instanceof Error ? err.message : 'Unable to load admin events')
        }
      })
    return () => {
      cancelled = true
    }
  }, [isAdmin, refreshSignal, onError])

  if (!user || user.role !== 'admin') {
    return (
      <section className="glass rounded-3xl p-10 text-center">
        <ShieldAlert className="mx-auto mb-3 text-red-400" size={30} />
        <h1 className="display text-2xl font-semibold">Administrator access required</h1>
        <p className="mt-2 text-sm text-zinc-400">
          This area is restricted to authorized event administrators.
        </p>
        <button type="button" onClick={onReturnDiscover} className="btn-secondary mt-6 text-xs">
          Return to Discover
        </button>
      </section>
    )
  }

  const upcomingCount = events.filter((e) => isFutureEvent(e.starts_at)).length
  const soldOutCount = events.filter((e) => e.seats_available === 0).length
  const totalSeatsLeft = events.reduce((acc, e) => acc + e.seats_available, 0)

  const handleSaveEvent = async (payload: EventCreatePayload | EventUpdatePayload) => {
    setBusy(true)
    try {
      if (editingEvent) {
        await api.updateEvent(editingEvent.id, payload)
        setFormOpen(false)
        setEditingEvent(null)
        onEventsMutated('Event updated successfully.')
      } else {
        await api.createEvent(payload as EventCreatePayload)
        setFormOpen(false)
        onEventsMutated('Event published successfully.')
      }
    } finally {
      setBusy(false)
    }
  }

  const handleAddSeats = async (eventId: number, seats: number) => {
    setBusy(true)
    try {
      await api.addSeats(eventId, seats)
      setAddSeatsEvent(null)
      onEventsMutated(`${seats} seats added to event inventory.`)
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteEvent) return
    setBusy(true)
    try {
      await api.deleteEvent(deleteEvent.id)
      setDeleteEvent(null)
      onEventsMutated('Event deleted.')
    } catch (err) {
      setDeleteEvent(null)
      onError(err instanceof Error ? err.message : 'Unable to delete event')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="eyebrow mb-2">Control room</div>
          <h1 className="display text-4xl font-semibold">
            Admin dashboard<span className="text-accent">.</span>
          </h1>
          <p className="mt-2 text-sm text-zinc-500">
            Manage upcoming and past events, adjust seat inventory, and maintain event codes.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingEvent(null)
            setFormOpen(true)
          }}
          className="btn-primary flex items-center gap-2 text-xs"
        >
          <Plus size={15} />
          Create event
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="glass rounded-2xl p-5">
          <div className="text-xs text-zinc-500">Total events</div>
          <div className="display mt-2 text-3xl font-semibold">{events.length}</div>
        </div>
        <div className="glass rounded-2xl p-5">
          <div className="text-xs text-zinc-500">Upcoming</div>
          <div className="display mt-2 text-3xl font-semibold text-accent">{upcomingCount}</div>
        </div>
        <div className="glass rounded-2xl p-5">
          <div className="text-xs text-zinc-500">Sold out</div>
          <div className="display mt-2 text-3xl font-semibold text-amber-300">{soldOutCount}</div>
        </div>
        <div className="glass rounded-2xl p-5">
          <div className="text-xs text-zinc-500">Available seats</div>
          <div className="display mt-2 text-3xl font-semibold">{totalSeatsLeft}</div>
        </div>
      </div>

      {loading ? (
        <div className="glass h-56 animate-pulse rounded-2xl" />
      ) : events.length ? (
        <div className="glass overflow-hidden rounded-2xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 bg-white/[0.02] text-[11px] uppercase tracking-wider text-zinc-400">
                <tr>
                  <th className="px-5 py-3.5">Event</th>
                  <th className="px-5 py-3.5">Schedule</th>
                  <th className="px-5 py-3.5">Price</th>
                  <th className="px-5 py-3.5">Inventory</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {events.map((event) => (
                  <tr key={event.id} className="hover:bg-white/[0.02]">
                    <td className="px-5 py-4">
                      <div className="font-semibold text-white">{event.name}</div>
                      <div className="mt-0.5 text-zinc-400">
                        {event.event_code} · {event.category} · {event.venue}
                      </div>
                    </td>
                    <td className="px-5 py-4 text-zinc-300">
                      <div>{formatDateTimeLabel(event.starts_at)}</div>
                      <div className="mt-0.5 text-[11px] text-zinc-500">
                        {isFutureEvent(event.starts_at) ? 'Upcoming' : 'Past / Started'}
                      </div>
                    </td>
                    <td className="px-5 py-4 font-medium text-white">
                      {formatMoney(event.ticket_price)}
                    </td>
                    <td className="px-5 py-4 text-zinc-300">
                      <span className="font-semibold text-white">{event.seats_available}</span> /{' '}
                      {event.total_seats}
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingEvent(event)
                            setFormOpen(true)
                          }}
                          className="btn-secondary flex items-center gap-1 px-3 py-1.5 text-[11px]"
                        >
                          <Edit3 size={12} />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setAddSeatsEvent(event)}
                          className="btn-secondary flex items-center gap-1 px-3 py-1.5 text-[11px]"
                        >
                          <Users size={12} />
                          Add seats
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteEvent(event)}
                          className="btn-secondary flex items-center gap-1 px-3 py-1.5 text-[11px] text-red-300 hover:border-red-400/40"
                        >
                          <Trash2 size={12} />
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="glass rounded-2xl p-12 text-center text-sm text-zinc-400">
          No events created yet. Click &ldquo;Create event&rdquo; to publish your first event.
        </div>
      )}

      <p className="text-xs text-zinc-500">
        <ShieldCheck className="mr-1 inline" size={13} />
        Administrator privileges are granted out-of-band by an operator via CLI or database.
      </p>

      <EventFormModal
        open={formOpen}
        editingEvent={editingEvent}
        busy={busy}
        onSubmit={handleSaveEvent}
        onClose={() => {
          setFormOpen(false)
          setEditingEvent(null)
        }}
      />

      <AddSeatsModal
        event={addSeatsEvent}
        busy={busy}
        onConfirm={handleAddSeats}
        onClose={() => setAddSeatsEvent(null)}
      />

      <ConfirmModal
        open={Boolean(deleteEvent)}
        title="Delete event"
        description={
          deleteEvent
            ? `Permanently delete ${deleteEvent.name} (${deleteEvent.event_code})? Events with existing bookings cannot be deleted.`
            : ''
        }
        confirmLabel="Yes, delete event"
        busy={busy}
        onConfirm={() => void handleDelete()}
        onClose={() => setDeleteEvent(null)}
      />
    </section>
  )
}
