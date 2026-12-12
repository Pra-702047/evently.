import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, getToken, setToken, setUnauthorizedHandler } from '../services/api'
import type { User } from '../types'

export type AuthMode = 'login' | 'register' | null

type AuthContextValue = {
  user: User | null
  initializing: boolean
  authMode: AuthMode
  authMessage: string
  openAuth: (mode: Exclude<AuthMode, null>, message?: string) => void
  closeAuth: () => void
  login: (email: string, password: string) => Promise<void>
  register: (email: string, password: string) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({
  children,
  onSessionExpired,
}: {
  children: ReactNode
  onSessionExpired?: () => void
}) {
  const [user, setUser] = useState<User | null>(null)
  const [initializing, setInitializing] = useState<boolean>(() => Boolean(getToken()))
  const [authMode, setAuthMode] = useState<AuthMode>(null)
  const [authMessage, setAuthMessage] = useState('')

  const handleSessionExpired = useCallback(() => {
    setToken(null)
    setUser(null)
    setAuthMessage('Your session expired. Please sign in again.')
    setAuthMode('login')
    onSessionExpired?.()
  }, [onSessionExpired])

  useEffect(() => {
    setUnauthorizedHandler(handleSessionExpired)
    return () => setUnauthorizedHandler(null)
  }, [handleSessionExpired])

  useEffect(() => {
    const existing = getToken()
    if (!existing) {
      return
    }
    api
      .me()
      .then(setUser)
      .catch(() => {
        setToken(null)
        setUser(null)
      })
      .finally(() => setInitializing(false))
  }, [])

  const openAuth = useCallback((mode: Exclude<AuthMode, null>, message = '') => {
    setAuthMessage(message)
    setAuthMode(mode)
  }, [])

  const closeAuth = useCallback(() => {
    setAuthMode(null)
    setAuthMessage('')
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    const result = await api.login(email, password)
    setToken(result.access_token)
    const profile = await api.me()
    setUser(profile)
    setAuthMode(null)
    setAuthMessage('')
  }, [])

  const register = useCallback(
    async (email: string, password: string) => {
      await api.register(email, password)
      await login(email, password)
    },
    [login],
  )

  const logout = useCallback(() => {
    setToken(null)
    setUser(null)
    setAuthMode(null)
    setAuthMessage('')
  }, [])

  return (
    <AuthContext.Provider
      value={{
        user,
        initializing,
        authMode,
        authMessage,
        openAuth,
        closeAuth,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider')
  }
  return ctx
}
