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
  if (!response.ok) throw new ApiError(response.status, payload)
  return payload as T
}

export function getSession(signal?: AbortSignal) {
  return request<Session | { authenticated: false }>('/api/session', { signal, cache: 'no-store' })
}

export type Session = { authenticated: true; csrfToken: string; giftLabels: Record<string, string> }
export type Gift = { description: string; code: string }

export function getGift(id: string, signal: AbortSignal) {
  return request<Gift>(`/api/gifts/${encodeURIComponent(id)}`, { signal, cache: 'no-store' })
}

export function signIn(password: string) {
  return request<Session>('/api/session', {
    method: 'POST',
    body: JSON.stringify({ password }),
  })
}

export function signOut(csrfToken: string) {
  return request<{ authenticated: false }>('/api/session', {
    method: 'DELETE',
    headers: { 'x-csrf-token': csrfToken },
  })
}

export function getTeams() {
  return request<{ teams: TeamSummary[] }>('/api/teams')
}

export function getTeam(id: string) {
  return request<TeamRecord>(`/api/teams/${encodeURIComponent(id)}`)
}

export function patchTeam(id: string, revision: number, team: Team, csrfToken: string) {
  return request<TeamRecord>(`/api/teams/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'x-csrf-token': csrfToken },
    body: JSON.stringify({ revision, team }),
  })
}

export function createBlankTeamNode(): TeamNode {
  return { id: crypto.randomUUID(), name: '', description: '', leaderName: '', role: '', user: '', children: [] }
}

export function createBlankAchievement(): Achievement {
  return { id: crypto.randomUUID(), title: '', description: '' }
}
