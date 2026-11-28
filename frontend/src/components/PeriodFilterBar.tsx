import type { DataSourceFilter, PeriodDays, ServerProfile } from '../types'

const PERIOD_OPTIONS: Array<{ days: PeriodDays; label: string }> = [
  { days: 1, label: '1 Hari' },
  { days: 3, label: '3 Hari' },
  { days: 7, label: '7 Hari' },
  { days: 14, label: '14 Hari' },
  { days: 30, label: '30 Hari' },
]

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
  return (
    <div className="period-filter-bar">
      <div className="period-pills" role="group" aria-label="Filter periode">
        {PERIOD_OPTIONS.map((opt) => (
          <button
            className={days === opt.days ? 'period-pill period-pill--active' : 'period-pill'}
            key={opt.days}
            onClick={() => onDaysChange(opt.days)}
            type="button"
          >
            {opt.label}
          </button>
        ))}
      </div>

      <div className="period-controls-right">
        <label className="inline-select">
          <span>Sumber</span>
          <select value={source} onChange={(e) => onSourceChange(e.target.value as DataSourceFilter)}>
            <option value="ALL">Semua (Live &amp; Import)</option>
            <option value="LIVE">Live Sensor</option>
            <option value="IMPORT">Hasil Import</option>
          </select>
        </label>

        {isAdmin && onUserChange && (
          <label className="inline-select">
            <span>Pengguna</span>
            <select
              value={selectedUserId ?? ''}
              onChange={(e) => onUserChange(e.target.value ? Number(e.target.value) : null)}
            >
              <option value="">Semua Pengguna</option>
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
