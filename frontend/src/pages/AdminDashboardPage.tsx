import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useLanguage } from '../i18n/LanguageContext'
import { Icon } from '../components/Icon'
import { SessionChart } from '../components/SessionChart'
import { StatCard } from '../components/StatCard'
import {
  assignUserRfidApi,
  clearUserRfidApi,
  createAdminUserApi,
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
  const [addUserOpen, setAddUserOpen] = useState(false)
  const [newUserName, setNewUserName] = useState('')
  const [newUserEmail, setNewUserEmail] = useState('')
  const [newUserPassword, setNewUserPassword] = useState('')
  const [addUserError, setAddUserError] = useState('')
  const [addUserBusy, setAddUserBusy] = useState(false)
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

  const openAddUserModal = () => {
    setNewUserName('')
    setNewUserEmail('')
    setNewUserPassword('')
    setAddUserError('')
    setAddUserOpen(true)
  }

  const closeAddUserModal = () => {
    if (addUserBusy) return
    setAddUserOpen(false)
    setAddUserError('')
  }

  const submitAddUser = async (event: FormEvent) => {
    event.preventDefault()
    const trimmedName = newUserName.trim()
    const trimmedEmail = newUserEmail.trim()
    if (!trimmedName) {
      setAddUserError(t('Nama tidak boleh kosong.', 'Name is required.'))
      return
    }
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setAddUserError(t('Masukkan alamat email yang valid.', 'Please enter a valid email address.'))
      return
    }
    if (newUserPassword.length < 6) {
      setAddUserError(t('Password minimal 6 karakter.', 'Password must be at least 6 characters.'))
      return
    }

    setAddUserBusy(true)
    setAddUserError('')
    try {
      await createAdminUserApi({
        name: trimmedName,
        email: trimmedEmail,
        password: newUserPassword,
      })
      setAddUserOpen(false)
      setTab('users')
      await refresh()
    } catch (err) {
      setAddUserError(
        err instanceof Error
          ? err.message
          : t('Gagal menambahkan user baru.', 'Failed to add new user.'),
      )
    } finally {
      setAddUserBusy(false)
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

      <main className={embedded ? 'admin-embedded-main' : 'admin-main'}>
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
                  ['sessions', `${t('Sesi', 'Sessions')} (${sessions.length})`],
                  ['users', `${t('Pengguna', 'Users')} (${users.length})`],
                  ['logs', `${t('Log Sistem', 'System Log')} (${logs.length})`],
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
            <button className="primary-button admin-add-user-btn" onClick={openAddUserModal} type="button">
              <Icon name="profile" size={16} />
              <span>{t('Tambah user', 'Add User')}</span>
            </button>
          </div>

          {tab === 'sessions' && (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>{t('Pengendara', 'Rider')}</th>
                    <th>{t('Mulai', 'Start')}</th>
                    <th>{t('Durasi', 'Duration')}</th>
                    <th>{t('BPM rata-rata', 'Avg BPM')}</th>
                    <th>{t('Berat rata-rata', 'Avg Weight')}</th>
                    <th>{t('Kalori', 'Calories')}</th>
                    <th>{t('Skor', 'Score')}</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {sessions.length === 0 && (
                    <tr>
                      <td colSpan={9}>{t('Belum ada sesi.', 'No sessions yet.')}</td>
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
                      <th>{t('Nama', 'Name')}</th>
                      <th>Email</th>
                      <th>RFID UID</th>
                      <th>{t('Berat / Tinggi', 'Weight / Height')}</th>
                      <th>Status</th>
                      <th>{t('Aksi', 'Actions')}</th>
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
                            {u.isActive ? t('Aktif', 'Active') : t('Nonaktif', 'Inactive')}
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
                              {u.hasRfid ? t('Ganti RFID', 'Change RFID') : t('Daftarkan RFID', 'Register RFID')}
                            </button>
                            <button
                              className="ghost-button"
                              disabled={busyId === u.id}
                              onClick={() => toggleUser(u)}
                              type="button"
                            >
                              {u.isActive ? t('Nonaktifkan', 'Deactivate') : t('Aktifkan', 'Activate')}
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
                    <p className="section-kicker">{t('Registrasi Kartu RFID', 'RFID Card Registration')}</p>
                    <h3>{rfidTarget.name}</h3>
                    <p>{rfidTarget.email}</p>
                    <p className="rfid-admin-panel__hint">
                      {t(
                        'Tap kartu ke reader. UID akan terisi otomatis, lalu klik Simpan.',
                        'Tap card on the reader. UID will fill automatically, then click Save.',
                      )}
                    </p>
                  </div>
                  <div className="auth-form">
                    <label htmlFor="admin-rfid-uid">{t('UID Kartu RFID', 'RFID Card UID')}</label>
                    <input
                      id="admin-rfid-uid"
                      onChange={(e) => {
                        setRfidUidInput(e.target.value)
                        setRfidStatus('')
                      }}
                      placeholder={t('Contoh: A1B2C3D4', 'Example: A1B2C3D4')}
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
                        {rfidBusy ? t('Menyimpan…', 'Saving…') : t('Simpan', 'Save')}
                      </button>
                      {rfidTarget.hasRfid && (
                        <button
                          className="ghost-button"
                          disabled={rfidBusy}
                          onClick={() => void clearRfid()}
                          type="button"
                        >
                          {t('Hapus', 'Remove')}
                        </button>
                      )}
                      <button
                        className="ghost-button"
                        disabled={rfidBusy}
                        onClick={closeRfidPanel}
                        type="button"
                      >
                        {t('Tutup', 'Close')}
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
                    <th>{t('Waktu', 'Time')}</th>
                    <th>{t('Tipe', 'Type')}</th>
                    <th>{t('Pesan', 'Message')}</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.length === 0 && (
                    <tr>
                      <td colSpan={3}>{t('Belum ada kejadian tercatat.', 'No events recorded yet.')}</td>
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

      {addUserOpen && (
        <div className="admin-modal-backdrop" onClick={closeAddUserModal} role="presentation">
          <div
            aria-labelledby="add-user-modal-title"
            aria-modal="true"
            className="admin-modal"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
          >
            <div className="admin-modal__header">
              <h2 id="add-user-modal-title">{t('Tambah User Baru', 'Add New User')}</h2>
              <button
                aria-label={t('Tutup', 'Close')}
                className="icon-button"
                disabled={addUserBusy}
                onClick={closeAddUserModal}
                type="button"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            <form className="auth-form" onSubmit={submitAddUser}>
              <label htmlFor="admin-new-name">{t('Nama', 'Name')}</label>
              <input
                autoFocus
                id="admin-new-name"
                onChange={(e) => {
                  setNewUserName(e.target.value)
                  if (addUserError) setAddUserError('')
                }}
                placeholder={t('Masukkan nama lengkap', 'Enter full name')}
                required
                type="text"
                value={newUserName}
              />

              <label htmlFor="admin-new-email">Email</label>
              <input
                id="admin-new-email"
                onChange={(e) => {
                  setNewUserEmail(e.target.value)
                  if (addUserError) setAddUserError('')
                }}
                placeholder="nama@email.com"
                required
                type="email"
                value={newUserEmail}
              />

              <label htmlFor="admin-new-password">{t('Password', 'Password')}</label>
              <input
                id="admin-new-password"
                minLength={6}
                onChange={(e) => {
                  setNewUserPassword(e.target.value)
                  if (addUserError) setAddUserError('')
                }}
                placeholder={t('Minimal 6 karakter', 'Minimum 6 characters')}
                required
                type="password"
                value={newUserPassword}
              />

              {addUserError && (
                <p className="auth-message auth-message--error" role="alert">
                  {addUserError}
                </p>
              )}

              <div className="admin-modal__actions">
                <button
                  className="ghost-button"
                  disabled={addUserBusy}
                  onClick={closeAddUserModal}
                  type="button"
                >
                  {t('Batal', 'Cancel')}
                </button>
                <button className="primary-button" disabled={addUserBusy} type="submit">
                  {addUserBusy ? t('Menyimpan…', 'Saving…') : t('Simpan User', 'Save User')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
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
