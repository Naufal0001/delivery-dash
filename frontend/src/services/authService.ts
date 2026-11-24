import type { AuthUser } from '../types'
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
