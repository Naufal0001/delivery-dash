import { defaultHighRpm, rollerRange } from "../utils/roller"
import { useSensorMonitor } from "../hooks/useSensorMonitor"
import { useLanguage, type Language } from "../i18n/LanguageContext"
import { Icon } from "../components/Icon"
import type { SensorType } from "../types"
import { formatClock } from "../utils/formatters"

type SensorMeta = {
  type: SensorType
  icon: "heart" | "activity" | "weight"
  unit: string
  decimals: number
  yStep: number
  yMinMax: number
  defaultThreshold: number
  title: (lang: Language) => string
  getRange: (
    value: number,
    threshold: number,
    lang: Language,
  ) => { cls: string; label: string }
}

const SENSORS: SensorMeta[] = [
  {
    type: "bpm",
    icon: "heart",
    unit: "BPM",
    decimals: 0,
    yStep: 60,
    yMinMax: 180,
    defaultThreshold: 170,
    title: (lang) => (lang === "id" ? "DETAK JANTUNG" : "HEART RATE"),
    getRange: (value, threshold, lang) => {
      const id = lang === "id"
      if (value >= threshold)
        return {
          cls: "bpm-range-pill--danger",
          label: id ? "Melebihi Batas" : "High Range",
        }
      if (value >= Math.round(threshold * 0.85))
        return {
          cls: "bpm-range-pill--warn",
          label: id ? "Waspada" : "Elevated",
        }
      return {
        cls: "bpm-range-pill--ok",
        label: id ? "Rentang Normal" : "Normal Range",
      }
    },
  },
  {
    type: "rpm",
    icon: "activity",
    unit: "RPM",
    decimals: 0,
    yStep: 40,
    yMinMax: 120,
    defaultThreshold: defaultHighRpm,
    title: (lang) => (lang === "id" ? "PUTARAN ROLLER (RPM)" : "ROLLER RPM"),
    getRange: rollerRange,
  },
  {
    type: "weight",
    icon: "weight",
    unit: "kg",
    decimals: 1,
    yStep: 40,
    yMinMax: 120,
    defaultThreshold: 120,
    title: (lang) => (lang === "id" ? "BERAT BADAN" : "WEIGHT"),
    getRange: (value, threshold, lang) => {
      const id = lang === "id"
      if (value >= threshold)
        return {
          cls: "bpm-range-pill--danger",
          label: id ? "Melebihi Batas" : "Over Limit",
        }
      if (value >= Math.round(threshold * 0.85))
        return {
          cls: "bpm-range-pill--warn",
          label: id ? "Mendekati Batas" : "Near Limit",
        }
      return {
        cls: "bpm-range-pill--ok",
        label: id ? "Beban Normal" : "Normal Load",
      }
    },
  },
]

const ZERO_SERIES = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]

function fmtVal(value: number | null, decimals: number): string {
  const safe = value ?? 0
  return decimals > 0 ? safe.toFixed(decimals) : String(Math.round(safe))
}

function buildSmoothPath(coords: Array<{ x: number; y: number }>): string {
  if (coords.length === 0) return ""
  if (coords.length === 1)
    return `M${coords[0].x.toFixed(1)},${coords[0].y.toFixed(1)}`
  let d = `M${coords[0].x.toFixed(1)},${coords[0].y.toFixed(1)}`
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[Math.max(0, i - 1)]
    const p1 = coords[i]
    const p2 = coords[i + 1]
    const p3 = coords[Math.min(coords.length - 1, i + 2)]
    const cp1x = p1.x + (p2.x - p0.x) / 6
    const cp1y = p1.y + (p2.y - p0.y) / 6
    const cp2x = p2.x - (p3.x - p1.x) / 6
    const cp2y = p2.y - (p3.y - p1.y) / 6
    d += ` C${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`
  }
  return d
}

