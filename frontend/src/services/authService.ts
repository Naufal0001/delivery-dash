import type { AuthUser, RfidScan } from '../types'
import { apiFetch } from './apiClient'

export { clearAuthUser, getSavedAuthUser, saveAuthUser } from './apiClient'

export function loginManualApi(email: string, password: string): Promise<AuthUser> {
  return apiFetch<AuthUser>('/auth/login', {
    method: 'POST',
    auth: false,
    body: JSON.stringify({ email, password }),
  })
}

export function loginRfidApi(rfidUid: string): Promise<AuthUser> {
  return apiFetch<AuthUser>('/auth/rfid', {
    method: 'POST',
    auth: false,
    body: JSON.stringify({ rfidUid }),
  })
}

export function fetchLatestRfidScanApi(after = 0): Promise<RfidScan | null> {
  return apiFetch<RfidScan | null>(`/auth/rfid/latest?after=${after}`, { auth: false })
}

export function claimRfidScanApi(scanId: number): Promise<AuthUser> {
  return apiFetch<AuthUser>('/auth/rfid/claim', {
    method: 'POST',
    auth: false,
    body: JSON.stringify({ scanId }),
  })
}
