import type {
  AdminOverview,
  RfidScanWithUid,
  ServerProfile,
  SessionSummary,
  SystemLogEntry,
} from '../types'
import { apiFetch } from './apiClient'

export function fetchAdminOverviewApi(): Promise<AdminOverview> {
  return apiFetch<AdminOverview>('/admin/overview')
}

export function fetchAdminUsersApi(): Promise<ServerProfile[]> {
  return apiFetch<ServerProfile[]>('/admin/users')
}

export function createAdminUserApi(payload: {
  name: string
  email: string
  password: string
}): Promise<ServerProfile> {
  return apiFetch<ServerProfile>('/admin/users', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function setUserActiveApi(userId: number, isActive: boolean): Promise<ServerProfile> {
  return apiFetch<ServerProfile>(`/admin/users/${userId}/active`, {
    method: 'PUT',
    body: JSON.stringify({ isActive }),
  })
}

export function fetchLatestRfidScanApi(after = 0): Promise<RfidScanWithUid | null> {
  return apiFetch<RfidScanWithUid | null>(`/admin/rfid/latest?after=${after}`)
}

export function assignUserRfidApi(userId: number, rfidUid: string): Promise<ServerProfile> {
  return apiFetch<ServerProfile>(`/admin/users/${userId}/rfid`, {
    method: 'PUT',
    body: JSON.stringify({ rfidUid }),
  })
}

export function clearUserRfidApi(userId: number): Promise<ServerProfile> {
  return apiFetch<ServerProfile>(`/admin/users/${userId}/rfid`, { method: 'DELETE' })
}

export function fetchAdminSessionsApi(limit = 50): Promise<SessionSummary[]> {
  return apiFetch<SessionSummary[]>(`/admin/sessions?limit=${limit}`)
}

export function forceStopSessionApi(sessionId: number): Promise<SessionSummary> {
  return apiFetch<SessionSummary>(`/admin/sessions/${sessionId}/stop`, { method: 'POST' })
}

export function fetchSystemLogsApi(limit = 50): Promise<SystemLogEntry[]> {
  return apiFetch<SystemLogEntry[]>(`/admin/system-logs?limit=${limit}`)
}
