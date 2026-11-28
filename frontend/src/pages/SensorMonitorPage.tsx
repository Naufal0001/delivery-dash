import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { PeriodFilterBar } from '../components/PeriodFilterBar'
import { StatCard } from '../components/StatCard'
import { DailyBarChart } from '../components/charts/DailyBarChart'
import { TrendLineChart } from '../components/charts/TrendLineChart'
import { ZoneDonutChart } from '../components/charts/ZoneDonutChart'
import { fetchAdminUsersApi } from '../services/adminService'
import { fetchSensorDetailApi } from '../services/iotService'
import type { DataSourceFilter, PeriodDays, SensorDetailResponse, SensorType, ServerProfile, UserRole } from '../types'
import { formatNumber, formatSessionDate } from '../utils/formatters'

const SENSOR_META: Record<SensorType, { color: string; icon: 'heart' | 'activity' | 'weight'; thresholdLabel: string }> = {
  bpm: { color: '#b42318', icon: 'heart', thresholdLabel: 'Ambang Aman BPM' },
  rpm: { color: '#30390d', icon: 'activity', thresholdLabel: 'Referensi RPM' },
  weight: { color: '#2f6fed', icon: 'weight', thresholdLabel: 'Batas Beban Maks' },
}

export function SensorMonitorPage({
  sensorType,
  role,
}: {
  sensorType: SensorType
  role: UserRole
}) {
  const isAdmin = role === 'ADMIN'
  const [days, setDays] = useState<PeriodDays>(7)
  const [source, setSource] = useState<DataSourceFilter>('ALL')
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null)
  const [users, setUsers] = useState<ServerProfile[]>([])
  const [detail, setDetail] = useState<SensorDetailResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadDetail = useCallback(async () => {
    try {
      const res = await fetchSensorDetailApi(sensorType, days, source, isAdmin ? selectedUserId : null)
      setDetail(res)
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat detail sensor')
    } finally {
      setLoading(false)
    }
  }, [sensorType, days, source, isAdmin, selectedUserId])

  useEffect(() => {
    if (!isAdmin) return
    fetchAdminUsersApi()
      .then(setUsers)
      .catch(() => {})
  }, [isAdmin])

  useEffect(() => {
    setLoading(true)
    void loadDetail()
    const timer = window.setInterval(loadDetail, 5000)
    return () => window.clearInterval(timer)
  }, [loadDetail])

  const meta = SENSOR_META[sensorType]
  const stats = detail?.stats

  return (
    <div className="cr-page">
      <div className="subpage-nav-bar">
        <div className="subpage-nav-links">
          <Link className="ghost-button" to="/dashboard">
            ← Control Room
          </Link>
          <Link className={`auth-tab ${sensorType === 'bpm' ? 'auth-tab--active' : ''}`} to="/sensor/bpm">
            Sensor BPM
          </Link>
          <Link className={`auth-tab ${sensorType === 'rpm' ? 'auth-tab--active' : ''}`} to="/sensor/rpm">
            Sensor RPM
          </Link>
          <Link className={`auth-tab ${sensorType === 'weight' ? 'auth-tab--active' : ''}`} to="/sensor/weight">
            Sensor Weight
          </Link>
        </div>
        <span className="subtle-chip">{detail?.scopeLabel ?? '-'}</span>
      </div>

      <section className="panel">
        <div className="panel__header">
          <div className="cr-tile__title">
            <span className="cr-tile__icon">
              <Icon name={meta.icon} size={22} />
            </span>
            <div>
              <p className="section-kicker">Sub-Dashboard Monitoring Sensor</p>
              <h2>{detail?.label ?? `Sensor ${sensorType.toUpperCase()}`}</h2>
            </div>
          </div>
          <button className="ghost-button" onClick={() => void loadDetail()} type="button">
            Refresh
          </button>
        </div>

        <PeriodFilterBar
          days={days}
          isAdmin={isAdmin}
          onDaysChange={setDays}
          onSourceChange={setSource}
          onUserChange={setSelectedUserId}
          selectedUserId={selectedUserId}
          source={source}
          users={users}
        />

        {error && (
          <div className="app-notice" role="alert">
            <span>{error}</span>
          </div>
        )}

        {detail?.coverage.notice && (
          <div className="coverage-banner" role="status">
            <Icon name="alert" size={18} />
            <span>{detail.coverage.notice}</span>
          </div>
        )}
      </section>

      <div className="stats-grid cr-kpi-grid">
        <StatCard
          detail={detail?.lastUpdatedAt ? formatSessionDate(detail.lastUpdatedAt) : 'Belum ada data'}
          icon={meta.icon}
          label="Nilai Terbaru"
          unit={detail?.unit ?? ''}
          value={detail?.latestValue !== null && detail?.latestValue !== undefined ? formatNumber(detail.latestValue) : '--'}
        />
        <StatCard
          detail={`Periode ${days} hari`}
          icon="activity"
          label="Rata-rata"
          unit={detail?.unit ?? ''}
          value={stats?.average !== null && stats?.average !== undefined ? formatNumber(stats.average) : '--'}
        />
        <StatCard
          detail="Nilai terendah periode"
          icon="distance"
          label="Minimum"
          unit={detail?.unit ?? ''}
          value={stats?.min !== null && stats?.min !== undefined ? formatNumber(stats.min) : '--'}
        />
        <StatCard
          detail="Nilai tertinggi periode"
          icon="flame"
          label="Maksimum"
          unit={detail?.unit ?? ''}
          value={stats?.max !== null && stats?.max !== undefined ? formatNumber(stats.max) : '--'}
        />
        <StatCard
          detail={`Live: ${stats?.liveCount ?? 0} • Import: ${stats?.importCount ?? 0}`}
          icon="report"
          label="Jumlah Data"
          unit="baris"
          value={stats ? String(stats.count) : '--'}
        />
        <StatCard
          detail={detail?.latestDeviceId ?? 'ESP32-BIKE-01'}
          icon="time"
          label="Pembaruan Terakhir"
          unit=""
          value={stats?.lastUpdatedAt ? formatSessionDate(stats.lastUpdatedAt) : '--'}
        />
      </div>

      <section className="panel">
        <div className="panel__header">
          <div>
            <p className="section-kicker">Grafik Historis</p>
            <h2>Tren Perubahan {detail?.label ?? sensorType.toUpperCase()}</h2>
          </div>
          <span className="subtle-chip">{loading ? 'Memuat…' : `${detail?.series.length ?? 0} titik`}</span>
        </div>
        <TrendLineChart
          lineColor={meta.color}
          points={detail?.series ?? []}
          threshold={detail?.threshold}
          thresholdLabel={meta.thresholdLabel}
          unit={detail?.unit ?? ''}
        />
      </section>

      <div className="cr-two-col">
        <section className="panel">
          <div className="panel__header">
            <div>
              <p className="section-kicker">Perbandingan Harian</p>
              <h2>Rata-rata per Hari</h2>
            </div>
          </div>
          <DailyBarChart
            barColor={meta.color}
            buckets={detail?.dailyBuckets ?? []}
            unit={detail?.unit ?? ''}
          />
        </section>

        <section className="panel">
          <div className="panel__header">
            <div>
              <p className="section-kicker">Distribusi Kategori</p>
              <h2>Proporsi Zona Pengukuran</h2>
            </div>
          </div>
          <ZoneDonutChart centerLabel="Pembacaan" slices={detail?.distribution ?? []} />
        </section>
      </div>

      <section className="panel">
        <div className="panel__header">
          <div>
            <p className="section-kicker">Log Pengukuran Database</p>
            <h2>Riwayat Pengukuran (Maks. 100 Terbaru)</h2>
          </div>
          <span className="subtle-chip">{detail?.records.length ?? 0} baris</span>
        </div>

        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Waktu Pencatatan</th>
                <th>Device ID</th>
                <th>Pengguna</th>
                <th>Nilai</th>
                <th>Satuan</th>
                <th>Status</th>
                <th>Sumber</th>
              </tr>
            </thead>
            <tbody>
              {(!detail || detail.records.length === 0) && (
                <tr>
                  <td colSpan={7}>Tidak ada data pengukuran pada filter ini.</td>
                </tr>
              )}
              {detail?.records.map((r) => (
                <tr key={r.logId}>
                  <td>{formatSessionDate(r.recordedAt)}</td>
                  <td>
                    <code>{r.deviceId}</code>
                  </td>
                  <td>{r.userName}</td>
                  <td>
                    <strong>{formatNumber(r.value)}</strong>
                  </td>
                  <td>{r.unit}</td>
                  <td>
                    <span className={`status-pill status-pill--${r.isValid ? 'completed' : 'abandoned'}`}>
                      {r.isValid ? 'Valid' : 'Invalid'}
                    </span>
                  </td>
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
