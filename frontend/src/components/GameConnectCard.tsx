import { useEffect, useRef, useState } from 'react'
import { ApiError } from '../services/apiClient'
import { createPairingCodeApi, fetchPairingStatusApi } from '../services/gameService'
import type { PairingCode, PairingStatus } from '../types'
import { Icon } from './Icon'

const POLL_INTERVAL_MS = 1500

export function GameConnectCard({ onConnected }: { onConnected?: () => void }) {
  const [pairing, setPairing] = useState<PairingCode | null>(null)
  const [status, setStatus] = useState<PairingStatus | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [now, setNow] = useState(() => Date.now())

  const onConnectedRef = useRef(onConnected)
  const notifiedRef = useRef(false)
  useEffect(() => {
    onConnectedRef.current = onConnected
  }, [onConnected])

  const isPending = !status || status.status === 'PENDING'
  const isClaimed = status?.status === 'CLAIMED'
  const isExpired = status?.status === 'EXPIRED'
  const expiresAt = pairing ? new Date(pairing.expiresAt).getTime() : 0
  const remaining = pairing ? Math.max(0, Math.ceil((expiresAt - now) / 1000)) : 0

  // Detak hitung mundur tiap detik selama kode masih menunggu.
  useEffect(() => {
    if (!pairing || !isPending) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [pairing, isPending])

  // Tandai kedaluwarsa lokal ketika waktu habis.
  useEffect(() => {
    if (!pairing || !isPending || remaining > 0) return
    setStatus({ status: 'EXPIRED', sessionId: null, expiresAt: pairing.expiresAt })
  }, [pairing, isPending, remaining])

  // Polling status: berhenti otomatis saat CLAIMED / EXPIRED.
  useEffect(() => {
    if (!pairing || !isPending) return
    let cancelled = false

    const poll = async () => {
      try {
        const next = await fetchPairingStatusApi(pairing.code)
        if (cancelled) return
        setStatus(next)
        if (next.status === 'CLAIMED' && !notifiedRef.current) {
          notifiedRef.current = true
          onConnectedRef.current?.()
        }
      } catch (err) {
        if (cancelled) return
        if (err instanceof ApiError && (err.status === 404 || err.status === 410)) {
          setStatus({ status: 'EXPIRED', sessionId: null, expiresAt: pairing.expiresAt })
        }
      }
    }

    void poll()
    const timer = window.setInterval(poll, POLL_INTERVAL_MS)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [pairing, isPending])

  const startPairing = async () => {
    setLoading(true)
    setError('')
    try {
      const created = await createPairingCodeApi()
      notifiedRef.current = false
      setPairing(created)
      setStatus({ status: 'PENDING', sessionId: null, expiresAt: created.expiresAt })
      setNow(Date.now())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat kode pairing')
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="panel game-connect" aria-labelledby="game-connect-title">
      <div className="panel__header">
        <div>
          <p className="section-kicker">Game Unity</p>
          <h2 id="game-connect-title">Hubungkan ke Game</h2>
        </div>
        <span className="subtle-chip">
          {isClaimed ? 'Terhubung' : isExpired ? 'Kedaluwarsa' : pairing ? 'Menunggu' : 'Belum aktif'}
        </span>
      </div>

      {!pairing ? (
        <div className="game-connect__empty">
          <span className="game-connect__icon">
            <Icon name="bike" size={26} />
          </span>
          <div>
            <h3>Main game tanpa login ulang</h3>
            <p>
              Buat kode sekali pakai di sini, lalu masukkan kode tersebut di layar game Unity.
              Sesi permainan akan otomatis tersambung ke akun ini.
            </p>
          </div>
        </div>
      ) : (
        <div className="game-connect__body">
          <div className="game-connect__code-box">
            <span className="game-connect__code-label">Kode untuk game</span>
            <strong className="game-connect__code">{pairing.code}</strong>
            <span className="game-connect__timer">
              {isClaimed
                ? 'Berhasil dipakai'
                : isExpired
                  ? 'Kode sudah kedaluwarsa'
                  : `Berlaku ${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}`}
            </span>
          </div>

          <div className="game-connect__info">
            {isClaimed ? (
              <>
                <p className="game-connect__status game-connect__status--ok">
                  <Icon name="shield" size={16} /> Game tersambung
                  {status?.sessionId ? ` — sesi #${status.sessionId}` : ''}.
                </p>
                <p>Selamat bermain! Aktivitas game akan tampil di dashboard ini secara otomatis.</p>
              </>
            ) : isExpired ? (
              <>
                <p className="game-connect__status game-connect__status--warn">
                  <Icon name="alert" size={16} /> Kode sudah kedaluwarsa.
                </p>
                <p>Buat kode baru lalu masukkan kembali di game sebelum waktu habis.</p>
              </>
            ) : (
              <>
                <p className="game-connect__status">
                  <Icon name="time" size={16} /> Menunggu game memasukkan kode…
                </p>
                <p>
                  Buka game Unity, pilih menu <strong>Hubungkan</strong>, lalu ketik kode di atas.
                  Halaman ini akan otomatis berubah setelah tersambung.
                </p>
              </>
            )}
          </div>
        </div>
      )}

      {error && <p className="game-connect__error">{error}</p>}

      <button
        className="secondary-button game-connect__button"
        disabled={loading}
        onClick={startPairing}
        type="button"
      >
        {loading ? <span className="button-spinner" /> : <Icon name="activity" size={17} />}
        <span>{pairing ? 'Buat Kode Baru' : 'Buat Kode'}</span>
      </button>
    </section>
  )
}
