import { useLanguage } from '../i18n/LanguageContext'
import type { DataSourceFilter, PeriodDays, ServerProfile } from '../types'

const PERIOD_DAYS: PeriodDays[] = [1, 3, 7, 14, 30]

export function PeriodFilterBar({
  days,
  onDaysChange,
  source,
  onSourceChange,
  isAdmin = false,
  users = [],
  selectedUserId = null,
  onUserChange,
}: {
  days: PeriodDays
  onDaysChange: (d: PeriodDays) => void
  source: DataSourceFilter
  onSourceChange: (s: DataSourceFilter) => void
  isAdmin?: boolean
  users?: ServerProfile[]
  selectedUserId?: number | null
  onUserChange?: (id: number | null) => void
}) {
  const { lang, t } = useLanguage()

  return (
    <div className="period-filter-bar">
      <div className="period-pills" role="group" aria-label={t('Filter periode', 'Period filter')}>
        {PERIOD_DAYS.map((d) => (
          <button
            className={days === d ? 'period-pill period-pill--active' : 'period-pill'}
            key={d}
            onClick={() => onDaysChange(d)}
            type="button"
          >
            {lang === 'id' ? `${d} Hari` : `${d} ${d === 1 ? 'Day' : 'Days'}`}
          </button>
        ))}
      </div>

      <div className="period-controls-right">
        <label className="inline-select">
          <span>{t('Sumber', 'Source')}</span>
          <select value={source} onChange={(e) => onSourceChange(e.target.value as DataSourceFilter)}>
            <option value="ALL">{t('Semua (Live & Import)', 'All (Live & Import)')}</option>
            <option value="LIVE">{t('Sensor Live', 'Live Sensor')}</option>
            <option value="IMPORT">{t('Hasil Import', 'Imported Data')}</option>
          </select>
        </label>

        {isAdmin && onUserChange && (
          <label className="inline-select">
            <span>{t('Pengguna', 'User')}</span>
            <select
              value={selectedUserId ?? ''}
              onChange={(e) => onUserChange(e.target.value ? Number(e.target.value) : null)}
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
      </div>
    </div>
  )
}
