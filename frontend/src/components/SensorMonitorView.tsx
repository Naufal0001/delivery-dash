import { defaultHighRpm, rollerRange } from "../utils/roller"
import { useEffect, useRef, useState } from "react"
import { useLanguage, type Language } from "../i18n/LanguageContext"
import type { PeriodDays, SensorDetailResponse, SensorType } from "../types"
import {
  formatClock,
  formatNumber,
  formatSessionDate,
} from "../utils/formatters"
import { Icon } from "./Icon"

import type { SensorMonitor } from "../hooks/useSensorMonitor"

type ChartSample = {
  label: string
  value: number
}

type SensorViewConfig = {
  icon: "heart" | "activity" | "weight"
  unit: string
  decimals: number
  yStep: number
  yMinMax: number
  defaultThreshold: number
  kicker: (lang: Language) => string
  chartAria: (lang: Language) => string
  rawModalTitle: (lang: Language) => string
  rawEmptyText: (lang: Language) => string
  getRange: (
    value: number,
    threshold: number,
    lang: Language,
  ) => { cls: string; label: string }
}

const SENSOR_CONFIG: Record<SensorType, SensorViewConfig> = {
  bpm: {
    icon: "heart",
    unit: "BPM",
    decimals: 0,
    yStep: 60,
    yMinMax: 180,
    defaultThreshold: 170,
    kicker: (lang) =>
      lang === "id" ? "DETAK JANTUNG SAAT INI" : "CURRENT HEART RATE",
    chartAria: (lang) =>
      lang === "id" ? "Grafik detak jantung BPM" : "BPM heart rate chart",
    rawModalTitle: (lang) =>
      lang === "id" ? "Data Mentah Sensor BPM" : "Raw BPM Sensor Data",
    rawEmptyText: (lang) =>
      lang === "id"
        ? "Belum ada data pengukuran BPM dari database."
        : "No BPM measurement records from database yet.",
    getRange: (value, threshold, lang) => {
      const id = lang === "id"
      if (value >= threshold) {
        return {
          cls: "bpm-range-pill--danger",
          label: id ? "Melebihi Batas" : "High Range",
        }
      }
      if (value >= Math.round(threshold * 0.85)) {
        return {
          cls: "bpm-range-pill--warn",
          label: id ? "Waspada" : "Elevated",
        }
      }
      return {
        cls: "bpm-range-pill--ok",
        label: id ? "Rentang Normal" : "Normal Range",
      }
    },
  },
  rpm: {
    icon: "activity",
    unit: "RPM",
    decimals: 0,
    yStep: 40,
    yMinMax: 120,
    defaultThreshold: defaultHighRpm,
    kicker: (lang) =>
      lang === "id" ? "PUTARAN ROLLER SAAT INI" : "CURRENT ROLLER RPM",
    chartAria: (lang) =>
      lang === "id" ? "Grafik putaran roller" : "Roller RPM chart",
    rawModalTitle: (lang) =>
      lang === "id" ? "Data Mentah Sensor RPM" : "Raw RPM Sensor Data",
    rawEmptyText: (lang) =>
      lang === "id"
        ? "Belum ada data pengukuran RPM dari database."
        : "No RPM measurement records from database yet.",
    getRange: rollerRange,
  },
  weight: {
    icon: "weight",
    unit: "kg",
    decimals: 1,
    yStep: 40,
    yMinMax: 120,
    defaultThreshold: 120,
    kicker: (lang) =>
      lang === "id" ? "BERAT BADAN SAAT INI" : "CURRENT WEIGHT",
    chartAria: (lang) =>
      lang === "id" ? "Grafik berat badan" : "Weight chart",
    rawModalTitle: (lang) =>
      lang === "id" ? "Data Mentah Sensor Berat" : "Raw Weight Sensor Data",
    rawEmptyText: (lang) =>
      lang === "id"
        ? "Belum ada data pengukuran berat dari database."
        : "No weight measurement records from database yet.",
    getRange: (value, threshold, lang) => {
      const id = lang === "id"
      if (value >= threshold) {
        return {
          cls: "bpm-range-pill--danger",
          label: id ? "Melebihi Batas" : "Over Limit",
        }
      }
      if (value >= Math.round(threshold * 0.85)) {
        return {
          cls: "bpm-range-pill--warn",
          label: id ? "Mendekati Batas" : "Near Limit",
        }
      }
      return {
        cls: "bpm-range-pill--ok",
        label: id ? "Beban Normal" : "Normal Load",
      }
    },
  },
}

