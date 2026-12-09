import { useCallback, useEffect, useRef, useState } from 'react'
import { useLanguage } from '../i18n/LanguageContext'
import { Icon } from '../components/Icon'
import { SessionChart } from '../components/SessionChart'
import { StatCard } from '../components/StatCard'
import {
  assignUserRfidApi,
  clearUserRfidApi,
  fetchAdminOverviewApi,
  fetchAdminSessionsApi,
  fetchAdminUsersApi,
  fetchLatestRfidScanApi,
  fetchSystemLogsApi,
  forceStopSessionApi,
  setUserActiveApi,
} from '../services/adminService'
import type { AdminOverview, AuthUser, ServerProfile, SessionSummary, SystemLogEntry } from '../types'
import {
  formatNumber,
  formatSessionDate,
  formatStopwatch,
  STATUS_LABEL,
} from '../utils/formatters'

const REFRESH_INTERVAL_MS = 5000
type Tab = 'sessions' | 'users' | 'logs'

export function AdminDashboardPage({
  admin,
  onLogout,
  embedded = false,
}: {
  admin: AuthUser
  onLogout: () => void
  embedded?: boolean
}) {
  const { t } = useLanguage()
  const [overview, setOverview] = useState<AdminOverview | null>(null)
  const [sessions, setSessions] = useState<SessionSummary[]>([])
  const [users, setUsers] = useState<ServerProfile[]>([])
  const [logs, setLogs] = useState<SystemLogEntry[]>([])
  const [tab, setTab] = useState<Tab>('sessions')
  const [openSessionId, setOpenSessionId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState<number | null>(null)
  const [rfidTarget, setRfidTarget] = useState<ServerProfile | null>(null)
  const [rfidUidInput, setRfidUidInput] = useState('')
  const [rfidStatus, setRfidStatus] = useState('')
  const [rfidBusy, setRfidBusy] = useState(false)
  const rfidLastScanIdRef = useRef(0)
  const rfidReadyRef = useRef(false)

  const refresh = useCallback(async () => {
    try {
      const [o, s, u, l] = await Promise.all([
        fetchAdminOverviewApi(),
        fetchAdminSessionsApi(),
        fetchAdminUsersApi(),
        fetchSystemLogsApi(),
      ])
      setOverview(o)
      setSessions(s)
      setUsers(u)
      setLogs(l)
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data admin')
    }
  }, [])

  useEffect(() => {
    void refresh()
    const timer = window.setInterval(refresh, REFRESH_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [refresh])

  const forceStop = async (sessionId: number) => {
    if (!window.confirm(`Akhiri paksa sesi #${sessionId}?`)) return
    setBusyId(sessionId)
    try {
      await forceStopSessionApi(sessionId)
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengakhiri sesi')
    } finally {
      setBusyId(null)
    }
  }

  const toggleUser = async (user: ServerProfile) => {
    setBusyId(user.id)
    try {
      const updated = await setUserActiveApi(user.id, !user.isActive)
      setUsers((list) => list.map((u) => (u.id === updated.id ? updated : u)))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah status user')
    } finally {
      setBusyId(null)
    }
  }

  const openRfidPanel = async (user: ServerProfile) => {
    rfidReadyRef.current = false
    setRfidUidInput(user.rfidUid ?? '')
    setRfidStatus('Tempelkan kartu RFID baru, atau ketik UID secara manual.')
    try {
      const latest = await fetchLatestRfidScanApi(0)
      if (latest) rfidLastScanIdRef.current = latest.scanId
    } catch {
      // abaikan; panel tetap bisa memakai input manual
    }
    rfidReadyRef.current = true
    setRfidTarget(user)
  }

  const closeRfidPanel = () => {
    rfidReadyRef.current = false
    setRfidTarget(null)
    setRfidUidInput('')
    setRfidStatus('')
  }

  // Saat panel registrasi terbuka: dengarkan scan baru dari MQTT.
  useEffect(() => {
    if (!rfidTarget || !rfidReadyRef.current) return
    let cancelled = false
    const poll = async () => {
      try {
        const scan = await fetchLatestRfidScanApi(rfidLastScanIdRef.current)
        if (cancelled || !scan) return
        rfidLastScanIdRef.current = scan.scanId
        setRfidUidInput(scan.rfidUid)
        setRfidStatus(`Kartu terdeteksi: ${scan.rfidUid}. Klik Simpan untuk mendaftarkan.`)
      } catch {
        // abaikan gangguan jaringan sesaat
      }
    }
    const timer = window.setInterval(poll, 1000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [rfidTarget])

  const saveRfid = async () => {
    if (!rfidTarget) return
    const uid = rfidUidInput.trim()
    if (!uid) {
      setRfidStatus('UID tidak boleh kosong.')
      return
    }
    setRfidBusy(true)
    try {
      const updated = await assignUserRfidApi(rfidTarget.id, uid)
      setUsers((list) => list.map((u) => (u.id === updated.id ? updated : u)))
      setRfidTarget(updated)
      setRfidUidInput(updated.rfidUid ?? '')
      setRfidStatus(`Kartu ${updated.rfidUid} tersimpan untuk ${updated.name}.`)
    } catch (err) {
      setRfidStatus(err instanceof Error ? err.message : 'Gagal menyimpan RFID')
    } finally {
      setRfidBusy(false)
    }
  }

  const clearRfid = async () => {
    if (!rfidTarget) return
    if (!window.confirm(`Hapus kartu RFID dari ${rfidTarget.name}?`)) return
    setRfidBusy(true)
    try {
      const updated = await clearUserRfidApi(rfidTarget.id)
      setUsers((list) => list.map((u) => (u.id === updated.id ? updated : u)))
      setRfidTarget(updated)
      setRfidUidInput('')
      setRfidStatus('Kartu RFID dilepas.')
    } catch (err) {
      setRfidStatus(err instanceof Error ? err.message : 'Gagal menghapus RFID')
    } finally {
      setRfidBusy(false)
    }
  }

  const mqtt = overview?.mqtt
  const active = overview?.activeSession ?? null

  return (
    <div className={embedded ? 'cr-page' : 'app-content admin-shell'}>
      {!embedded && (
        <header className="topbar">
          <div className="topbar__leading">
            <span className="brand-mark">
              <Icon name="bike" size={22} />
            </span>
            <h1>{t('Panel Admin', 'Admin Panel')}</h1>
          </div>
          <div className="topbar__actions">
            <span className="subtle-chip">{admin.name}</span>
            <button className="logout-button" onClick={onLogout} type="button">
              <Icon name="logout" size={18} />
              <span>{t('Keluar', 'Logout')}</span>
            </button>
          </div>
        </header>
      )}

      <main className={embedded ? '' : 'admin-main'}>
        {error && (
          <div className="app-notice" role="alert">
            <span>{error}</span>
            <button aria-label={t('Tutup pesan', 'Close message')} onClick={() => setError('')} type="button">
              ×
            </button>
          </div>
        )}

        <div className="stats-grid">
          <StatCard
            detail={t('Akun pengendara terdaftar', 'Registered rider accounts')}
            icon="profile"
            label={t('Pengguna', 'Users')}
            unit=""
            value={overview ? String(overview.totalUsers) : '--'}
          />
          <StatCard
            detail={overview ? `${overview.abandonedSessions} ${t('ditutup otomatis', 'auto-closed')}` : '-'}
            icon="history"
            label={t('Sesi', 'Sessions')}
            unit=""
            value={overview ? String(overview.totalSessions) : '--'}
          />
          <StatCard
            detail={t('Sesi selesai normal', 'Completed normally')}
            icon="score"
            label={t('Selesai', 'Completed')}
            unit=""
            value={overview ? String(overview.completedSessions) : '--'}
          />
          <StatCard
            detail={mqtt ? `Master: ${mqtt.masterStatus}` : '-'}
            icon="activity"
            label="MQTT"
            unit=""
            value={!mqtt ? '--' : !mqtt.enabled ? 'Off' : mqtt.mqttConnected ? 'Online' : 'Offline'}
          />
          <StatCard
            detail={mqtt?.lastMessageAt ? `${t('Terakhir', 'Last')} ${formatSessionDate(mqtt.lastMessageAt)}` : t('Belum ada data', 'No data yet')}
            icon="heart"
            label={t('Data sensor', 'Sensor data')}
            unit="msg"
            value={mqtt ? String(mqtt.messageCount) : '--'}
          />
        </div>

        <section className={`session-card session-card--compact ${active ? 'session-card--active' : ''}`}>
          <div className="session-card__indicator">
            <span className={`status-dot ${active ? 'status-dot--active' : 'status-dot--neutral'}`} />
          </div>
          <div className="session-card__content">
            <p className="section-kicker">{t('Status sepeda', 'Bike status')}</p>
            <h2>
              {active
                ? t(`Dipakai ${active.userName} (sesi #${active.sessionId})`, `In use by ${active.userName} (session #${active.sessionId})`)
                : t('Sepeda tersedia', 'Bike available')}
            </h2>
            <p>
              {active
                ? t(
                    `Mulai ${formatSessionDate(active.startTime)}. Akhiri paksa jika pengendara lupa menekan Stop.`,
                    `Started ${formatSessionDate(active.startTime)}. Force stop if rider forgot to press Stop.`,
                  )
                : t('Tidak ada sesi aktif.', 'No active session.')}
            </p>
          </div>
          {active && (
            <button
              className="danger-button"
              disabled={busyId === active.sessionId}
              onClick={() => forceStop(active.sessionId)}
              type="button"
            >
              {t('Akhiri paksa', 'Force stop')}
            </button>
          )}
        </section>

        <section className="panel">
          <div className="panel__header">
            <div className="admin-tabs" role="tablist">
              {(
                [
                  ['sessions', `Sesi (${sessions.length})`],
                  ['users', `Users (${users.length})`],
                  ['logs', `System log (${logs.length})`],
                ] as Array<[Tab, string]>
              ).map(([key, label]) => (
                <button
                  aria-selected={tab === key}
                  className={tab === key ? 'auth-tab auth-tab--active' : 'auth-tab'}
                  key={key}
                  onClick={() => setTab(key)}
                  role="tab"
                  type="button"
                >
                  {label}
                </button>
              ))}
            </div>
            <span className="subtle-chip">Auto-refresh 5 dtk</span>
          </div>

          {tab === 'sessions' && (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Rider</th>
                    <th>Mulai</th>
                    <th>Durasi</th>
                    <th>BPM rata2</th>
                    <th>Weight rata2</th>
                    <th>Kalori</th>
                    <th>Skor</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {sessions.length === 0 && (
                    <tr>
                      <td colSpan={9}>Belum ada sesi.</td>
                    </tr>
                  )}
                  {sessions.map((s) => (
                    <SessionRow
                      key={s.sessionId}
                      onToggle={() => setOpenSessionId(openSessionId === s.sessionId ? null : s.sessionId)}
                      open={openSessionId === s.sessionId}
                      session={s}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'users' && (
            <>
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Nama</th>
                      <th>Email</th>
                      <th>RFID UID</th>
                      <th>Berat / Tinggi</th>
                      <th>Status</th>
                      <th>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u) => (
                      <tr key={u.id}>
                        <td>{u.name}</td>
                        <td>{u.email}</td>
                        <td>{u.rfidUid ?? '-'}</td>
                        <td>
                          {formatNumber(u.weightKg, 'kg')} / {formatNumber(u.heightCm, 'cm')}
                        </td>
                        <td>
                          <span className={`status-pill status-pill--${u.isActive ? 'completed' : 'abandoned'}`}>
                            {u.isActive ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </td>
                        <td>
                          <div className="admin-actions">
                            <button
                              className="ghost-button"
                              disabled={busyId === u.id}
                              onClick={() => void openRfidPanel(u)}
                              type="button"
                            >
                              {u.hasRfid ? 'Ganti RFID' : 'Daftarkan RFID'}
                            </button>
                            <button
                              className="ghost-button"
                              disabled={busyId === u.id}
                              onClick={() => toggleUser(u)}
                              type="button"
                            >
                              {u.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {rfidTarget && (
                <div className="rfid-admin-panel">
                  <div>
                    <p className="section-kicker">Registrasi Kartu RFID</p>
                    <h3>{rfidTarget.name}</h3>
                    <p>{rfidTarget.email}</p>
                    <p className="rfid-admin-panel__hint">
                      Tap kartu ke reader. UID akan terisi otomatis, lalu klik Simpan.
                    </p>
                  </div>
                  <div className="auth-form">
                    <label htmlFor="admin-rfid-uid">UID Kartu RFID</label>
                    <input
                      id="admin-rfid-uid"
                      onChange={(e) => {
                        setRfidUidInput(e.target.value)
                        setRfidStatus('')
                      }}
                      placeholder="Contoh: A1B2C3D4"
                      value={rfidUidInput}
                    />
                    {rfidStatus && (
                      <p className="auth-message auth-message--notice" role="status">
                        {rfidStatus}
                      </p>
                    )}
                    <div className="admin-actions">
                      <button
                        className="primary-button"
                        disabled={rfidBusy}
                        onClick={() => void saveRfid()}
                        type="button"
                      >
                        {rfidBusy ? 'Menyimpan…' : 'Simpan'}
                      </button>
                      {rfidTarget.hasRfid && (
                        <button
                          className="ghost-button"
                          disabled={rfidBusy}
                          onClick={() => void clearRfid()}
                          type="button"
                        >
                          Hapus
                        </button>
                      )}
                      <button
                        className="ghost-button"
                        disabled={rfidBusy}
                        onClick={closeRfidPanel}
                        type="button"
                      >
                        Tutup
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {tab === 'logs' && (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Waktu</th>
                    <th>Tipe</th>
                    <th>Pesan</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.length === 0 && (
                    <tr>
                      <td colSpan={3}>Belum ada kejadian tercatat.</td>
                    </tr>
                  )}
                  {logs.map((l) => (
                    <tr key={l.logId}>
                      <td>{formatSessionDate(l.timestamp)}</td>
                      <td>
                        <code>{l.errorType}</code>
                      </td>
                      <td className="admin-table__message">{l.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  )
}

function SessionRow({
  session: s,
  open,
  onToggle,
}: {
  session: SessionSummary
  open: boolean
  onToggle: () => void
}) {
  return (
    <>
      <tr aria-expanded={open} className="admin-table__clickable" onClick={onToggle}>
        <td>{s.sessionId}</td>
        <td>{s.userName}</td>
        <td>{formatSessionDate(s.startTime)}</td>
        <td>{s.status === 'active' ? '—' : formatStopwatch(s.durationSec ?? 0)}</td>
        <td>{formatNumber(s.avgBpm)}</td>
        <td>{formatNumber(s.avgWeightKg ?? s.weightKg, 'kg')}</td>
        <td>{formatNumber(s.caloriesKcal, 'kcal')}</td>
        <td>{formatNumber(s.totalScore)}</td>
        <td>
          <span className={`status-pill status-pill--${s.status}`}>{STATUS_LABEL[s.status] ?? s.status}</span>
        </td>
      </tr>
      {open && (
        <tr className="admin-table__detail">
          <td colSpan={9}>
            <SessionChart sessionId={s.sessionId} />
          </td>
        </tr>
      )}
    </>
  )
}
