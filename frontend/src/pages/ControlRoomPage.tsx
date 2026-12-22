import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { translateScopeLabel, useLanguage, type Language } from '../i18n/LanguageContext'
import { Icon } from '../components/Icon'
import { MiniSparkline } from '../components/charts/MiniSparkline'
import { fetchAdminUsersApi, forceStopSessionApi } from '../services/adminService'
import { fetchIotOverviewApi } from '../services/iotService'
import type { IotAlert, IotOverview, OverviewSensorPanel, ServerProfile, UserRole } from '../types'
import { formatNumber, formatSessionDate, formatStopwatch, formatDistance } from '../utils/formatters'

const POLL_MS = 3000

function getStatusBadge(lang: Language): Record<string, { label: string; cls: string }> {
  const id = lang === 'id'
  return {
    NORMAL: { label: 'Normal', cls: 'cr-pill--ok' },
    IDLE: { label: id ? 'Siaga' : 'Standby', cls: 'cr-pill--neutral' },
    WARNING: { label: id ? 'Waspada' : 'Warning', cls: 'cr-pill--warn' },
    CRITICAL: { label: id ? 'Melebihi Batas' : 'Critical', cls: 'cr-pill--danger' },
    NO_DATA: { label: id ? 'Belum Ada Data' : 'No Data Yet', cls: 'cr-pill--neutral' },
  }
}

