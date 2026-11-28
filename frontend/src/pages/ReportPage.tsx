import { useCallback, useEffect, useRef, useState } from 'react'
import { Icon } from '../components/Icon'
import { PeriodFilterBar } from '../components/PeriodFilterBar'
import { StatCard } from '../components/StatCard'
import { DailyBarChart } from '../components/charts/DailyBarChart'
import { ZoneDonutChart } from '../components/charts/ZoneDonutChart'
import { fetchAdminUsersApi } from '../services/adminService'
import {
  downloadImportTemplateApi,
  exportIotDataApi,
  fetchReportSummaryApi,
  importExcelApi,
} from '../services/iotService'
import type {
  DataSourceFilter,
  ImportResultResponse,
  PeriodDays,
  ReportSummaryResponse,
  ServerProfile,
  UserRole,
} from '../types'
import { formatNumber, formatSessionDate } from '../utils/formatters'

export function ReportPage({ role }: { role: UserRole }) {
  const isAdmin = role === 'ADMIN'
  const [sensor, setSensor] = useState<'all' | 'bpm' | 'rpm' | 'weight'>('all')
  const [days, setDays] = useState<PeriodDays>(7)
  const [source, setSource] = useState<DataSourceFilter>('ALL')
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null)
  const [users, setUsers] = useState<ServerProfile[]>([])
  const [report, setReport] = useState<ReportSummaryResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [busyAction, setBusyAction] = useState('')
  const [importResult, setImportResult] = useState<ImportResultResponse | null>(null)
  const [error, setError] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)

  const loadReport = useCallback(async () => {
    setLoading(true)
    try {
      const data = await fetchReportSummaryApi(sensor, days, source, isAdmin ? selectedUserId : null)
      setReport(data)
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat laporan')
    } finally {
      setLoading(false)
    }
  }, [sensor, days, source, isAdmin, selectedUserId])

  useEffect(() => {
    if (!isAdmin) return
    fetchAdminUsersApi()
      .then(setUsers)
      .catch(() => {})
  }, [isAdmin])

  useEffect(() => {
    void loadReport()
  }, [loadReport])

  const handleExport = async (format: 'xlsx' | 'csv') => {
    setBusyAction(format)
    setError('')
    try {
      await exportIotDataApi(sensor, days, source, format, isAdmin ? selectedUserId : null)
    } catch (err) {
      setError(err instanceof Error ? err.message : `Gagal export ${format.toUpperCase()}`)
    } finally {
      setBusyAction('')
    }
  }

  const handleDownloadTemplate = async () => {
    setBusyAction('template')
    setError('')
    try {
      await downloadImportTemplateApi()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunduh template Excel')
    } finally {
      setBusyAction('')
    }
  }

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      setError('File harus berformat .xlsx (Excel). Gunakan template resmi.')
      return
    }
    setBusyAction('import')
    setError('')
    setImportResult(null)
    try {
      const result = await importExcelApi(file)
      setImportResult(result)
      await loadReport()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengimpor file Excel')
    } finally {
      setBusyAction('')
    }
  }

  const dailyBucketsForChart = (report?.dailyTrend ?? []).map((d) => {
    const val =
      sensor === 'rpm'
        ? d.avgRpm ?? 0
        : sensor === 'weight'
          ? d.avgWeight ?? 0
          : d.avgBpm ?? d.avgRpm ?? d.avgWeight ?? 0
    return { date: d.date, avg: val, count: d.count }
  })

  const chartUnit = sensor === 'rpm' ? 'RPM' : sensor === 'weight' ? 'kg' : 'BPM'

  return (
    <div className="cr-page report-page">
      {/* Header khusus saat Cetak PDF */}
      <div className="print-only-header">
        <h1>Laporan Data Sensor IoT — DeliveryDash</h1>
        <p>
          Cakupan: {report?.scopeLabel ?? '-'} • Periode: {days} Hari • Sumber: {source} • Dicetak:{' '}
          {formatSessionDate(report?.generatedAt)}
        </p>
      </div>

      <section className="panel no-print">
        <div className="panel__header">
          <div className="cr-tile__title">
            <span className="cr-tile__icon">
              <Icon name="report" size={22} />
            </span>
            <div>
              <p className="section-kicker">
                {isAdmin ? 'Pengolahan Data Sistem (Admin)' : 'Laporan Aktivitas Pribadi (User)'}
              </p>
              <h2>{isAdmin ? 'Laporan, Export & Import Data IoT' : 'Laporan & Export Data Pribadi'}</h2>
            </div>
          </div>
          <span className="subtle-chip">{report?.scopeLabel ?? '-'}</span>
        </div>

        <div className="report-filter-stack">
          <div className="period-pills" role="group" aria-label="Pilih sensor">
            {(
              [
                ['all', 'Semua Sensor'],
                ['bpm', 'BPM'],
                ['rpm', 'RPM'],
                ['weight', 'Weight'],
              ] as const
            ).map(([val, label]) => (
              <button
                className={sensor === val ? 'period-pill period-pill--active' : 'period-pill'}
                key={val}
                onClick={() => setSensor(val)}
                type="button"
              >
                {label}
              </button>
            ))}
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
        </div>

        <div className="report-actions-bar">
          <button
            className="ghost-button"
            disabled={busyAction !== ''}
            onClick={() => void handleExport('xlsx')}
            type="button"
          >
            <Icon name="download" size={17} />
            <span>{busyAction === 'xlsx' ? 'Menyiapkan…' : 'Export Excel (.xlsx)'}</span>
          </button>

          <button
            className="ghost-button"
            disabled={busyAction !== ''}
            onClick={() => void handleExport('csv')}
            type="button"
          >
            <Icon name="download" size={17} />
            <span>{busyAction === 'csv' ? 'Menyiapkan…' : 'Export CSV'}</span>
          </button>

          <button className="primary-button" onClick={() => window.print()} type="button">
            <Icon name="pdf" size={17} />
            <span>Unduh / Cetak PDF</span>
          </button>

          {isAdmin && (
            <>
              <button
                className="ghost-button"
                disabled={busyAction !== ''}
                onClick={() => void handleDownloadTemplate()}
                type="button"
              >
                <Icon name="download" size={17} />
                <span>{busyAction === 'template' ? 'Mengunduh…' : 'Download Template Excel'}</span>
              </button>

              <button
                className="ghost-button report-import-btn"
                disabled={busyAction !== ''}
                onClick={() => fileInputRef.current?.click()}
                type="button"
              >
                <Icon name="upload" size={17} />
                <span>{busyAction === 'import' ? 'Mengimpor…' : 'Import Data Excel'}</span>
              </button>
              <input
                accept=".xlsx"
                hidden
                onChange={handleImportFile}
                ref={fileInputRef}
                type="file"
              />
            </>
          )}
        </div>

        {error && (
          <div className="app-notice" role="alert">
            <span>{error}</span>
          </div>
        )}

        {report?.coverage.notice && (
          <div className="coverage-banner" role="status">
            <Icon name="alert" size={18} />
            <span>{report.coverage.notice}</span>
          </div>
        )}
      </section>

      {/* Hasil Validasi Import (Khusus Admin) */}
      {isAdmin && importResult && (
        <section className="panel no-print">
          <div className="panel__header">
            <div>
              <p className="section-kicker">Hasil Validasi Import Excel</p>
              <h2>Ringkasan Proses Import</h2>
            </div>
            <button className="ghost-button" onClick={() => setImportResult(null)} type="button">
              Tutup
            </button>
          </div>
          <div className="cr-meta-strip">
            <div className="cr-meta-item">
              <span>Total Baris Dibaca</span>
              <strong>{importResult.totalRows}</strong>
            </div>
            <div className="cr-meta-item">
              <span>Berhasil Disimpan (IMPORT)</span>
              <strong>{importResult.importedCount}</strong>
            </div>
            <div className="cr-meta-item">
              <span>Duplikat Dilewati</span>
              <strong>{importResult.duplicateCount}</strong>
            </div>
            <div className="cr-meta-item">
              <span>Baris Gagal Validasi</span>
              <strong>{importResult.errorCount}</strong>
            </div>
          </div>
          {importResult.errors.length > 0 && (
            <div className="admin-table-wrap" style={{ marginTop: 14 }}>
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Baris Excel</th>
                    <th>Alasan Penolakan</th>
                  </tr>
                </thead>
                <tbody>
                  {importResult.errors.map((err, idx) => (
                    <tr key={`${err.rowNumber}-${idx}`}>
                      <td>Baris #{err.rowNumber}</td>
                      <td>{err.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Ringkasan Statistik per Sensor */}
      <div className="stats-grid cr-report-kpi">
        {(report?.sensorSummaries ?? []).map((item) => (
          <StatCard
            detail={`Min ${formatNumber(item.stats.min)} • Maks ${formatNumber(item.stats.max)} • ${item.stats.count} data`}
            icon={item.sensorType === 'bpm' ? 'heart' : item.sensorType === 'rpm' ? 'activity' : 'weight'}
            key={item.sensorType}
            label={`Rata-rata ${item.label.split(' ')[0]}`}
            unit={item.unit}
            value={item.stats.average !== null ? formatNumber(item.stats.average) : '--'}
          />
        ))}
        <StatCard
          detail={`Live: ${report?.liveCount ?? 0} • Import: ${report?.importCount ?? 0}`}
          icon="report"
          label="Total Rekaman"
          unit="baris"
          value={report ? String(report.totalRows) : loading ? '…' : '0'}
        />
      </div>

      {/* Grafik Statistik Periode (juga ikut tercetak di PDF) */}
      <div className="cr-two-col">
        <section className="panel">
          <div className="panel__header">
            <div>
              <p className="section-kicker">Grafik Periode {days} Hari</p>
              <h2>Rata-rata Harian ({sensor === 'all' ? 'BPM Utama' : sensor.toUpperCase()})</h2>
            </div>
          </div>
          <DailyBarChart buckets={dailyBucketsForChart} unit={chartUnit} />
        </section>

        <section className="panel">
          <div className="panel__header">
            <div>
              <p className="section-kicker">Penelusuran Sumber Data</p>
              <h2>Proporsi Data Live vs Import</h2>
            </div>
          </div>
          <ZoneDonutChart
            centerLabel="Rekaman"
            slices={[
              { label: 'Live Sensor (LIVE)', value: report?.liveCount ?? 0 },
              { label: 'Hasil Import (IMPORT)', value: report?.importCount ?? 0 },
            ]}
          />
        </section>
      </div>

      {/* Cuplikan Tabel Laporan */}
      <section className="panel">
        <div className="panel__header">
          <div>
            <p className="section-kicker">Cuplikan Detail Data</p>
            <h2>Data Pengukuran Periode {days} Hari (Maks. 100 Terbaru)</h2>
          </div>
          <span className="subtle-chip">{report?.records.length ?? 0} baris ditampilkan</span>
        </div>

        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Waktu</th>
                <th>Device ID</th>
                <th>Pengguna</th>
                <th>BPM</th>
                <th>RPM</th>
                <th>Weight</th>
                <th>Sumber</th>
              </tr>
            </thead>
            <tbody>
              {(!report || report.records.length === 0) && (
                <tr>
                  <td colSpan={7}>Belum ada data tersedia untuk periode dan filter yang dipilih.</td>
                </tr>
              )}
              {report?.records.map((r) => (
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
