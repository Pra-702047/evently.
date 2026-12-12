import { useState, type FormEvent } from 'react'
import { ArrowRight } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { Modal } from './Modal'

function AuthModalContent({
  mode,
  onSuccess,
}: {
  mode: 'login' | 'register'
  onSuccess?: (mode: 'login' | 'register') => void
}) {
  const { authMessage, closeAuth, openAuth, login, register } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!email.trim()) {
      setError('Email address is required.')
      return
    }
    if (password.trim().length < 8) {
      setError('Password must contain at least 8 non-whitespace characters.')
      return
    }

    setBusy(true)
    setError('')
    try {
      if (mode === 'register') {
        await register(email.trim(), password)
      } else {
        await login(email.trim(), password)
      }
      onSuccess?.(mode)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={closeAuth}
      eyebrow="Welcome to evently"
      title={mode === 'login' ? 'Good to see you.' : 'Join the scene.'}
      subtitle={
        mode === 'login'
          ? 'Sign in to book tickets and manage your reservations.'
          : 'Create an account to reserve seats and track your bookings.'
      }
    >
      {authMessage && (
        <div className="mb-4 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3.5 py-2.5 text-xs text-amber-200">
          {authMessage}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block text-xs text-zinc-400">
          Email address
          <input
            required
            type="email"
            autoComplete="email"
            className="field mt-2"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>

        <label className="block text-xs text-zinc-400">
          Password
          <input
            required
            minLength={8}
            type="password"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            className="field mt-2"
            placeholder="At least 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>

        {error && (
          <p role="alert" className="text-sm text-red-300">
            {error}
          </p>
        )}

        <button type="submit" disabled={busy} className="btn-primary w-full">
          {busy ? 'Please wait...' : mode === 'login' ? 'Sign in' : 'Create account'}{' '}
          <ArrowRight className="ml-2 inline" size={15} />
        </button>
      </form>

      <p className="mt-5 text-center text-xs text-zinc-500">
        {mode === 'login' ? 'New to Evently?' : 'Already have an account?'}{' '}
        <button
          type="button"
          onClick={() => openAuth(mode === 'login' ? 'register' : 'login')}
          className="font-semibold text-accent hover:underline"
        >
          {mode === 'login' ? 'Create an account' : 'Sign in'}
        </button>
      </p>
    </Modal>
  )
}

export function AuthModal({ onSuccess }: { onSuccess?: (mode: 'login' | 'register') => void }) {
  const { authMode } = useAuth()
  if (!authMode) return null
  return <AuthModalContent key={authMode} mode={authMode} onSuccess={onSuccess} />
}