function getSensorTileLabel(sensorType: string, fallback: string, lang: Language): string {
  const id = lang === 'id'
  if (sensorType === 'bpm') return id ? 'Detak Jantung (BPM)' : 'Heart Rate (BPM)'
  if (sensorType === 'rpm') return id ? 'Putaran Roller (RPM)' : 'Roller Speed (RPM)'
  if (sensorType === 'weight') return id ? 'Sensor Berat (Weight)' : 'Weight Sensor'
  return fallback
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
  onAlertsChange?: (alerts: IotAlert[]) => void
  onMqttChange?: (connected: boolean, enabled: boolean) => void
}) {
  const { lang, t } = useLanguage()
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
      onAlertsChange?.(data.alerts)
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
            <p className="section-kicker">
              {t('Ruang Kontrol IoT • Satu Domain Terintegrasi', 'IoT Control Room • Integrated Domain')}
            </p>
            <h2>{overview?.projectName ?? 'DeliveryDash IoT Control Room'}</h2>
            <p className="cr-subtitle">
              {t(
                'Pusat pemantauan real-time BPM, RPM, Weight, serta pengendalian keselamatan Buzzer.',
                'Real-time monitoring hub for BPM, RPM, Weight, and Buzzer safety control.',
              )}{' '}
              {t('Cakupan', 'Scope')}: <strong>{translateScopeLabel(overview?.scopeLabel, lang)}</strong>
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
                ? `#${active.sessionId} • ${active.userName} (${formatStopwatch(elapsedSec)}) • ${t("Jarak", "Distance")} ${formatDistance(active.distanceM)}`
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
                <p className="section-kicker">{t('Aktuator Keselamatan', 'Safety Actuator')}</p>
                <h3>{t('Kontrol Buzzer', 'Buzzer Control')}</h3>
              </div>
            </div>
            <span className={`cr-pill ${control?.buzzerState === 'ON' ? 'cr-pill--danger' : 'cr-pill--ok'}`}>
              {control?.buzzerState === 'ON' ? 'BUZZER ON' : 'BUZZER OFF'}
            </span>
          </div>

          <div className="cr-tile__metrics">
            <div className="cr-kv">
              <span>{t('Mode Operasi', 'Operation Mode')}</span>
              <strong>{control?.automationMode ?? '--'}</strong>
            </div>
            <div className="cr-kv">
              <span>{t('Ambang Batas BPM', 'BPM Threshold')}</span>
              <strong>{control ? `${control.effectiveBpmThreshold} BPM` : '--'}</strong>
            </div>
            <div className="cr-kv">
              <span>{t('Status Perintah Terakhir', 'Last Command Status')}</span>
              <strong>{control?.lastCommand?.status ?? t('Belum ada', 'None yet')}</strong>
            </div>
            <div className="cr-kv">
              <span>{t('Batas Berat', 'Weight Limit')}</span>
              <strong>{control ? `${control.maxWeightKg} kg` : '--'}</strong>
            </div>
          </div>

          <div className="cr-tile__foot">
            <small>
              {control?.lastCommand
                ? `${control.lastCommand.command} (${control.lastCommand.mode}) • ${formatSessionDate(control.lastCommand.createdAt)}`
                : t('Otomatis aktif bila BPM melewati batas aman', 'Automatically activates when BPM exceeds safe limit')}
            </small>
            {isAdmin ? (
              <Link className="cr-detail-link" to="/control">
                {t('Kelola Kontrol', 'Manage Control')}
              </Link>
            ) : (
              <span className="cr-readonly-tag">{t('Dikelola Admin', 'Managed by Admin')}</span>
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
                <p className="section-kicker">{t('Pengolahan & Ekspor', 'Processing & Export')}</p>
                <h3>{t('Laporan & Data', 'Reports & Data')}</h3>
              </div>
            </div>
            <span className="cr-pill cr-pill--neutral">
              {overview?.dataSummary.recentSampleCount ?? 0} {t('sampel', 'samples')}
            </span>
          </div>

          <div className="cr-tile__metrics">
            <div className="cr-kv">
              <span>{t('Data Live Sensor', 'Live Sensor Data')}</span>
              <strong>{overview?.dataSummary.liveCount ?? 0} {t('baris', 'rows')}</strong>
            </div>
            <div className="cr-kv">
              <span>{t('Data Hasil Import', 'Imported Data')}</span>
              <strong>{overview?.dataSummary.importCount ?? 0} {t('baris', 'rows')}</strong>
            </div>
            <div className="cr-kv">
              <span>{t('Pembaruan Terakhir', 'Last Updated')}</span>
              <strong>{formatSessionDate(overview?.dataSummary.lastUpdatedAt)}</strong>
            </div>
            <div className="cr-kv">
              <span>{t('Fitur Tersedia', 'Available Features')}</span>
              <strong>{isAdmin ? 'Excel, CSV, Import, PDF' : 'Excel, CSV, PDF'}</strong>
            </div>
          </div>

          <div className="cr-tile__foot">
            <small>{t('Filter periode 1, 3, 7, 14, dan 30 hari tersedia', '1, 3, 7, 14, and 30-day period filters available')}</small>
            <Link className="cr-detail-link" to="/report">
              {t('Buka Laporan', 'Open Reports')}
            </Link>
          </div>
        </article>
      </section>

      {/* Cuplikan Data Terkini dari Database */}
      <section className="panel">
        <div className="panel__header cr-recent-header">
          <div>
            <p className="section-kicker">{t('Telemetri Live & Import', 'Live & Imported Telemetry')}</p>
            <h2>{t('Cuplikan Pembacaan Sensor Terkini', 'Recent Sensor Readings')}</h2>
          </div>
          <Link className="ghost-button cr-export-link" to="/report">
            {t('Lihat Semua & Ekspor', 'View All & Export')}
          </Link>
        </div>

        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>{t('Waktu', 'Time')}</th>
                <th>{t('Perangkat', 'Device')}</th>
                <th>{t('Pengguna', 'User')}</th>
                <th>BPM</th>
                <th>RPM</th>
                <th>{t('Berat', 'Weight')}</th>
                <th>{t('Sumber', 'Source')}</th>
              </tr>
            </thead>
            <tbody>
              {(!overview || overview.recentReadings.length === 0) && (
                <tr>
                  <td colSpan={7}>
                    {t('Belum ada pembacaan sensor tersimpan di database.', 'No sensor readings saved in the database yet.')}
                  </td>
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
  const { lang, t } = useLanguage()
  const statusMap = getStatusBadge(lang)
  const badge = statusMap[panel.status] ?? statusMap.NO_DATA
  const color = SPARK_COLOR[panel.sensorType] ?? '#30390d'
  const iconName = panel.sensorType === 'bpm' ? 'heart' : panel.sensorType === 'rpm' ? 'activity' : 'weight'
  const tileLabel = getSensorTileLabel(panel.sensorType, panel.label, lang)

  return (
    <article className="panel cr-tile cr-tile--sensor">
      <div className="cr-tile__head">
        <div className="cr-tile__title">
          <span className="cr-tile__icon">
            <Icon name={iconName} size={20} />
          </span>
          <div>
            <p className="section-kicker">{panel.deviceId}</p>
            <h3>{tileLabel}</h3>
          </div>
        </div>
        <span className={`cr-pill ${badge.cls}`}>{badge.label}</span>
      </div>

      <div className="cr-tile__value-row">
        <div className="cr-tile__value">
          <strong>{panel.latestValue !== null ? formatNumber(panel.latestValue) : '--'}</strong>
          <span>{panel.unit}</span>
        </div>
        {panel.sensorType === 'rpm' && panel.speedKmh != null && (
          <span className="subtle-chip">≈ {panel.speedKmh.toFixed(1)} km/h</span>
        )}
        {panel.threshold !== null && (
          <span className="subtle-chip">
            {t('Batas', 'Limit')}: {panel.threshold} {panel.unit}
          </span>
        )}
      </div>

      <MiniSparkline color={color} points={panel.sparkline} />

      <div className="cr-tile__foot">
        <small>
          {panel.recordedAt
            ? `${t('Pembaruan', 'Updated')}: ${formatSessionDate(panel.recordedAt)}`
            : t('Menunggu data sensor', 'Waiting for sensor data')}
          {panel.dataSource ? ` • ${panel.dataSource}` : ''}
        </small>
        <Link className="cr-detail-link" to={`/sensor/${panel.sensorType}`}>
          Detail
        </Link>
      </div>
    </article>
  )
}
