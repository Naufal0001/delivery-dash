import type { GameRfidListen, GameRfidStatus, PairingCode, PairingStatus } from '../types'
import { apiFetch } from './apiClient'

/** Buat kode pairing baru (butuh token login USER). */
export function createPairingCodeApi(): Promise<PairingCode> {
  return apiFetch<PairingCode>('/game/pairing', { method: 'POST' })
}

/** Cek status kode: PENDING, CLAIMED (game sudah tersambung), atau EXPIRED. */
export function fetchPairingStatusApi(code: string): Promise<PairingStatus> {
  return apiFetch<PairingStatus>(`/game/pairing/${encodeURIComponent(code)}`)
}

/** Mulai mode tap RFID: backend membuat listener singkat terikat ke akun yang login. */
export function createGameRfidListenApi(): Promise<GameRfidListen> {
  return apiFetch<GameRfidListen>('/game/rfid/listen', { method: 'POST' })
}

/** Polling listener; CONNECTED berarti sesi game sudah dimulai dan token siap diambil Unity. */
export function fetchGameRfidListenStatusApi(listenId: string): Promise<GameRfidStatus> {
  return apiFetch<GameRfidStatus>(`/game/rfid/listen/${encodeURIComponent(listenId)}`)
}
