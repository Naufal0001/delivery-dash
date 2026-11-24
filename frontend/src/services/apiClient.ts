import type { AuthUser } from '../types'

export const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api'
const AUTH_STORAGE_KEY = 'deliverydash.auth_user'

/** Event global saat token ditolak server (kedaluwarsa / tidak valid) -> App melakukan logout. */
export const UNAUTHORIZED_EVENT = 'deliverydash:unauthorized'

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message)
  }
}

export function getSavedAuthUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY)
    const user = raw ? (JSON.parse(raw) as AuthUser) : null
    // Data login versi lama (tanpa token) dianggap tidak valid -> wajib login ulang
    return user && user.token ? user : null
  } catch {
    return null
  }
}

export function saveAuthUser(user: AuthUser): void {
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user))
}

export function clearAuthUser(): void {
  localStorage.removeItem(AUTH_STORAGE_KEY)
}

/**
 * fetch ke backend: otomatis menambah header Authorization, parse JSON,
 * dan melempar ApiError berisi pesan dari server bila gagal.
 */
export async function apiFetch<T>(path: string, options: RequestInit & { auth?: boolean } = {}): Promise<T> {
  const { auth = true, headers, ...rest } = options
  const finalHeaders = new Headers(headers)
  if (rest.body && !finalHeaders.has('Content-Type')) {
    finalHeaders.set('Content-Type', 'application/json')
  }
  if (auth) {
    const token = getSavedAuthUser()?.token
    if (token) finalHeaders.set('Authorization', `Bearer ${token}`)
  }

  let response: Response
  try {
    response = await fetch(`${BASE_URL}${path}`, { ...rest, headers: finalHeaders })
  } catch {
    throw new ApiError('Tidak dapat terhubung ke server backend', 0)
  }

  const text = await response.text()
  let data: unknown = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = null
    }
  }

  if (!response.ok) {
    if (response.status === 401 && auth) {
      window.dispatchEvent(new Event(UNAUTHORIZED_EVENT))
    }
    const message =
      (data && typeof data === 'object' && 'message' in data && typeof data.message === 'string'
        ? data.message
        : null) ?? `Permintaan gagal (HTTP ${response.status})`
    throw new ApiError(message, response.status)
  }
  return data as T
}
