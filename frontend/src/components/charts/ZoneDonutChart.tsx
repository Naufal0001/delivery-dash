import { useLanguage } from '../../i18n/LanguageContext'

const COLORS = ['#4b610f', '#2f6fed', '#d97706', '#b42318', '#6f746c']

export type DonutSlice = {
  label: string
  value: number
}

export function ZoneDonutChart({
  slices,
  centerLabel = 'Total',
  emptyText,
}: {
  slices: DonutSlice[]
  centerLabel?: string
  emptyText?: string
}) {
  const { t } = useLanguage()
  const total = slices.reduce((sum, s) => sum + s.value, 0)
  if (total === 0) {
    return <p className="chart-message">{emptyText ?? t('Belum ada distribusi data.', 'No data distribution yet.')}</p>
  }

  const size = 180
  const r = 64
  const c = 2 * Math.PI * r
  let offset = 0

  return (
    <div className="donut-layout">
      <svg className="donut-svg" height={size} viewBox={`0 0 ${size} ${size}`} width={size} role="img" aria-label="Grafik proporsi kategori">
        <circle cx={size / 2} cy={size / 2} fill="none" r={r} stroke="#eceee8" strokeWidth="22" />
        {slices.map((slice, i) => {
          if (slice.value <= 0) return null
          const frac = slice.value / total
          const dash = frac * c
          const dashArray = `${dash} ${c - dash}`
          const currentOffset = offset
          offset += dash
          return (
            <circle
              key={slice.label}
              cx={size / 2}
              cy={size / 2}
              fill="none"
              r={r}
              stroke={COLORS[i % COLORS.length]}
              strokeDasharray={dashArray}
              strokeDashoffset={-currentOffset}
              strokeWidth="22"
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          )
        })}
        <text className="donut-total" textAnchor="middle" x={size / 2} y={size / 2 + 2}>
          {total}
        </text>
        <text className="donut-sub" textAnchor="middle" x={size / 2} y={size / 2 + 19}>
          {centerLabel}
        </text>
      </svg>

      <ul className="donut-legend">
        {slices.map((s, i) => {
          const pct = Math.round((s.value / total) * 100)
          return (
            <li key={s.label}>
              <span className="donut-legend__left">
                <i style={{ background: COLORS[i % COLORS.length] }} />
                <span>{s.label}</span>
              </span>
              <strong>
                {s.value} <small>({pct}%)</small>
              </strong>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
