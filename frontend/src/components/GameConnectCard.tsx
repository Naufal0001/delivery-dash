import { useEffect, useRef, useState } from 'react'
import { ApiError } from '../services/apiClient'
import {
  createGameRfidListenApi,
  createPairingCodeApi,
  fetchGameRfidListenStatusApi,
  fetchPairingStatusApi,
} from '../services/gameService'
import type { GameRfidListen, GameRfidStatus, PairingCode, PairingStatus } from '../types'
import { Icon } from './Icon'

const POLL_INTERVAL_MS = 1500
const RFID_POLL_INTERVAL_MS = 1200

export function GameConnectCard({ onConnected }: { onConnected?: () => void }) {
  const [mode, setMode] = useState<'code' | 'rfid'>('code')

  // Mode kode pairing.
  const [pairing, setPairing] = useState<PairingCode | null>(null)
  const [status, setStatus] = useState<PairingStatus | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  // Mode tap RFID.
  const [listen, setListen] = useState<GameRfidListen | null>(null)
  const [rfidStatus, setRfidStatus] = useState<GameRfidStatus | null>(null)
  const [rfidError, setRfidError] = useState('')
  const [rfidLoading, setRfidLoading] = useState(false)

  const [now, setNow] = useState(() => Date.now())

  const onConnectedRef = useRef(onConnected)
  const notifiedRef = useRef(false)
  const rfidNotifiedRef = useRef(false)
  useEffect(() => {
    onConnectedRef.current = onConnected
  }, [onConnected])

  const isPending = !status || status.status === 'PENDING'
  const isClaimed = status?.status === 'CLAIMED'
  const isExpired = status?.status === 'EXPIRED'
  const expiresAt = pairing ? new Date(pairing.expiresAt).getTime() : 0
  const remaining = pairing ? Math.max(0, Math.ceil((expiresAt - now) / 1000)) : 0

  const rfidConnected = rfidStatus?.status === 'CONNECTED'
  const rfidExpired = rfidStatus?.status === 'EXPIRED'
  const rfidExpiresAt = listen ? new Date(listen.expiresAt).getTime() : 0
  const rfidRemaining = listen ? Math.max(0, Math.ceil((rfidExpiresAt - now) / 1000)) : 0
  const rfidWaiting = Boolean(listen) && !rfidConnected && !rfidExpired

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

  // Polling status kode: berhenti otomatis saat CLAIMED / EXPIRED.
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

  // Hitung mundur listener tap RFID.
  useEffect(() => {
    if (!rfidWaiting) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [rfidWaiting])

  useEffect(() => {
    if (!listen || rfidConnected || rfidExpired || rfidRemaining > 0) return
    setRfidStatus({
      status: 'EXPIRED',
      sessionId: null,
      message: 'Waktu tap RFID sudah habis. Mulai lagi.',
      expiresAt: listen.expiresAt,
    })
  }, [listen, rfidConnected, rfidExpired, rfidRemaining])

  // Polling listener RFID saat tab RFID aktif.
  useEffect(() => {
    if (mode !== 'rfid' || !listen || rfidConnected || rfidExpired) return
    let cancelled = false

    const poll = async () => {
      try {
        const next = await fetchGameRfidListenStatusApi(listen.listenId)
        if (cancelled) return
        setRfidStatus(next)
        if (next.status === 'WRONG_CARD') {
          setRfidError(next.message || 'Kartu RFID tidak cocok dengan akun ini.')
        }
        if (next.status === 'CONNECTED') {
          setRfidError('')
          if (!rfidNotifiedRef.current) {
            rfidNotifiedRef.current = true
            onConnectedRef.current?.()
          }
        }
      } catch (err) {
        if (cancelled) return
        if (err instanceof ApiError && [404, 410].includes(err.status)) {
          setRfidStatus({
            status: 'EXPIRED',
            sessionId: null,
            message: 'Listener RFID tidak tersedia atau kedaluwarsa.',
            expiresAt: listen.expiresAt,
          })
        } else if (err instanceof ApiError) {
          setRfidError(err.message)
        }
      }
    }

    void poll()
    const timer = window.setInterval(poll, RFID_POLL_INTERVAL_MS)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [mode, listen, rfidConnected, rfidExpired])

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

  const startRfidListen = async () => {
    setRfidLoading(true)
    setRfidError('')
    try {
      const created = await createGameRfidListenApi()
      rfidNotifiedRef.current = false
      setListen(created)
      setRfidStatus({ status: 'PENDING', sessionId: null, message: null, expiresAt: created.expiresAt })
      setNow(Date.now())
    } catch (err) {
      setRfidError(err instanceof Error ? err.message : 'Gagal memulai tap RFID')
    } finally {
      setRfidLoading(false)
    }
  }

  const stopRfidListen = () => {
    setListen(null)
    setRfidStatus(null)
    setRfidError('')
  }

  const chipLabel =
    mode === 'rfid'
      ? rfidConnected
        ? 'Terhubung'
        : rfidExpired
          ? 'Kedaluwarsa'
          : listen
            ? 'Menunggu tap'
            : 'Belum aktif'
      : isClaimed
        ? 'Terhubung'
        : isExpired
          ? 'Kedaluwarsa'
          : pairing
            ? 'Menunggu'
            : 'Belum aktif'

  return (
    <section className="panel game-connect" aria-labelledby="game-connect-title">
      <div className="panel__header">
        <div>
          <p className="section-kicker">Game Unity</p>
          <h2 id="game-connect-title">Hubungkan ke Game</h2>
        </div>
        <span className="subtle-chip">{chipLabel}</span>
      </div>

      <div className="auth-tabs game-connect__tabs" role="tablist" aria-label="Metode koneksi game">
        <button
          aria-selected={mode === 'code'}
          className={mode === 'code' ? 'auth-tab auth-tab--active' : 'auth-tab'}
          onClick={() => setMode('code')}
          role="tab"
          type="button"
        >
          Masukkan Kode
        </button>
        <button
          aria-selected={mode === 'rfid'}
          className={mode === 'rfid' ? 'auth-tab auth-tab--active' : 'auth-tab'}
          onClick={() => setMode('rfid')}
          role="tab"
          type="button"
        >
          Tap RFID
        </button>
      </div>

      {mode === 'code' ? (
        <>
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
        </>
      ) : !listen ? (
        <div className="game-connect__empty">
          <span className="game-connect__icon">
            <Icon name="rfid" size={26} />
          </span>
          <div>
            <h3>Tap kartu RFID untuk langsung main</h3>
            <p>
              Pastikan kartu RFID sudah terdaftar untuk akun ini. Klik mulai, lalu tempelkan kartu
              pada reader — game Unity akan tersambung otomatis tanpa mengetik kode.
            </p>
          </div>
        </div>
      ) : (
        <div className="game-connect__body game-connect__body--rfid">
          <div className="game-connect__rfid-box">
            <div className="rfid-illustration">
              <span className="rfid-wave rfid-wave--one" />
              <span className="rfid-wave rfid-wave--two" />
              <span className="rfid-card">
                <Icon name="rfid" size={36} />
              </span>
            </div>
            <span className="game-connect__code-label">
              {rfidConnected ? 'Kartu terverifikasi' : 'Tempelkan kartu RFID'}
            </span>
            <span className="game-connect__timer">
              {rfidConnected
                ? 'Berhasil tersambung'
                : rfidExpired
                  ? 'Waktu habis'
                  : `Berlaku ${Math.floor(rfidRemaining / 60)}:${String(rfidRemaining % 60).padStart(2, '0')}`}
            </span>
          </div>

          <div className="game-connect__info">
            {rfidConnected ? (
              <>
                <p className="game-connect__status game-connect__status--ok">
                  <Icon name="shield" size={16} /> Game tersambung
                  {rfidStatus?.sessionId ? ` — sesi #${rfidStatus.sessionId}` : ''}.
                </p>
                <p>{rfidStatus?.message || 'Kartu dikenali. Buka game Unity dan sesi akan tersambung.'}</p>
              </>
            ) : rfidExpired ? (
              <>
                <p className="game-connect__status game-connect__status--warn">
                  <Icon name="alert" size={16} /> Waktu tap RFID habis.
                </p>
                <p>{rfidStatus?.message || 'Mulai lagi lalu tempelkan kartu sebelum waktu habis.'}</p>
              </>
            ) : (
              <>
                <p className="game-connect__status">
                  <Icon name="time" size={16} /> Menunggu kartu ditempel…
                </p>
                <p>
                  Dekatkan kartu ke reader. Jangan tutup halaman ini. Setelah kartu terbaca, game
                  Unity akan tersambung otomatis.
                </p>
              </>
            )}
          </div>
        </div>
      )}

      {mode === 'rfid' && (
        <>
          {rfidError && <p className="game-connect__error">{rfidError}</p>}
          <button
            className="secondary-button game-connect__button"
            disabled={rfidLoading}
            onClick={listen ? stopRfidListen : startRfidListen}
            type="button"
          >
            {rfidLoading ? (
              <span className="button-spinner" />
            ) : (
              <Icon name={listen ? 'close' : 'rfid'} size={17} />
            )}
            <span>
              {listen
                ? rfidConnected || rfidExpired
                  ? 'Selesai'
                  : 'Batalkan'
                : 'Mulai Tap RFID'}
            </span>
          </button>
        </>
      )}
    </section>
  )
}
