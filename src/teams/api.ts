import type { Achievement, Team, TeamRecord, TeamSummary, TeamNode } from '../../shared/team-types.js'

export class ApiError extends Error {
  status: number
  payload: Record<string, unknown>
  constructor(status: number, payload: Record<string, unknown>) {
    super(typeof payload.error === 'string' ? payload.error : 'request_failed')
    this.status = status
    this.payload = payload
  }
}

async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(url, { ...init, credentials: 'same-origin', headers: { 'content-type': 'application/json', ...init.headers } })
  const payload = await response.json().catch(() => ({})) as Record<string, unknown>
  if (response.status === 401 && url !== '/api/session' && !init.signal?.aborted) {
    giftCache.clear()
    window.dispatchEvent(new Event('session-expired'))
  }
  if (!response.ok) throw new ApiError(response.status, payload)
  return payload as T
}

export function getSession(signal?: AbortSignal) {
  return request<Session | { authenticated: false }>('/api/session', { signal, cache: 'no-store' })
}

export type Session = { authenticated: true; csrfToken: string; giftLabels: Record<string, string> }
export type Gift = { description: string; code: string; team?: string }

const giftCache = new Map<string, Gift>()
export function cachedGift(id: string) { return giftCache.get(id) }
export async function getGift(id: string, signal: AbortSignal) {
  const cached = giftCache.get(id)
  if (cached) return cached
  const gift = await request<Gift>(`/api/gifts/${encodeURIComponent(id)}`, { signal, cache: 'no-store' })
  if (!signal.aborted) giftCache.set(id, gift)
  return gift
}

export function signIn(password: string) {
  giftCache.clear()
  return request<Session>('/api/session', {
    method: 'POST',
    body: JSON.stringify({ password }),
  })
}

export function signOut(csrfToken: string) {
  giftCache.clear()
  return request<{ authenticated: false }>('/api/session', {
    method: 'DELETE',
    headers: { 'x-csrf-token': csrfToken },
  })
}

export function getTeams() {
  return request<{ teams: TeamSummary[] }>('/api/teams')
}

export function getTeam(id: string, signal?: AbortSignal) {
  return request<TeamRecord>(`/api/teams/${encodeURIComponent(id)}`, { signal })
}

export async function patchTeam(id: string, revision: number, team: Team, csrfToken: string) {
  const send = (token: string) => request<TeamRecord>(`/api/teams/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'x-csrf-token': token },
    body: JSON.stringify({ revision, team }),
  })
  try {
    return await send(csrfToken)
  } catch (error) {
    // A second login in another tab replaces the shared cookie. Only this
    // specific rejection guarantees the server never reached the write.
    if (!(error instanceof ApiError) || error.status !== 403 || error.payload.error !== 'csrf_validation_failed') throw error
    const current = await getSession()
    if (!current.authenticated || current.csrfToken === csrfToken) throw error
    window.dispatchEvent(new CustomEvent('session-refreshed', { detail: current }))
    return send(current.csrfToken)
  }
}

export function createBlankTeamNode(): TeamNode {
  return { id: crypto.randomUUID(), name: '', description: '', leaderName: '', role: '', user: '', children: [] }
}

export function createBlankAchievement(): Achievement {
  return { id: crypto.randomUUID(), title: '', description: '' }
}