function CompactLiveChart({
  values,
  labels,
  hasData,
  latestValue,
  unit,
  decimals,
  yStep,
  yMinMax,
  gradientId,
}: {
  values: number[]
  labels: string[]
  hasData: boolean
  latestValue: number
  unit: string
  decimals: number
  yStep: number
  yMinMax: number
  gradientId: string
}) {
  const { t } = useLanguage()
  const WIDTH = 740
  const HEIGHT = 148
  const PAD = { top: 24, right: 42, bottom: 22, left: 36 }
  const innerW = WIDTH - PAD.left - PAD.right
  const innerH = HEIGHT - PAD.top - PAD.bottom

  const maxVal = Math.max(yMinMax, ...values)
  const step = yStep * Math.ceil(maxVal / (yStep * 5))
  const yMax = Math.ceil(maxVal / step) * step
  const yTicks: number[] = []
  for (let v = 0; v <= yMax; v += step) yTicks.push(v)

  const coords = values.map((v, idx) => {
    const x =
      PAD.left +
      (values.length === 1 ? innerW : (idx / (values.length - 1)) * innerW)
    const clamped = Math.max(0, Math.min(yMax, v))
    const y = PAD.top + innerH - (clamped / yMax) * innerH
    return { x, y }
  })

  const linePath = buildSmoothPath(coords)
  const first = coords[0]
  const last = coords[coords.length - 1]
  const areaPath =
    coords.length > 1
      ? `${linePath} L${last.x.toFixed(1)},${(PAD.top + innerH).toFixed(1)} L${first.x.toFixed(1)},${(PAD.top + innerH).toFixed(1)} Z`
      : ""

  const pillText = `${fmtVal(latestValue, decimals)} ${unit}`
  const pillWidth = Math.max(66, pillText.length * 7.4 + 16)
  const pillX = last
    ? Math.min(
        WIDTH - pillWidth - 4,
        Math.max(PAD.left, last.x - pillWidth / 2),
      )
    : WIDTH - pillWidth - 4
  const pillY = last ? Math.max(2, last.y - 30) : 6

  const xLabels = hasData
    ? [
        ...(labels.length > 1
          ? [{ x: PAD.left, text: labels[0], bold: false }]
          : []),
        { x: PAD.left + innerW, text: labels[labels.length - 1], bold: true },
      ]
    : [
        { x: PAD.left, text: "-30s", bold: false },
        { x: PAD.left + innerW * 0.33, text: "-20s", bold: false },
        { x: PAD.left + innerW * 0.66, text: "-10s", bold: false },
        { x: PAD.left + innerW, text: t("Sekarang", "Now"), bold: true },
      ]

  return (
    <div className="all-sensor-chart-wrap">
      <svg
        className="bpm-chart-svg"
        preserveAspectRatio="none"
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#22c55e" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#22c55e" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {yTicks.map((tick) => {
          const y = PAD.top + innerH - (tick / yMax) * innerH
          return (
            <g key={tick}>
              <line
                className="bpm-chart-grid"
                x1={PAD.left}
                x2={WIDTH - PAD.right}
                y1={y}
                y2={y}
              />
              <text
                className="bpm-chart-axis"
                textAnchor="end"
                x={PAD.left - 8}
                y={y + 4}
              >
                {tick}
              </text>
            </g>
          )
        })}

        <line
          className="bpm-chart-axis-line"
          x1={PAD.left}
          x2={PAD.left}
          y1={PAD.top}
          y2={PAD.top + innerH}
        />

        {areaPath && <path d={areaPath} fill={`url(#${gradientId})`} />}
        {linePath && (
          <path
            d={linePath}
            fill="none"
            stroke="#22c55e"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2.4"
          />
        )}

        {last && (
          <g>
            <circle
              cx={last.x}
              cy={last.y}
              fill="#22c55e"
              fillOpacity="0.22"
              r="8"
            />
            <circle
              cx={last.x}
              cy={last.y}
              fill="#22c55e"
              r="4.5"
              stroke="#ffffff"
              strokeWidth="1.8"
            />
            <g transform={`translate(${pillX}, ${pillY})`}>
              <rect
                className="bpm-chart-pill-bg"
                height="22"
                rx="11"
                width={pillWidth}
                x="0"
                y="0"
              />
              <text
                className="bpm-chart-pill-text"
                textAnchor="middle"
                x={pillWidth / 2}
                y="14.5"
              >
                {pillText}
              </text>
            </g>
          </g>
        )}

        {xLabels.map((lbl, idx) => (
          <text
            className={
              lbl.bold
                ? "bpm-chart-axis bpm-chart-axis--bold"
                : "bpm-chart-axis"
            }
            key={idx}
            textAnchor={
              idx === xLabels.length - 1
                ? "end"
                : idx === 0
                  ? "start"
                  : "middle"
            }
            x={lbl.x}
            y={HEIGHT - 4}
          >
            {lbl.text}
          </text>
        ))}
      </svg>
    </div>
  )
}

