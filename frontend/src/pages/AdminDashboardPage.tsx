import { useCallback, useEffect, useState } from 'react'
import { Icon } from '../components/Icon'
import { SessionChart } from '../components/SessionChart'
import { StatCard } from '../components/StatCard'
import {
  fetchAdminOverviewApi,
  fetchAdminSessionsApi,
  fetchAdminUsersApi,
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
  const [overview, setOverview] = useState<AdminOverview | null>(null)
  const [sessions, setSessions] = useState<SessionSummary[]>([])
  const [users, setUsers] = useState<ServerProfile[]>([])
  const [logs, setLogs] = useState<SystemLogEntry[]>([])
  const [tab, setTab] = useState<Tab>('sessions')
  const [openSessionId, setOpenSessionId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState<number | null>(null)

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
            <div>
              <p className="topbar__eyebrow">Administrator Workspace</p>
              <h1>Admin Panel</h1>
            </div>
          </div>
          <div className="topbar__actions">
            <span className="subtle-chip">{admin.name}</span>
            <button className="logout-button" onClick={onLogout} type="button">
              <Icon name="logout" size={18} />
              <span>Logout</span>
            </button>
          </div>
        </header>
      )}

      <main className={embedded ? '' : 'admin-main'}>
        {error && (
          <div className="app-notice" role="alert">
            <span>{error}</span>
            <button aria-label="Tutup pesan" onClick={() => setError('')} type="button">
              ×
            </button>
          </div>
        )}

        <div className="stats-grid">
          <StatCard
            detail="Akun rider terdaftar"
            icon="profile"
            label="Users"
            unit=""
            value={overview ? String(overview.totalUsers) : '--'}
          />
          <StatCard
            detail={overview ? `${overview.abandonedSessions} ditutup otomatis` : '-'}
            icon="history"
            label="Sessions"
            unit=""
            value={overview ? String(overview.totalSessions) : '--'}
          />
          <StatCard
            detail="Sesi selesai normal"
            icon="score"
            label="Completed"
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
            detail={mqtt?.lastMessageAt ? `Terakhir ${formatSessionDate(mqtt.lastMessageAt)}` : 'Belum ada data'}
            icon="heart"
            label="Sensor data"
            unit="msg"
            value={mqtt ? String(mqtt.messageCount) : '--'}
          />
        </div>

        <section className={`session-card session-card--compact ${active ? 'session-card--active' : ''}`}>
          <div className="session-card__indicator">
            <span className={`status-dot ${active ? 'status-dot--active' : 'status-dot--neutral'}`} />
          </div>
          <div className="session-card__content">
            <p className="section-kicker">Status sepeda</p>
            <h2>{active ? `Dipakai ${active.userName} (sesi #${active.sessionId})` : 'Sepeda tersedia'}</h2>
            <p>
              {active
                ? `Mulai ${formatSessionDate(active.startTime)}. Akhiri paksa jika rider lupa menekan Stop.`
                : 'Tidak ada sesi aktif.'}
            </p>
          </div>
          {active && (
            <button
              className="danger-button"
              disabled={busyId === active.sessionId}
              onClick={() => forceStop(active.sessionId)}
              type="button"
            >
              Akhiri paksa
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
                    <th>Kalori</th>
                    <th>Skor</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {sessions.length === 0 && (
                    <tr>
                      <td colSpan={8}>Belum ada sesi.</td>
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
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Nama</th>
                    <th>Email</th>
                    <th>RFID</th>
                    <th>Berat / Tinggi</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td>{u.name}</td>
                      <td>{u.email}</td>
                      <td>{u.hasRfid ? 'Terdaftar' : '-'}</td>
                      <td>
                        {formatNumber(u.weightKg, 'kg')} / {formatNumber(u.heightCm, 'cm')}
                      </td>
                      <td>
                        <span className={`status-pill status-pill--${u.isActive ? 'completed' : 'abandoned'}`}>
                          {u.isActive ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td>
                        <button
                          className="ghost-button"
                          disabled={busyId === u.id}
                          onClick={() => toggleUser(u)}
                          type="button"
                        >
                          {u.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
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
        <td>{formatNumber(s.caloriesKcal, 'kcal')}</td>
        <td>{formatNumber(s.totalScore)}</td>
        <td>
          <span className={`status-pill status-pill--${s.status}`}>{STATUS_LABEL[s.status] ?? s.status}</span>
        </td>
      </tr>
      {open && (
        <tr className="admin-table__detail">
          <td colSpan={8}>
            <SessionChart sessionId={s.sessionId} />
          </td>
        </tr>
      )}
    </>
  )
}
