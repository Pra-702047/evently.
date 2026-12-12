import { useState } from 'react'
import { ArrowRight, LogOut, Menu, Shield, Ticket, X } from 'lucide-react'
import { useAuth } from '../context/AuthContext'

export type AppPage = 'discover' | 'details' | 'bookings' | 'admin'

type NavbarProps = {
  activePage: AppPage
  onNavigate: (page: AppPage) => void
  onLogout: () => void
}

export function Navbar({ activePage, onNavigate, onLogout }: NavbarProps) {
  const { user, openAuth } = useAuth()
  const [mobileOpen, setMobileOpen] = useState(false)

  const navigate = (page: AppPage) => {
    setMobileOpen(false)
    onNavigate(page)
  }

  return (
    <header className="sticky top-0 z-30 border-b border-white/5 bg-ink/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 lg:px-8">
        <button
          type="button"
          onClick={() => navigate('discover')}
          className="display flex items-center gap-2 text-xl font-bold tracking-tight"
        >
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-accent text-ink">
            <Ticket size={17} />
          </span>
          evently<span className="text-accent">.</span>
        </button>

        <nav
          aria-label="Primary"
          className="hidden items-center gap-8 text-sm text-zinc-400 md:flex"
        >
          <button
            type="button"
            onClick={() => navigate('discover')}
            className={
              activePage === 'discover' || activePage === 'details'
                ? 'font-medium text-white'
                : 'hover:text-white'
            }
          >
            Discover
          </button>
          {user && (
            <button
              type="button"
              onClick={() => navigate('bookings')}
              className={activePage === 'bookings' ? 'font-medium text-white' : 'hover:text-white'}
            >
              My bookings
            </button>
          )}
          {user?.role === 'admin' && (
            <button
              type="button"
              onClick={() => navigate('admin')}
              className={`flex items-center gap-1.5 ${activePage === 'admin' ? 'font-medium text-white' : 'hover:text-white'}`}
            >
              <Shield size={14} className="text-accent" />
              Admin
            </button>
          )}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          {user ? (
            <>
              <span className="max-w-48 truncate text-xs text-zinc-400">{user.email}</span>
              <button
                type="button"
                onClick={onLogout}
                className="btn-secondary flex items-center gap-2 text-xs"
              >
                <LogOut size={14} />
                Sign out
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => openAuth('login')}
                className="text-sm text-zinc-300 transition hover:text-white"
              >
                Log in
              </button>
              <button
                type="button"
                onClick={() => openAuth('register')}
                className="btn-primary text-sm"
              >
                Get started <ArrowRight className="ml-1 inline" size={15} />
              </button>
            </>
          )}
        </div>

        <button
          type="button"
          aria-label="Toggle navigation menu"
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((prev) => !prev)}
          className="rounded-xl border border-white/10 p-2 text-zinc-300 hover:bg-white/5 md:hidden"
        >
          {mobileOpen ? <X size={18} /> : <Menu size={18} />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-white/5 bg-ink/95 px-5 py-4 md:hidden">
          <nav aria-label="Mobile" className="flex flex-col gap-3 text-sm">
            <button
              type="button"
              onClick={() => navigate('discover')}
              className="rounded-lg px-2 py-2 text-left text-zinc-200 hover:bg-white/5"
            >
              Discover
            </button>
            {user && (
              <button
                type="button"
                onClick={() => navigate('bookings')}
                className="rounded-lg px-2 py-2 text-left text-zinc-200 hover:bg-white/5"
              >
                My bookings
              </button>
            )}
            {user?.role === 'admin' && (
              <button
                type="button"
                onClick={() => navigate('admin')}
                className="rounded-lg px-2 py-2 text-left text-accent hover:bg-white/5"
              >
                Admin
              </button>
            )}
            <div className="mt-2 border-t border-white/10 pt-3">
              {user ? (
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs text-zinc-400">{user.email}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false)
                      onLogout()
                    }}
                    className="btn-secondary flex items-center gap-1.5 text-xs"
                  >
                    <LogOut size={13} />
                    Sign out
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false)
                      openAuth('login')
                    }}
                    className="btn-secondary flex-1 text-xs"
                  >
                    Log in
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false)
                      openAuth('register')
                    }}
                    className="btn-primary flex-1 text-xs"
                  >
                    Get started
                  </button>
                </div>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  )
}
