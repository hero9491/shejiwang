export const API_URL = import.meta.env.VITE_API_URL || '/api'

export type User = { id: number; username: string; nickname: string; avatar?: string; status: 'pending' | 'active' | 'disabled'; isAdmin: boolean; wechat?: string; phone?: string }
export type Work = { id: number; title: string; category: string; summary: string; content: string; cover: string; video: string; screenshots?: string[]; author?: User; status: string; rejectReason?: string; pinned: boolean; recommended: boolean; views: number; likes: number; favorites: number; contacts: number; createdAt: string; contactMethods?: { wechat: boolean; phone: boolean }; liked?: boolean; favorited?: boolean; reviews?: Review[] }
export type Bounty = { id: number; publisherId: number; title: string; category: string; budget: number; content: string; publisher?: User; status: string; rejectReason?: string; createdAt: string; wechat?: string; phone?: string }
export type Article = { id: number; title: string; category: string; summary: string; content: string; attachments?: {name: string; url: string}[]; createdAt: string }
export type Review = { id: number; content: string; createdAt: string; user: User }

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem('ycw-token')
  const headers = new Headers(options.headers)
  if (!(options.body instanceof FormData)) headers.set('Content-Type', 'application/json')
  if (token) headers.set('Authorization', `Bearer ${token}`)
  const response = await fetch(`${API_URL}${path}`, { ...options, headers })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.message || '请求失败')
  return data
}
