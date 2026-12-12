import { useState } from 'react'
import { useLanguage } from '../../i18n/LanguageContext'

export type TrendPoint = {
  label: string
  value: number
  source?: string
  deviceId?: string
}

const WIDTH = 760
const HEIGHT = 260
const PAD = { top: 20, right: 24, bottom: 36, left: 50 }

export function TrendLineChart({
  points,
  unit,
  threshold,
  thresholdLabel,
  lineColor = '#30390d',
  emptyText,
}: {
  points: TrendPoint[]
  unit: string
  threshold?: number | null
  thresholdLabel?: string
  lineColor?: string
  emptyText?: string
}) {
  const { lang, t } = useLanguage()
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)

  if (points.length === 0) {
    return <p className="chart-message">{emptyText ?? t('Belum ada data historis pada periode ini.', 'No historical data in this period.')}</p>
  }

  const values = points.map((p) => p.value)
  const rawMin = Math.min(...values)
  const rawMax = Math.max(...values, threshold ?? -Infinity)
  const yMin = Math.max(0, Math.floor(rawMin * 0.9))
  const yMax = Math.max(yMin + 10, Math.ceil(rawMax * 1.1))
  const span = yMax - yMin || 1

  const innerW = WIDTH - PAD.left - PAD.right
  const innerH = HEIGHT - PAD.top - PAD.bottom
  const step = points.length > 1 ? innerW / (points.length - 1) : 0

  const coords = points.map((p, i) => ({
    x: PAD.left + (points.length === 1 ? innerW / 2 : i * step),
    y: PAD.top + innerH - ((p.value - yMin) / span) * innerH,
    point: p,
  }))

  const pathD = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ')
  const areaD = `${pathD} L${coords[coords.length - 1].x.toFixed(1)},${PAD.top + innerH} L${coords[0].x.toFixed(1)},${PAD.top + innerH} Z`

  const ticks = [0, 0.25, 0.5, 0.75, 1]
  const thresholdY =
    threshold !== null && threshold !== undefined
      ? PAD.top + innerH - ((threshold - yMin) / span) * innerH
      : null

  const active = hoverIdx !== null ? coords[hoverIdx] : null

  return (
    <div className="iot-chart-wrap">
      <svg className="iot-chart-svg" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="Grafik tren sensor">
        {ticks.map((t) => {
          const y = PAD.top + innerH - t * innerH
          const tickVal = Math.round(yMin + t * span)
          return (
            <g key={t}>
              <line className="session-chart__grid" x1={PAD.left} x2={WIDTH - PAD.right} y1={y} y2={y} />
              <text className="session-chart__axis" x={PAD.left - 8} y={y + 4} textAnchor="end">
                {tickVal}
              </text>
            </g>
          )
        })}

        {thresholdY !== null && thresholdY >= PAD.top && thresholdY <= PAD.top + innerH && (
          <g>
            <line
              stroke="#b42318"
              strokeDasharray="6 4"
              strokeWidth="1.6"
              x1={PAD.left}
              x2={WIDTH - PAD.right}
              y1={thresholdY}
              y2={thresholdY}
            />
            <text fill="#b42318" fontSize="11" fontWeight="600" textAnchor="end" x={WIDTH - PAD.right} y={thresholdY - 5}>
              {thresholdLabel}: {threshold} {unit}
            </text>
          </g>
        )}

        <path d={areaD} fill={lineColor} fillOpacity="0.08" />
        <path d={pathD} fill="none" stroke={lineColor} strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.4" />

        {coords.map((c, idx) => {
          const isImport = c.point.source === 'IMPORT'
          const showDot = coords.length <= 45 || isImport || hoverIdx === idx
          return (
            <g key={idx}>
              {showDot && (
                <circle
                  cx={c.x}
                  cy={c.y}
                  fill={isImport ? '#7c5800' : lineColor}
                  r={hoverIdx === idx ? 5.2 : isImport ? 3.5 : 2.6}
                  stroke="#ffffff"
                  strokeWidth="1.3"
                />
              )}
              <circle
                cx={c.x}
                cy={c.y}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(idx)}
                onMouseLeave={() => setHoverIdx(null)}
                r="10"
                style={{ cursor: 'pointer' }}
              />
            </g>
          )
        })}

        <text className="session-chart__axis" x={PAD.left} y={HEIGHT - 8}>
          {points[0].label}
        </text>
        {points.length > 2 && (
          <text className="session-chart__axis" textAnchor="middle" x={PAD.left + innerW / 2} y={HEIGHT - 8}>
            {points[Math.floor(points.length / 2)].label}
          </text>
        )}
        <text className="session-chart__axis" textAnchor="end" x={WIDTH - PAD.right} y={HEIGHT - 8}>
          {points[points.length - 1].label}
        </text>
      </svg>

      <div className="iot-chart-footer">
        <div className="iot-chart-legends">
          <span className="legend">
            <i style={{ background: lineColor }} /> {t(`Data Live (${unit})`, `Live Data (${unit})`)}
          </span>
          <span className="legend">
            <i style={{ background: '#7c5800' }} /> {t('Data Import', 'Imported Data')}
          </span>
        </div>
        {active ? (
          <span className="iot-chart-hover">
            {active.point.label} • <strong>{active.point.value} {unit}</strong>{' '}
            {active.point.source ? `(${active.point.source})` : ''}
          </span>
        ) : (
          <span className="legend-note">
            {lang === 'id' ? `${points.length} titik ditampilkan` : `${points.length} points shown`}
          </span>
        )}
      </div>
    </div>
  )
}
