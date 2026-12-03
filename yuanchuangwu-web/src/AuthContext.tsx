import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, type User } from './api'

type AuthValue = { user: User | null; loading: boolean; login: (username: string, password: string) => Promise<void>; logout: () => void; refresh: () => Promise<void> }
const AuthContext = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const refresh = async () => { try { setUser(await api<User>('/auth/me')) } catch { setUser(null) } finally { setLoading(false) } }
  useEffect(() => {
    void refresh()
    const refreshWhenVisible = () => { if (document.visibilityState === 'visible') void refresh() }
    window.addEventListener('focus', refreshWhenVisible)
    document.addEventListener('visibilitychange', refreshWhenVisible)
    return () => { window.removeEventListener('focus', refreshWhenVisible); document.removeEventListener('visibilitychange', refreshWhenVisible) }
  }, [])
  const login = async (username: string, password: string) => { const result = await api<{token: string; user: User}>('/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) }); localStorage.setItem('ycw-token', result.token); setUser(result.user) }
  const logout = () => { localStorage.removeItem('ycw-token'); setUser(null) }
  const value = useMemo(() => ({ user, loading, login, logout, refresh }), [user, loading])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() { const value = useContext(AuthContext); if (!value) throw new Error('AuthProvider missing'); return value }
