import { useCallback, useEffect, useRef, useState } from 'react'
import { translateCoverageNotice, translateScopeLabel, useLanguage } from '../i18n/LanguageContext'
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
  const { lang, t } = useLanguage()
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
        <h1>{t('Laporan Data Sensor IoT — DeliveryDash', 'IoT Sensor Data Report — DeliveryDash')}</h1>
        <p>
          {t('Cakupan', 'Scope')}: {translateScopeLabel(report?.scopeLabel, lang)} • {t('Periode', 'Period')}: {days}{' '}
          {t('Hari', 'Days')} • {t('Sumber', 'Source')}: {source} • {t('Dicetak', 'Printed')}:{' '}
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
              <h2>
                {isAdmin
                  ? t('Laporan, Export & Import Data IoT', 'IoT Data Reports, Export & Import')
                  : t('Laporan & Export Data Pribadi', 'Personal Data Report & Export')}
              </h2>
            </div>
          </div>
          <span className="subtle-chip">{translateScopeLabel(report?.scopeLabel, lang)}</span>
        </div>

        <div className="report-filter-stack">
          <div className="period-pills" role="group" aria-label={t('Pilih sensor', 'Select sensor')}>
            {(
              [
                ['all', t('Semua Sensor', 'All Sensors')],
                ['bpm', 'BPM'],
                ['rpm', 'RPM'],
                ['weight', t('Berat', 'Weight')],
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
            <span>{busyAction === 'xlsx' ? t('Menyiapkan…', 'Preparing…') : t('Ekspor Excel (.xlsx)', 'Export Excel (.xlsx)')}</span>
          </button>

          <button
            className="ghost-button"
            disabled={busyAction !== ''}
            onClick={() => void handleExport('csv')}
            type="button"
          >
            <Icon name="download" size={17} />
            <span>{busyAction === 'csv' ? t('Menyiapkan…', 'Preparing…') : t('Ekspor CSV', 'Export CSV')}</span>
          </button>

          <button className="primary-button" onClick={() => window.print()} type="button">
            <Icon name="pdf" size={17} />
            <span>{t('Unduh / Cetak PDF', 'Download / Print PDF')}</span>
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
                <span>{busyAction === 'template' ? t('Mengunduh…', 'Downloading…') : t('Unduh Template Excel', 'Download Excel Template')}</span>
              </button>

              <button
                className="ghost-button report-import-btn"
                disabled={busyAction !== ''}
                onClick={() => fileInputRef.current?.click()}
                type="button"
              >
                <Icon name="upload" size={17} />
                <span>{busyAction === 'import' ? t('Mengimpor…', 'Importing…') : t('Import Data Excel', 'Import Excel Data')}</span>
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
            <span>{translateCoverageNotice(report.coverage.notice, lang)}</span>
          </div>
        )}
      </section>

      {/* Hasil Validasi Import (Khusus Admin) */}
      {isAdmin && importResult && (
        <section className="panel no-print">
          <div className="panel__header">
            <div>
              <h2>{t('Ringkasan Proses Import', 'Import Summary')}</h2>
            </div>
            <button className="ghost-button" onClick={() => setImportResult(null)} type="button">
              {t('Tutup', 'Close')}
            </button>
          </div>
          <div className="cr-meta-strip">
            <div className="cr-meta-item">
              <span>{t('Total Baris Dibaca', 'Total Rows Read')}</span>
              <strong>{importResult.totalRows}</strong>
            </div>
            <div className="cr-meta-item">
              <span>{t('Berhasil Disimpan (IMPORT)', 'Successfully Saved (IMPORT)')}</span>
              <strong>{importResult.importedCount}</strong>
            </div>
            <div className="cr-meta-item">
              <span>{t('Duplikat Dilewati', 'Duplicates Skipped')}</span>
              <strong>{importResult.duplicateCount}</strong>
            </div>
            <div className="cr-meta-item">
              <span>{t('Baris Gagal Validasi', 'Validation Failed Rows')}</span>
              <strong>{importResult.errorCount}</strong>
            </div>
          </div>
          {importResult.errors.length > 0 && (
            <div className="admin-table-wrap" style={{ marginTop: 14 }}>
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>{t('Baris Excel', 'Excel Row')}</th>
                    <th>{t('Alasan Penolakan', 'Rejection Reason')}</th>
                  </tr>
                </thead>
                <tbody>
                  {importResult.errors.map((err, idx) => (
                    <tr key={`${err.rowNumber}-${idx}`}>
                      <td>{t(`Baris #${err.rowNumber}`, `Row #${err.rowNumber}`)}</td>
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
            detail={`Min ${formatNumber(item.stats.min)} • ${t('Maks', 'Max')} ${formatNumber(item.stats.max)} • ${item.stats.count} ${t('data', 'records')}`}
            icon={item.sensorType === 'bpm' ? 'heart' : item.sensorType === 'rpm' ? 'activity' : 'weight'}
            key={item.sensorType}
            label={
              item.sensorType === 'bpm'
                ? t('Rata-rata Detak', 'Average Heart Rate')
                : item.sensorType === 'rpm'
                  ? t('Rata-rata Kecepatan', 'Average Cadence')
                  : t('Rata-rata Berat', 'Average Weight')
            }
            unit={item.unit}
            value={item.stats.average !== null ? formatNumber(item.stats.average) : '--'}
          />
        ))}
        <StatCard
          detail={`Live: ${report?.liveCount ?? 0} • Import: ${report?.importCount ?? 0}`}
          icon="report"
          label={t('Total Rekaman', 'Total Records')}
          unit={t('baris', 'rows')}
          value={report ? String(report.totalRows) : loading ? '…' : '0'}
        />
      </div>

      {/* Grafik Statistik Periode (juga ikut tercetak di PDF) */}
      <div className="cr-two-col">
        <section className="panel">
          <div className="panel__header">
            <div>
              <h2>
                {t('Rata-rata Harian', 'Daily Average')} (
                {sensor === 'all' ? t('BPM Utama', 'Primary BPM') : sensor.toUpperCase()})
              </h2>
            </div>
          </div>
          <DailyBarChart buckets={dailyBucketsForChart} unit={chartUnit} />
        </section>

        <section className="panel">
          <div className="panel__header">
            <div>
              <h2>{t('Proporsi Data Live vs Import', 'Live vs Imported Data Proportion')}</h2>
            </div>
          </div>
          <ZoneDonutChart
            centerLabel={t('Rekaman', 'Records')}
            slices={[
              { label: t('Sensor Live (LIVE)', 'Live Sensor (LIVE)'), value: report?.liveCount ?? 0 },
              { label: t('Hasil Import (IMPORT)', 'Imported Data (IMPORT)'), value: report?.importCount ?? 0 },
            ]}
          />
        </section>
      </div>

      {/* Cuplikan Tabel Laporan */}
      <section className="panel">
        <div className="panel__header">
          <div>
            <h2>
              {lang === 'id'
                ? `Data Pengukuran Periode ${days} Hari (Maks. 100 Terbaru)`
                : `Measurement Data (${days}-Day Period, Max 100 Latest)`}
            </h2>
          </div>
          <span className="subtle-chip">
            {report?.records.length ?? 0} {t('baris ditampilkan', 'rows shown')}
          </span>
        </div>

        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>{t('Waktu', 'Time')}</th>
                <th>Device ID</th>
                <th>{t('Pengguna', 'User')}</th>
                <th>BPM</th>
                <th>RPM</th>
                <th>{t('Berat', 'Weight')}</th>
                <th>{t('Sumber', 'Source')}</th>
              </tr>
            </thead>
            <tbody>
              {(!report || report.records.length === 0) && (
                <tr>
                  <td colSpan={7}>
                    {t(
                      'Belum ada data tersedia untuk periode dan filter yang dipilih.',
                      'No data available for the selected period and filter.',
                    )}
                  </td>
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
