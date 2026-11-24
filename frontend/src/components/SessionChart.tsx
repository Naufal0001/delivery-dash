import { useEffect, useState } from 'react'
import { fetchSessionChartApi } from '../services/sessionService'
import type { ChartData } from '../types'

const WIDTH = 720
const HEIGHT = 220
const PAD = { top: 16, right: 44, bottom: 28, left: 44 }

function buildPath(values: Array<number | null>, max: number): string {
  const innerW = WIDTH - PAD.left - PAD.right
  const innerH = HEIGHT - PAD.top - PAD.bottom
  const step = values.length > 1 ? innerW / (values.length - 1) : 0
  let d = ''
  let penDown = false
  values.forEach((v, i) => {
    if (v === null || v === undefined) {
      penDown = false // celah data (sensor tidak valid) -> garis terputus
      return
    }
    const x = PAD.left + i * step
    const y = PAD.top + innerH - (Math.min(v, max) / max) * innerH
    d += `${penDown ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)} `
    penDown = true
  })
  return d.trim()
}

/** Grafik garis BPM (kiri) & RPM (kanan) satu sesi, tanpa library tambahan. */
export function SessionChart({ sessionId }: { sessionId: number }) {
  const [data, setData] = useState<ChartData | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    setData(null)
    setError('')
    fetchSessionChartApi(sessionId)
      .then((d) => !cancelled && setData(d))
      .catch((e: Error) => !cancelled && setError(e.message))
    return () => {
      cancelled = true
    }
  }, [sessionId])

  if (error) return <p className="chart-message chart-message--error">{error}</p>
  if (!data) return <p className="chart-message">Memuat grafik…</p>
  if (data.labels.length === 0)
    return <p className="chart-message">Belum ada data sensor untuk sesi ini.</p>

  const bpmValues = data.bpmData.filter((v): v is number => v !== null)
  const rpmValues = data.rpmData.filter((v): v is number => v !== null)
  const maxBpm = Math.max(200, ...bpmValues)
  const maxRpm = Math.max(120, ...rpmValues)
  const innerH = HEIGHT - PAD.top - PAD.bottom
  const ticks = [0, 0.25, 0.5, 0.75, 1]
  const first = data.labels[0]
  const last = data.labels[data.labels.length - 1]

  return (
    <figure className="session-chart">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="Grafik detak jantung dan RPM">
        {ticks.map((t) => {
          const y = PAD.top + innerH - t * innerH
          return (
            <g key={t}>
              <line className="session-chart__grid" x1={PAD.left} x2={WIDTH - PAD.right} y1={y} y2={y} />
              <text className="session-chart__axis" x={PAD.left - 8} y={y + 4} textAnchor="end">
                {Math.round(t * maxBpm)}
              </text>
              <text className="session-chart__axis" x={WIDTH - PAD.right + 8} y={y + 4}>
                {Math.round(t * maxRpm)}
              </text>
            </g>
          )
        })}
        <path className="session-chart__line session-chart__line--bpm" d={buildPath(data.bpmData, maxBpm)} />
        <path className="session-chart__line session-chart__line--rpm" d={buildPath(data.rpmData, maxRpm)} />
        <text className="session-chart__axis" x={PAD.left} y={HEIGHT - 6}>
          {first}
        </text>
        <text className="session-chart__axis" x={WIDTH - PAD.right} y={HEIGHT - 6} textAnchor="end">
          {last}
        </text>
      </svg>
      <figcaption>
        <span className="legend legend--bpm">BPM (sumbu kiri)</span>
        <span className="legend legend--rpm">RPM (sumbu kanan)</span>
        <span className="legend-note">{data.labels.length} titik data</span>
      </figcaption>
    </figure>
  )
}
