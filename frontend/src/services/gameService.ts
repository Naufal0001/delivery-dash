import type { PairingCode, PairingStatus } from '../types'
import { apiFetch } from './apiClient'

/** Buat kode pairing baru (butuh token login USER). */
export function createPairingCodeApi(): Promise<PairingCode> {
  return apiFetch<PairingCode>('/game/pairing', { method: 'POST' })
}

/** Cek status kode: PENDING, CLAIMED (game sudah tersambung), atau EXPIRED. */
export function fetchPairingStatusApi(code: string): Promise<PairingStatus> {
  return apiFetch<PairingStatus>(`/game/pairing/${encodeURIComponent(code)}`)
}
