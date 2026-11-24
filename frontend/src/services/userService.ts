import type { ServerProfile } from '../types'
import { apiFetch } from './apiClient'

export type UpdateProfilePayload = {
  name: string
  birthDate: string | null
  gender: string | null
  weightKg: number
  heightCm: number
}

export function fetchProfileApi(): Promise<ServerProfile> {
  return apiFetch<ServerProfile>('/users/me')
}

export function updateProfileApi(payload: UpdateProfilePayload): Promise<ServerProfile> {
  return apiFetch<ServerProfile>('/users/me', { method: 'PUT', body: JSON.stringify(payload) })
}

export function changePasswordApi(currentPassword: string, newPassword: string): Promise<{ message: string }> {
  return apiFetch('/users/me/password', {
    method: 'PUT',
    body: JSON.stringify({ currentPassword, newPassword }),
  })
}