export function AllSensorsPage() {
  const { lang, t } = useLanguage()
  const monitor = useSensorMonitor()
  const rows = SENSORS.map((meta) => {
    const samples = monitor.samples[meta.type]
    const rawValues = samples.map((point) => point.value)
    const latest = samples.at(-1)?.value ?? null
    const hasData = latest != null
    const threshold = monitor.thresholds[meta.type] ?? meta.defaultThreshold
    const rawTime = samples.at(-1)?.at
    return {
      meta,
      hasData,
      values: rawValues.length ? rawValues : ZERO_SERIES,
      latest,
      unit: meta.unit,
      labels: samples.map((point) => formatClock(point.at)),
      avg: rawValues.length
        ? rawValues.reduce((a, b) => a + b, 0) / rawValues.length
        : null,
      min: rawValues.length ? Math.min(...rawValues) : null,
      max: rawValues.length ? Math.max(...rawValues) : null,
      range:
        latest == null
          ? {
              cls: "bpm-range-pill--neutral",
              label: t("Belum ada data", "No data"),
            }
          : meta.getRange(latest, threshold, lang),
      sensorActive: hasData,
      updated: rawTime ? formatClock(rawTime) : t("Belum ada data", "No data"),
    }
  })

  return (
    <div className="all-sensors-page">
      {rows.map((row) => (
        <section className="panel all-sensor-row" key={row.meta.type}>
          <div className="all-sensor-row__left">
            <div className="all-sensor-row__head">
              <span className="bpm-card-kicker">
                <Icon name={row.meta.icon} size={15} />
                <span>{row.meta.title(lang)}</span>
              </span>
              <span
                className={`all-sensor-status-dot ${
                  row.sensorActive ? "all-sensor-status-dot--active" : ""
                }`}
                title={
                  row.sensorActive
                    ? t("Sensor Aktif", "Sensor Active")
                    : monitor.message
                }
              >
                <i />
                <span>{monitor.label}</span>
              </span>
            </div>

            <div className="all-sensor-row__value">
              <strong>{fmtVal(row.latest, row.meta.decimals)}</strong>
              <span>{row.unit}</span>
              {row.range && (
                <span
                  className={`bpm-range-pill all-sensor-pill ${row.range.cls}`}
                >
                  {row.range.label}
                </span>
              )}
            </div>

            <div className="all-sensor-row__stats">
              <span>
                {t("Rata", "Avg")}{" "}
                <strong>{fmtVal(row.avg, row.meta.decimals)}</strong>
              </span>
              <span>
                Min <strong>{fmtVal(row.min, row.meta.decimals)}</strong>
              </span>
              <span>
                {t("Maks", "Max")}{" "}
                <strong>{fmtVal(row.max, row.meta.decimals)}</strong>
              </span>
              <span className="all-sensor-row__time">{row.updated}</span>
            </div>
          </div>

          <CompactLiveChart
            decimals={row.meta.decimals}
            gradientId={`allSensorFill-${row.meta.type}`}
            hasData={row.hasData}
            labels={row.labels}
            latestValue={row.latest ?? 0}
            unit={row.unit}
            values={row.values}
            yMinMax={row.meta.yMinMax}
            yStep={row.meta.yStep}
          />
        </section>
      ))}
    </div>
  )
}
