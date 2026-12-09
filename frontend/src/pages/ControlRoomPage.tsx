import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLanguage } from '../i18n/LanguageContext'
import { Icon } from '../components/Icon'
import { MiniSparkline } from '../components/charts/MiniSparkline'
import { fetchAdminUsersApi, forceStopSessionApi } from '../services/adminService'
import { fetchIotOverviewApi } from '../services/iotService'
import type { IotOverview, OverviewSensorPanel, ServerProfile, UserRole } from '../types'
import { formatNumber, formatSessionDate, formatStopwatch, rpmToKmh } from '../utils/formatters'

const POLL_MS = 3000

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  NORMAL: { label: 'Normal', cls: 'cr-pill--ok' },
  IDLE: { label: 'Standby', cls: 'cr-pill--neutral' },
  WARNING: { label: 'Waspada', cls: 'cr-pill--warn' },
  CRITICAL: { label: 'Melebihi Batas', cls: 'cr-pill--danger' },
  NO_DATA: { label: 'Belum Ada Data', cls: 'cr-pill--neutral' },
}

const SPARK_COLOR: Record<string, string> = {
  bpm: '#b42318',
  rpm: '#30390d',
  weight: '#2f6fed',
}

export function ControlRoomPage({
  role,
  activeSessionId,
  workoutStartedAt,
  workoutBusy,
  onToggleWorkout,
  onAlertsChange,
  onMqttChange,
}: {
  role: UserRole
  activeSessionId: number | null
  workoutStartedAt: number | null
  workoutBusy: boolean
  onToggleWorkout: () => void
  onAlertsChange?: (count: number) => void
  onMqttChange?: (connected: boolean, enabled: boolean) => void
}) {
  const { t } = useLanguage()
  const isAdmin = role === 'ADMIN'
  const [overview, setOverview] = useState<IotOverview | null>(null)
  const [users, setUsers] = useState<ServerProfile[]>([])
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [now, setNow] = useState(() => Date.now())
  const [stoppingAdmin, setStoppingAdmin] = useState(false)

  const loadOverview = useCallback(async () => {
    try {
      const data = await fetchIotOverviewApi(isAdmin ? selectedUserId : null)
      setOverview(data)
      setError('')
      onAlertsChange?.(data.alerts.length)
      onMqttChange?.(data.mqtt.mqttConnected, data.mqtt.enabled)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data Control Room')
    }
  }, [isAdmin, selectedUserId, onAlertsChange, onMqttChange])

  useEffect(() => {
    if (!isAdmin) return
    fetchAdminUsersApi()
      .then(setUsers)
      .catch(() => {})
  }, [isAdmin])

  useEffect(() => {
    void loadOverview()
    const timer = window.setInterval(loadOverview, POLL_MS)
    return () => window.clearInterval(timer)
  }, [loadOverview])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const handleAdminForceStop = async (sessionId: number) => {
    if (!window.confirm(`Akhiri paksa sesi #${sessionId}?`)) return
    setStoppingAdmin(true)
    try {
      await forceStopSessionApi(sessionId)
      await loadOverview()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengakhiri sesi')
    } finally {
      setStoppingAdmin(false)
    }
  }

  const active = overview?.activeSession ?? null
  const sessionStartedMs = workoutStartedAt ?? (active?.startTime ? new Date(active.startTime).getTime() : null)
  const elapsedSec =
    active && sessionStartedMs && !Number.isNaN(sessionStartedMs)
      ? Math.max(0, Math.floor((now - sessionStartedMs) / 1000))
      : 0

  const control = overview?.controlSummary
  const mqtt = overview?.mqtt

  return (
    <div className="cr-page">
      {error && (
        <div className="app-notice" role="alert">
          <span>{error}</span>
          <button aria-label="Tutup pesan" onClick={() => setError('')} type="button">
            ×
          </button>
        </div>
      )}

      {/* Header Project & Perangkat */}
      <section className="panel cr-header-panel">
        <div className="cr-header-panel__main">
          <div>
            <p className="section-kicker">IoT Control Room • Satu Domain Terintegrasi</p>
            <h2>{overview?.projectName ?? 'DeliveryDash IoT Control Room'}</h2>
            <p className="cr-subtitle">
              Pusat pemantauan real-time BPM, RPM, Weight, serta pengendalian keselamatan Buzzer.
              {' '}Cakupan: <strong>{overview?.scopeLabel ?? '-'}</strong>
            </p>
          </div>

          <div className="cr-header-panel__controls">
            {isAdmin && (
              <label className="inline-select">
                <span>{t('Filter Pengendara', 'Filter Rider')}</span>
                <select
                  value={selectedUserId ?? ''}
                  onChange={(e) => setSelectedUserId(e.target.value ? Number(e.target.value) : null)}
                >
                  <option value="">{t('Semua Pengguna', 'All Users')}</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {!isAdmin && (
              <button
                className={`workout-session-button cr-workout-btn ${activeSessionId ? 'workout-session-button--stop' : ''}`}
                disabled={workoutBusy}
                onClick={onToggleWorkout}
                type="button"
              >
                {workoutBusy ? (
                  <span className="button-spinner" />
                ) : (
                  <Icon name={activeSessionId ? 'close' : 'bike'} size={18} />
                )}
                <span>{workoutBusy ? t('Memproses…', 'Processing…') : activeSessionId ? t('Hentikan Latihan', 'Stop Workout') : t('Mulai Latihan', 'Start Workout')}</span>
              </button>
            )}
          </div>
        </div>

        <div className="cr-meta-strip">
          <div className="cr-meta-item">
            <span>{t('Status MQTT', 'MQTT Status')}</span>
            <strong>{!mqtt ? '--' : !mqtt.enabled ? 'Demo (Off)' : mqtt.mqttConnected ? 'Online' : 'Offline'}</strong>
          </div>
          <div className="cr-meta-item">
            <span>{t('Status ESP Master', 'ESP Master Status')}</span>
            <strong>{mqtt?.masterStatus ?? '--'}</strong>
          </div>
          <div className="cr-meta-item">
            <span>{t('Sesi Sepeda', 'Cycling Session')}</span>
            <strong>
              {active
                ? `#${active.sessionId} • ${active.userName} (${formatStopwatch(elapsedSec)})`
                : t('Siaga / Tersedia', 'Standby / Available')}
            </strong>
          </div>
          <div className="cr-meta-item">
            <span>{t('Paket Telemetri', 'Telemetry Packets')}</span>
            <strong>{mqtt ? `${mqtt.messageCount} msg (${mqtt.savedToDb} ${t('tersimpan', 'saved')})` : '--'}</strong>
          </div>
          {isAdmin && active && (
            <div className="cr-meta-item">
              <button
                className="danger-button"
                disabled={stoppingAdmin}
                onClick={() => handleAdminForceStop(active.sessionId)}
                type="button"
              >
                {t(`Akhiri Paksa Sesi #${active.sessionId}`, `Force Stop Session #${active.sessionId}`)}
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Panel Indikator Peringatan */}
      <section className="cr-alert-strip" aria-label={t('Indikator peringatan sistem', 'System alert indicators')}>
        {overview && overview.alerts.length > 0 ? (
          overview.alerts.map((al) => (
            <div className={`cr-alert-card cr-alert-card--${al.severity.toLowerCase()}`} key={al.id}>
              <Icon name="alert" size={18} />
              <div>
                <strong>{al.title}</strong>
                <p>{al.message}</p>
              </div>
            </div>
          ))
        ) : (
          <div className="cr-alert-card cr-alert-card--ok">
            <Icon name="shield" size={18} />
            <div>
              <strong>{t('Kondisi Sistem Normal', 'System Normal')}</strong>
              <p>{t('Tidak ada pelanggaran ambang batas sensor maupun gangguan aktif saat ini.', 'No sensor threshold breaches or active faults at this time.')}</p>
            </div>
          </div>
        )}
      </section>

      {/* Grid Multi-Panel Control Room (CCTV Style) */}
      <section aria-label="Panel pemantauan sensor dan kontrol" className="cr-cctv-grid">
        {(overview?.sensors ?? []).map((panel) => (
          <SensorMonitorTile key={panel.sensorType} panel={panel} />
        ))}

        {/* Panel 4: Controlling Buzzer */}
        <article className="panel cr-tile cr-tile--wide">
          <div className="cr-tile__head">
            <div className="cr-tile__title">
              <span className="cr-tile__icon">
                <Icon name="bell" size={20} />
              </span>
              <div>
                <p className="section-kicker">Aktuator Keselamatan</p>
                <h3>Controlling Buzzer</h3>
              </div>
            </div>
            <span className={`cr-pill ${control?.buzzerState === 'ON' ? 'cr-pill--danger' : 'cr-pill--ok'}`}>
              {control?.buzzerState === 'ON' ? 'BUZZER ON' : 'BUZZER OFF'}
            </span>
          </div>

          <div className="cr-tile__metrics">
            <div className="cr-kv">
              <span>Mode Operasi</span>
              <strong>{control?.automationMode ?? '--'}</strong>
            </div>
            <div className="cr-kv">
              <span>Ambang Batas BPM</span>
              <strong>{control ? `${control.effectiveBpmThreshold} BPM` : '--'}</strong>
            </div>
            <div className="cr-kv">
              <span>Status Perintah Terakhir</span>
              <strong>{control?.lastCommand?.status ?? 'Belum ada'}</strong>
            </div>
            <div className="cr-kv">
              <span>Batas Weight</span>
              <strong>{control ? `${control.maxWeightKg} kg` : '--'}</strong>
            </div>
          </div>

          <div className="cr-tile__foot">
            <small>
              {control?.lastCommand
                ? `${control.lastCommand.command} (${control.lastCommand.mode}) • ${formatSessionDate(control.lastCommand.createdAt)}`
                : 'Otomatis aktif bila BPM melewati batas aman'}
            </small>
            {isAdmin ? (
              <Link className="cr-detail-link" to="/control">
                Kelola Kontrol →
              </Link>
            ) : (
              <span className="cr-readonly-tag">Dikelola Admin</span>
            )}
          </div>
        </article>

        {/* Panel 5: Pengolahan Data & Laporan */}
        <article className="panel cr-tile cr-tile--wide">
          <div className="cr-tile__head">
            <div className="cr-tile__title">
              <span className="cr-tile__icon">
                <Icon name="report" size={20} />
              </span>
              <div>
                <p className="section-kicker">Pengolahan &amp; Ekspor</p>
                <h3>Laporan &amp; Data</h3>
              </div>
            </div>
            <span className="cr-pill cr-pill--neutral">
              {overview?.dataSummary.recentSampleCount ?? 0} sampel
            </span>
          </div>

          <div className="cr-tile__metrics">
            <div className="cr-kv">
              <span>Data Live Sensor</span>
              <strong>{overview?.dataSummary.liveCount ?? 0} baris</strong>
            </div>
            <div className="cr-kv">
              <span>Data Hasil Import</span>
              <strong>{overview?.dataSummary.importCount ?? 0} baris</strong>
            </div>
            <div className="cr-kv">
              <span>Pembaruan Terakhir</span>
              <strong>{formatSessionDate(overview?.dataSummary.lastUpdatedAt)}</strong>
            </div>
            <div className="cr-kv">
              <span>Fitur Tersedia</span>
              <strong>{isAdmin ? 'Excel, CSV, Import, PDF' : 'Excel, CSV, PDF'}</strong>
            </div>
          </div>

          <div className="cr-tile__foot">
            <small>Filter periode 1, 3, 7, 14, dan 30 hari tersedia</small>
            <Link className="cr-detail-link" to="/report">
              Buka Laporan →
            </Link>
          </div>
        </article>
      </section>

      {/* Cuplikan Data Terkini dari Database */}
      <section className="panel">
        <div className="panel__header">
          <div>
            <p className="section-kicker">Live &amp; Imported Telemetry</p>
            <h2>Cuplikan Pembacaan Sensor Terkini</h2>
          </div>
          <Link className="ghost-button" to="/report">
            Lihat Semua &amp; Ekspor
          </Link>
        </div>

        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Waktu</th>
                <th>Perangkat</th>
                <th>Pengguna</th>
                <th>BPM</th>
                <th>RPM</th>
                <th>Weight</th>
                <th>Sumber</th>
              </tr>
            </thead>
            <tbody>
              {(!overview || overview.recentReadings.length === 0) && (
                <tr>
                  <td colSpan={7}>Belum ada pembacaan sensor tersimpan di database.</td>
                </tr>
              )}
              {overview?.recentReadings.map((r) => (
                <tr key={r.logId}>
                  <td>{formatSessionDate(r.recordedAt)}</td>
                  <td>
                    <code>{r.deviceId}</code>
                  </td>
                  <td>{r.userName}</td>
                  <td>{r.bpm !== null ? `${r.bpm} BPM` : '--'}</td>
                  <td>{r.rpm !== null ? `${r.rpm} RPM` : '--'}</td>
                  <td>{r.weightKg !== null ? `${r.weightKg} kg` : '--'}</td>
                  <td>
                    <span className={`source-badge source-badge--${r.dataSource.toLowerCase()}`}>
                      {r.dataSource}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

function SensorMonitorTile({ panel }: { panel: OverviewSensorPanel }) {
  const badge = STATUS_BADGE[panel.status] ?? STATUS_BADGE.NO_DATA
  const color = SPARK_COLOR[panel.sensorType] ?? '#30390d'
  const iconName = panel.sensorType === 'bpm' ? 'heart' : panel.sensorType === 'rpm' ? 'activity' : 'weight'

  return (
    <article className="panel cr-tile cr-tile--sensor">
      <div className="cr-tile__head">
        <div className="cr-tile__title">
          <span className="cr-tile__icon">
            <Icon name={iconName} size={20} />
          </span>
          <div>
            <p className="section-kicker">{panel.deviceId}</p>
            <h3>{panel.label}</h3>
          </div>
        </div>
        <span className={`cr-pill ${badge.cls}`}>{badge.label}</span>
      </div>

      <div className="cr-tile__value-row">
        <div className="cr-tile__value">
          <strong>{panel.latestValue !== null ? formatNumber(panel.latestValue) : '--'}</strong>
          <span>{panel.unit}</span>
        </div>
        {panel.sensorType === 'rpm' && panel.latestValue !== null && (
          <span className="subtle-chip">≈ {rpmToKmh(panel.latestValue).toFixed(1)} km/h</span>
        )}
        {panel.threshold !== null && (
          <span className="subtle-chip">
            Batas: {panel.threshold} {panel.unit}
          </span>
        )}
      </div>

      <MiniSparkline color={color} points={panel.sparkline} />

      <div className="cr-tile__foot">
        <small>
          {panel.recordedAt ? `Update: ${formatSessionDate(panel.recordedAt)}` : 'Menunggu data sensor'}
          {panel.dataSource ? ` • ${panel.dataSource}` : ''}
        </small>
        <Link className="cr-detail-link" to={`/sensor/${panel.sensorType}`}>
          Detail →
        </Link>
      </div>
    </article>
  )
}