function formatVal(value: number | null, decimals: number): string {
  if (value == null) return "--"
  return decimals > 0 ? value.toFixed(decimals) : String(Math.round(value))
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

function SensorAreaChart({
  points,
  latestValue,
  unit,
  decimals,
  yStep,
  yMinMax,
  ariaLabel,
  gradientId,
}: {
  points: ChartSample[]
  latestValue: number
  unit: string
  decimals: number
  yStep: number
  yMinMax: number
  ariaLabel: string
  gradientId: string
}) {
  const WIDTH = 680
  const HEIGHT = 215
  const PAD = { top: 28, right: 38, bottom: 28, left: 38 }
  const innerW = WIDTH - PAD.left - PAD.right
  const innerH = HEIGHT - PAD.top - PAD.bottom

  const maxVal = Math.max(yMinMax, ...points.map((p) => p.value))
  const step = yStep * Math.ceil(maxVal / (yStep * 5))
  const yMax = Math.ceil(maxVal / step) * step
  const yTicks: number[] = []
  for (let v = 0; v <= yMax; v += step) {
    yTicks.push(v)
  }

  const coords = points.map((p, idx) => {
    const x =
      PAD.left +
      (points.length === 1 ? innerW : (idx / (points.length - 1)) * innerW)
    const clamped = Math.max(0, Math.min(yMax, p.value))
    const y = PAD.top + innerH - (clamped / yMax) * innerH
    return { x, y, value: p.value, label: p.label }
  })

  const linePath = buildSmoothPath(coords)
  const first = coords[0]
  const last = coords[coords.length - 1]
  const areaPath =
    coords.length > 1
      ? `${linePath} L${last.x.toFixed(1)},${(PAD.top + innerH).toFixed(1)} L${first.x.toFixed(1)},${(PAD.top + innerH).toFixed(1)} Z`
      : ""

  const xLabels = coords
    .filter(
      (_, idx) =>
        idx === 0 ||
        idx === coords.length - 1 ||
        (coords.length > 3 && idx === Math.floor(coords.length / 2)),
    )
    .map((point) => ({ x: point.x, text: point.label, bold: point === last }))

  const pillText = `${formatVal(latestValue, decimals)} ${unit}`
  const pillWidth = Math.max(68, pillText.length * 7.6 + 18)
  const pillX = last
    ? Math.min(
        WIDTH - pillWidth - 4,
        Math.max(PAD.left, last.x - pillWidth / 2),
      )
    : WIDTH - pillWidth - 4
  const pillY = last ? Math.max(4, last.y - 38) : 12

  return (
    <div className="bpm-chart-wrap">
      <svg
        className="bpm-chart-svg"
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label={ariaLabel}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#22c55e" stopOpacity="0.26" />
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
                x={PAD.left - 10}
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
            strokeWidth="2.6"
          />
        )}

        {last && (
          <g>
            <circle
              cx={last.x}
              cy={last.y}
              fill="#22c55e"
              fillOpacity="0.22"
              r="10"
            />
            <circle
              cx={last.x}
              cy={last.y}
              fill="#22c55e"
              r="5"
              stroke="#ffffff"
              strokeWidth="2"
            />
            <g transform={`translate(${pillX}, ${pillY})`}>
              <rect
                className="bpm-chart-pill-bg"
                height="24"
                rx="12"
                width={pillWidth}
                x="0"
                y="0"
              />
              <text
                className="bpm-chart-pill-text"
                textAnchor="middle"
                x={pillWidth / 2}
                y="16"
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
            key={`${lbl.text}-${idx}`}
            textAnchor={
              idx === xLabels.length - 1
                ? "end"
                : idx === 0
                  ? "start"
                  : "middle"
            }
            x={lbl.x}
            y={HEIGHT - 6}
          >
            {lbl.text}
          </text>
        ))}
      </svg>
    </div>
  )
}

