import { useLanguage } from '../../i18n/LanguageContext'
import type { SparklinePoint } from '../../types'

export function MiniSparkline({
  points,
  color = '#30390d',
  height = 52,
}: {
  points: SparklinePoint[]
  color?: string
  height?: number
}) {
  const { t } = useLanguage()
  const width = 220
  if (points.length === 0) {
    return (
      <div className="sparkline-empty" style={{ height }}>
        <span>{t('Belum ada data', 'No data yet')}</span>
      </div>
    )
  }
  const vals = points.map((p) => p.value)
  const min = Math.min(...vals)
  const max = Math.max(...vals)
  const span = max - min || 1
  const pad = 6
  const innerW = width - pad * 2
  const innerH = height - pad * 2
  const step = points.length > 1 ? innerW / (points.length - 1) : 0

  const coords = points.map((p, i) => {
    const x = pad + (points.length === 1 ? innerW / 2 : i * step)
    const y = pad + innerH - ((p.value - min) / span) * innerH
    return { x, y }
  })

  const d = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ')
  const area = `${d} L${coords[coords.length - 1].x.toFixed(1)},${height - pad} L${coords[0].x.toFixed(1)},${height - pad} Z`

  return (
    <svg className="sparkline-svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Grafik ringkas">
      <path d={area} fill={color} fillOpacity="0.12" />
      <path d={d} fill="none" stroke={color} strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" />
      {coords.length > 0 && (
        <circle
          cx={coords[coords.length - 1].x}
          cy={coords[coords.length - 1].y}
          fill={color}
          r="3.2"
        />
      )}
    </svg>
  )
}
