import { useState } from 'react'
import { useLanguage } from '../../i18n/LanguageContext'

export type BarBucket = {
  date: string
  avg: number
  min?: number
  max?: number
  count: number
}

const WIDTH = 620
const HEIGHT = 230
const PAD = { top: 20, right: 16, bottom: 38, left: 46 }

export function DailyBarChart({
  buckets,
  unit,
  barColor = '#30390d',
  emptyText,
}: {
  buckets: BarBucket[]
  unit: string
  barColor?: string
  emptyText?: string
}) {
  const { lang, t } = useLanguage()
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)

  if (buckets.length === 0) {
    return <p className="chart-message">{emptyText ?? t('Belum ada agregasi harian.', 'No daily aggregation yet.')}</p>
  }

  const maxVal = Math.max(10, ...buckets.map((b) => b.avg)) * 1.15
  const innerW = WIDTH - PAD.left - PAD.right
  const innerH = HEIGHT - PAD.top - PAD.bottom
  const slotW = innerW / buckets.length
  const barW = Math.min(40, Math.max(10, slotW * 0.56))
  const ticks = [0, 0.5, 1]

  const active = hoverIdx !== null ? buckets[hoverIdx] : null

  return (
    <div className="iot-chart-wrap">
      <svg className="iot-chart-svg" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="Grafik batang rata-rata harian">
        {ticks.map((t) => {
          const y = PAD.top + innerH - t * innerH
          return (
            <g key={t}>
              <line className="session-chart__grid" x1={PAD.left} x2={WIDTH - PAD.right} y1={y} y2={y} />
              <text className="session-chart__axis" textAnchor="end" x={PAD.left - 8} y={y + 4}>
                {Math.round(t * maxVal)}
              </text>
            </g>
          )
        })}

        {buckets.map((b, i) => {
          const x = PAD.left + i * slotW + (slotW - barW) / 2
          const h = Math.max(2, (b.avg / maxVal) * innerH)
          const y = PAD.top + innerH - h
          const showLabel = buckets.length <= 10 || i % Math.ceil(buckets.length / 8) === 0 || i === buckets.length - 1
          return (
            <g
              key={b.date}
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(null)}
              style={{ cursor: 'pointer' }}
            >
              <rect
                fill={hoverIdx === i ? '#d4f34a' : barColor}
                height={h}
                rx="6"
                stroke={hoverIdx === i ? '#30390d' : 'none'}
                strokeWidth="1.5"
                width={barW}
                x={x}
                y={y}
              />
              {showLabel && (
                <text className="session-chart__axis" textAnchor="middle" x={x + barW / 2} y={HEIGHT - 10}>
                  {b.date.slice(5)}
                </text>
              )}
            </g>
          )
        })}
      </svg>

      <div className="iot-chart-footer">
        <span className="legend-note">{t(`Rata-rata per tanggal (${unit})`, `Daily average (${unit})`)}</span>
        {active && (
          <span className="iot-chart-hover">
            {active.date}: {t('rata-rata', 'avg')} <strong>{active.avg} {unit}</strong> ({active.count} {lang === 'id' ? 'data' : 'records'})
          </span>
        )}
      </div>
    </div>
  )
}