export function SensorMonitorView({
  sensorType,
  mode,
  onModeChange,
  days,
  onDaysChange,
  detail,
  monitor,
  loading,
  error,
  page,
  totalPages,
  pageStart,
  pageEnd,
  totalRecords,
  onPageChange,
}: {
  sensorType: SensorType
  mode: "realtime" | "historic"
  onModeChange: (next: "realtime" | "historic") => void
  days: PeriodDays
  onDaysChange: (d: PeriodDays) => void
  monitor: SensorMonitor
  detail: SensorDetailResponse | null
  loading: boolean
  error: string
  page: number
  totalPages: number
  pageStart: number
  pageEnd: number
  totalRecords: number
  onPageChange: (nextPage: number) => void
}) {
  const { lang, t } = useLanguage()
  const cfg = SENSOR_CONFIG[sensorType]
  const unit = detail?.unit || cfg.unit

  const [rawOpen, setRawOpen] = useState(false)
  const [periodMenuOpen, setPeriodMenuOpen] = useState(false)
  const periodMenuRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    setRawOpen(false)
    setPeriodMenuOpen(false)
  }, [sensorType, mode, monitor.scope])

  useEffect(() => {
    if (!periodMenuOpen) return
    const handleOutside = (e: MouseEvent) => {
      if (
        periodMenuRef.current &&
        !periodMenuRef.current.contains(e.target as Node)
      ) {
        setPeriodMenuOpen(false)
      }
    }
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPeriodMenuOpen(false)
    }
    document.addEventListener("mousedown", handleOutside)
    document.addEventListener("keydown", handleEsc)
    return () => {
      document.removeEventListener("mousedown", handleOutside)
      document.removeEventListener("keydown", handleEsc)
    }
  }, [periodMenuOpen])

  const records = detail?.records ?? []
  const live = mode === "realtime"
  const samples = monitor.samples[sensorType]
  const chartPoints: ChartSample[] = live
    ? samples.map((point) => ({
        label: formatClock(point.at),
        value: point.value,
      }))
    : (detail?.series ?? [])
  const currentVal = live
    ? (samples.at(-1)?.value ?? null)
    : (detail?.latestValue ?? null)
  const values = chartPoints.map((point) => point.value)
  const avgVal =
    detail?.stats.average ??
    (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null)
  const minVal =
    detail?.stats.min ?? (values.length ? Math.min(...values) : null)
  const maxVal =
    detail?.stats.max ?? (values.length ? Math.max(...values) : null)
  const threshold =
    (live ? monitor.thresholds[sensorType] : detail?.threshold) ??
    cfg.defaultThreshold
  const rangeInfo =
    currentVal == null ? null : cfg.getRange(currentVal, threshold, lang)
  const sensorActive = live && currentVal != null
  const lastUpdateText = formatClock(
    live ? samples.at(-1)?.at : detail?.lastUpdatedAt,
  )
  const emptyText = live
    ? monitor.message
    : loading
      ? t("Memuat riwayat…", "Loading history…")
      : t("Belum ada data pada periode ini", "No data for this period")

  return (
    <div className="bpm-single-page">
      {error && (
        <div className="app-notice bpm-compact-notice" role="alert">
          <span>{error}</span>
        </div>
      )}

      {/* Main Single-Screen Monitoring Card */}
      <section className="panel bpm-main-card">
        <div className="bpm-card-top">
          <div className="bpm-card-kicker">
            <Icon name={cfg.icon} size={18} />
            <span>{live ? cfg.kicker(lang) : cfg.chartAria(lang)}</span>
          </div>

          <div
            className="bpm-mode-pill"
            role="tablist"
            aria-label={t("Mode grafik", "Chart mode")}
          >
            <button
              aria-selected={mode === "realtime"}
              className={`bpm-mode-pill__btn ${
                mode === "realtime" ? "bpm-mode-pill__btn--active" : ""
              }`}
              onClick={() => {
                onModeChange("realtime")
                setPeriodMenuOpen(false)
              }}
              role="tab"
              type="button"
            >
              <Icon name="activity" size={14} />
              <span>{live ? monitor.label : "Live"}</span>
            </button>
            <span className="bpm-mode-pill__sep" aria-hidden="true" />
            <div className="bpm-hist-dropdown-wrap" ref={periodMenuRef}>
              <button
                aria-expanded={periodMenuOpen}
                aria-haspopup="menu"
                aria-selected={mode === "historic"}
                className={`bpm-mode-pill__btn ${
                  mode === "historic" ? "bpm-mode-pill__btn--active" : ""
                }`}
                onClick={() => {
                  if (mode !== "historic") {
                    onModeChange("historic")
                    setPeriodMenuOpen(true)
                  } else {
                    setPeriodMenuOpen((open) => !open)
                  }
                }}
                role="tab"
                type="button"
              >
                <Icon name="calendar" size={14} />
                <span>
                  {mode === "historic"
                    ? `${t("Historis", "Historical")} (${days}${
                        lang === "id" ? "h" : "d"
                      })`
                    : t("Historis", "Historical")}
                </span>
                <svg
                  aria-hidden="true"
                  fill="none"
                  height="12"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2.2"
                  viewBox="0 0 24 24"
                  width="12"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>

              {periodMenuOpen && (
                <div className="bpm-hist-menu" role="menu">
                  {([1, 3, 7, 14, 30] as PeriodDays[]).map((d) => (
                    <button
                      className={`bpm-hist-menu__item ${
                        mode === "historic" && days === d
                          ? "bpm-hist-menu__item--active"
                          : ""
                      }`}
                      key={d}
                      onClick={() => {
                        onDaysChange(d)
                        onModeChange("historic")
                        setPeriodMenuOpen(false)
                      }}
                      role="menuitem"
                      type="button"
                    >
                      <span>
                        {lang === "id"
                          ? `${d} Hari`
                          : `${d} ${d === 1 ? "Day" : "Days"}`}
                      </span>
                      {mode === "historic" && days === d && (
                        <span aria-hidden="true">✓</span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="bpm-hero-grid">
          <div className="bpm-readout">
            <div className="bpm-readout__value">
              <strong>{formatVal(currentVal, cfg.decimals)}</strong>
              <span>{unit}</span>
            </div>

            {rangeInfo && (
              <span className={`bpm-range-pill ${rangeInfo.cls}`}>
                <svg
                  aria-hidden="true"
                  fill="currentColor"
                  height="14"
                  viewBox="0 0 20 20"
                  width="14"
                >
                  <path
                    fillRule="evenodd"
                    d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.707-9.293a1 1 0 0 0-1.414-1.414L9 10.586 7.707 9.293a1 1 0 0 0-1.414 1.414l2 2a1 1 0 0 0 1.414 0l4-4Z"
                    clipRule="evenodd"
                  />
                </svg>
                <span>{rangeInfo.label}</span>
              </span>
            )}

            <div className="bpm-readout__updated">
              <Icon name="time" size={14} />
              <span>
                {t("Pembaruan Terakhir:", "Last Update:")} {lastUpdateText}
              </span>
            </div>

            {live && (
              <div
                className={`bpm-sensor-status ${
                  sensorActive
                    ? "bpm-sensor-status--active"
                    : "bpm-sensor-status--idle"
                }`}
                role="status"
              >
                <span className="bpm-sensor-status__icon" aria-hidden="true">
                  {sensorActive ? (
                    <svg
                      fill="none"
                      height="15"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2.6"
                      viewBox="0 0 24 24"
                      width="15"
                    >
                      <path d="M20 6 9 17l-5-5" />
                    </svg>
                  ) : (
                    <svg
                      fill="none"
                      height="15"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2.4"
                      viewBox="0 0 24 24"
                      width="15"
                    >
                      <circle cx="12" cy="12" r="9" />
                      <path d="M12 8v4" />
                      <path d="M12 16h.01" />
                    </svg>
                  )}
                </span>
                <div className="bpm-sensor-status__copy">
                  <strong>
                    {sensorActive
                      ? t("Sensor Aktif", "Sensor Active")
                      : monitor.message}
                  </strong>
                  <small>
                    {sensorActive
                      ? t("Data sedang diterima", "Receiving sensor data")
                      : monitor.label}
                  </small>
                </div>
              </div>
            )}
          </div>

          {currentVal != null && chartPoints.length ? (
            <SensorAreaChart
              ariaLabel={cfg.chartAria(lang)}
              decimals={cfg.decimals}
              gradientId={`sensorAreaFill-${sensorType}`}
              latestValue={currentVal}
              points={chartPoints}
              unit={unit}
              yMinMax={cfg.yMinMax}
              yStep={cfg.yStep}
            />
          ) : (
            <div className="bpm-chart-wrap sensor-empty">{emptyText}</div>
          )}
        </div>

        <div className="bpm-bottom-row">
          <div className="bpm-kpi-row">
            <article className="bpm-kpi-card">
              <span className="bpm-kpi-card__icon">
                <svg
                  aria-hidden="true"
                  fill="none"
                  height="18"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2.2"
                  viewBox="0 0 24 24"
                  width="18"
                >
                  <path d="M3 17l6-6 4 4 8-8" />
                  <path d="M17 7h4v4" />
                </svg>
              </span>
              <div>
                <span className="bpm-kpi-card__label">
                  {t("Rata-rata", "Average")}
                </span>
                <strong className="bpm-kpi-card__val">
                  {formatVal(avgVal, cfg.decimals)} <small>{unit}</small>
                </strong>
              </div>
            </article>

            <article className="bpm-kpi-card">
              <span className="bpm-kpi-card__icon">
                <svg
                  aria-hidden="true"
                  fill="none"
                  height="18"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2.2"
                  viewBox="0 0 24 24"
                  width="18"
                >
                  <path d="M12 5v14" />
                  <path d="m19 12-7 7-7-7" />
                </svg>
              </span>
              <div>
                <span className="bpm-kpi-card__label">Minimum</span>
                <strong className="bpm-kpi-card__val">
                  {formatVal(minVal, cfg.decimals)} <small>{unit}</small>
                </strong>
              </div>
            </article>

            <article className="bpm-kpi-card">
              <span className="bpm-kpi-card__icon">
                <svg
                  aria-hidden="true"
                  fill="none"
                  height="18"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2.2"
                  viewBox="0 0 24 24"
                  width="18"
                >
                  <path d="M12 19V5" />
                  <path d="m5 12 7-7 7 7" />
                </svg>
              </span>
              <div>
                <span className="bpm-kpi-card__label">
                  {t("Maksimum", "Maximum")}
                </span>
                <strong className="bpm-kpi-card__val">
                  {formatVal(maxVal, cfg.decimals)} <small>{unit}</small>
                </strong>
              </div>
            </article>
          </div>

          <button
            className="bpm-raw-btn"
            onClick={() => setRawOpen(true)}
            type="button"
          >
            <Icon name="report" size={16} />
            <span>{t("Lihat Data Mentah", "View Raw Data")}</span>
          </button>
        </div>
      </section>

      {/* Raw Data Modal */}
      {rawOpen && (
        <div
          className="admin-modal-backdrop"
          onClick={() => setRawOpen(false)}
          role="presentation"
        >
          <div
            aria-labelledby="bpm-raw-modal-title"
            aria-modal="true"
            className="admin-modal bpm-raw-modal"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
          >
            <div className="admin-modal__header">
              <h2 id="bpm-raw-modal-title">{cfg.rawModalTitle(lang)}</h2>
              <button
                aria-label={t("Tutup", "Close")}
                className="icon-button"
                onClick={() => setRawOpen(false)}
                type="button"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            <div className="admin-table-wrap bpm-raw-modal__table">
              {live ? (
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>{t("Waktu diterima", "Received at")}</th>
                      <th>{unit}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {!samples.length && (
                      <tr>
                        <td colSpan={2}>{emptyText}</td>
                      </tr>
                    )}
                    {[...samples].reverse().map((sample) => (
                      <tr key={sample.at}>
                        <td>{formatClock(sample.at)}</td>
                        <td>{sample.value}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>{t("Waktu Pencatatan", "Recorded At")}</th>
                      <th>Device ID</th>
                      <th>{t("Pengguna", "User")}</th>
                      <th>{t("Nilai", "Value")}</th>
                      <th>Status</th>
                      <th>{t("Sumber", "Source")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {records.length === 0 && (
                      <tr>
                        <td colSpan={6}>{cfg.rawEmptyText(lang)}</td>
                      </tr>
                    )}
                    {records.map((r) => (
                      <tr key={r.logId}>
                        <td>{formatSessionDate(r.recordedAt)}</td>
                        <td>
                          <code>{r.deviceId}</code>
                        </td>
                        <td>{r.userName}</td>
                        <td>
                          <strong>{formatNumber(r.value, unit)}</strong>
                        </td>
                        <td>
                          <span
                            className={`status-pill status-pill--${
                              r.isValid ? "completed" : "abandoned"
                            }`}
                          >
                            {r.isValid ? "Valid" : "Invalid"}
                          </span>
                        </td>
                        <td>
                          <span
                            className={`source-badge source-badge--${r.dataSource.toLowerCase()}`}
                          >
                            {r.dataSource}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {mode === "historic" && totalRecords > 0 && (
              <div className="raw-table-pagination">
                <span>
                  {lang === "id"
                    ? `Menampilkan ${pageStart}–${pageEnd} dari ${totalRecords} baris`
                    : `Showing ${pageStart}–${pageEnd} of ${totalRecords} rows`}
                </span>
                <div className="pagination">
                  <button
                    className="ghost-button"
                    disabled={page === 0 || loading}
                    onClick={() => onPageChange(Math.max(0, page - 1))}
                    type="button"
                  >
                    {t("← Sebelumnya", "← Previous")}
                  </button>
                  <span className="subtle-chip">
                    {t("Halaman", "Page")} {page + 1} / {totalPages}
                  </span>
                  <button
                    className="ghost-button"
                    disabled={page + 1 >= totalPages || loading}
                    onClick={() => onPageChange(page + 1)}
                    type="button"
                  >
                    {t("Berikutnya →", "Next →")}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
