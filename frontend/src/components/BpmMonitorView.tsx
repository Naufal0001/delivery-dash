import { useEffect, useMemo, useRef, useState } from "react";
import { useLanguage, type Language } from "../i18n/LanguageContext";
import type {
  PeriodDays,
  SensorDetailResponse,
  SensorType,
} from "../types";
import {
  formatClock,
  formatNumber,
  formatSessionDate,
} from "../utils/formatters";
import { Icon } from "./Icon";

type ChartSample = {
  label: string;
  value: number;
};

type SensorViewConfig = {
  icon: "heart" | "activity" | "weight";
  unit: string;
  decimals: number;
  yStep: number;
  yMinMax: number;
  defaultThreshold: number;
  kicker: (lang: Language) => string;
  chartAria: (lang: Language) => string;
  rawModalTitle: (lang: Language) => string;
  rawEmptyText: (lang: Language) => string;
  getRange: (
    value: number,
    threshold: number,
    lang: Language,
  ) => { cls: string; label: string };
};

const ZERO_CHART_POINTS: ChartSample[] = Array.from({ length: 12 }, (_, i) => ({
  label: `${i}`,
  value: 0,
}));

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
      const id = lang === "id";
      if (value >= threshold) {
        return {
          cls: "bpm-range-pill--danger",
          label: id ? "Melebihi Batas" : "High Range",
        };
      }
      if (value >= Math.round(threshold * 0.85)) {
        return {
          cls: "bpm-range-pill--warn",
          label: id ? "Waspada" : "Elevated",
        };
      }
      return {
        cls: "bpm-range-pill--ok",
        label: id ? "Rentang Normal" : "Normal Range",
      };
    },
  },
  rpm: {
    icon: "activity",
    unit: "RPM",
    decimals: 0,
    yStep: 40,
    yMinMax: 120,
    defaultThreshold: 110,
    kicker: (lang) =>
      lang === "id" ? "KECEPATAN KAYUHAN SAAT INI" : "CURRENT SPEED (RPM)",
    chartAria: (lang) =>
      lang === "id" ? "Grafik kecepatan kayuhan RPM" : "RPM speed chart",
    rawModalTitle: (lang) =>
      lang === "id" ? "Data Mentah Sensor RPM" : "Raw RPM Sensor Data",
    rawEmptyText: (lang) =>
      lang === "id"
        ? "Belum ada data pengukuran RPM dari database."
        : "No RPM measurement records from database yet.",
    getRange: (value, threshold, lang) => {
      const id = lang === "id";
      if (value >= threshold) {
        return {
          cls: "bpm-range-pill--warn",
          label: id ? "Kayuhan Tinggi" : "High Speed",
        };
      }
      if (value < 30) {
        return {
          cls: "bpm-range-pill--warn",
          label: id ? "Kayuhan Pelan" : "Low Pace",
        };
      }
      return {
        cls: "bpm-range-pill--ok",
        label: id ? "Kecepatan Optimal" : "Optimal Speed",
      };
    },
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
      const id = lang === "id";
      if (value >= threshold) {
        return {
          cls: "bpm-range-pill--danger",
          label: id ? "Melebihi Batas" : "Over Limit",
        };
      }
      if (value >= Math.round(threshold * 0.85)) {
        return {
          cls: "bpm-range-pill--warn",
          label: id ? "Mendekati Batas" : "Near Limit",
        };
      }
      return {
        cls: "bpm-range-pill--ok",
        label: id ? "Beban Normal" : "Normal Load",
      };
    },
  },
};

function formatVal(value: number, decimals: number): string {
  return decimals > 0 ? value.toFixed(decimals) : String(Math.round(value));
}

function buildSmoothPath(coords: Array<{ x: number; y: number }>): string {
  if (coords.length === 0) return "";
  if (coords.length === 1)
    return `M${coords[0].x.toFixed(1)},${coords[0].y.toFixed(1)}`;

  let d = `M${coords[0].x.toFixed(1)},${coords[0].y.toFixed(1)}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[Math.max(0, i - 1)];
    const p1 = coords[i];
    const p2 = coords[i + 1];
    const p3 = coords[Math.min(coords.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
  }
  return d;
}

function SensorAreaChart({
  points,
  isLive,
  latestValue,
  unit,
  decimals,
  yStep,
  yMinMax,
  ariaLabel,
  gradientId,
}: {
  points: ChartSample[];
  isLive: boolean;
  latestValue: number;
  unit: string;
  decimals: number;
  yStep: number;
  yMinMax: number;
  ariaLabel: string;
  gradientId: string;
}) {
  const { t } = useLanguage();
  const WIDTH = 680;
  const HEIGHT = 215;
  const PAD = { top: 28, right: 38, bottom: 28, left: 38 };
  const innerW = WIDTH - PAD.left - PAD.right;
  const innerH = HEIGHT - PAD.top - PAD.bottom;

  const maxVal = Math.max(yMinMax, ...points.map((p) => p.value));
  const yMax = Math.ceil(maxVal / yStep) * yStep;
  const yTicks: number[] = [];
  for (let v = 0; v <= yMax; v += yStep) {
    yTicks.push(v);
  }

  const coords = points.map((p, idx) => {
    const x =
      PAD.left +
      (points.length === 1 ? innerW : (idx / (points.length - 1)) * innerW);
    const clamped = Math.max(0, Math.min(yMax, p.value));
    const y = PAD.top + innerH - (clamped / yMax) * innerH;
    return { x, y, value: p.value, label: p.label };
  });

  const linePath = buildSmoothPath(coords);
  const first = coords[0];
  const last = coords[coords.length - 1];
  const areaPath =
    coords.length > 1
      ? `${linePath} L${last.x.toFixed(1)},${(PAD.top + innerH).toFixed(1)} L${first.x.toFixed(1)},${(PAD.top + innerH).toFixed(1)} Z`
      : "";

  const xLabels = isLive
    ? [
        { x: PAD.left, text: "-30s", bold: false },
        { x: PAD.left + innerW * 0.28, text: "-20s", bold: false },
        { x: PAD.left + innerW * 0.56, text: "-10s", bold: false },
        { x: PAD.left + innerW, text: t("Sekarang", "Now"), bold: true },
      ]
    : points.length >= 2
      ? [
          { x: PAD.left, text: points[0].label, bold: false },
          {
            x: PAD.left + innerW * 0.5,
            text: points[Math.floor(points.length / 2)].label,
            bold: false,
          },
          {
            x: PAD.left + innerW,
            text: points[points.length - 1].label,
            bold: true,
          },
        ]
      : [{ x: PAD.left + innerW, text: points[0]?.label ?? "", bold: true }];

  const pillText = `${formatVal(latestValue, decimals)} ${unit}`;
  const pillWidth = Math.max(68, pillText.length * 7.6 + 18);
  const pillX = last
    ? Math.min(
        WIDTH - pillWidth - 4,
        Math.max(PAD.left, last.x - pillWidth / 2),
      )
    : WIDTH - pillWidth - 4;
  const pillY = last ? Math.max(4, last.y - 38) : 12;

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
          const y = PAD.top + innerH - (tick / yMax) * innerH;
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
          );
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
              lbl.bold ? "bpm-chart-axis bpm-chart-axis--bold" : "bpm-chart-axis"
            }
            key={`${lbl.text}-${idx}`}
            textAnchor={
              idx === 0
                ? "start"
                : idx === xLabels.length - 1
                  ? "end"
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
  );
}

export function BpmMonitorView({
  sensorType,
  mode,
  onModeChange,
  days,
  onDaysChange,
  detail,
  loading,
  error,
  page,
  totalPages,
  pageStart,
  pageEnd,
  totalRecords,
  onPageChange,
}: {
  sensorType: SensorType;
  mode: "realtime" | "historic";
  onModeChange: (next: "realtime" | "historic") => void;
  days: PeriodDays;
  onDaysChange: (d: PeriodDays) => void;
  detail: SensorDetailResponse | null;
  loading: boolean;
  error: string;
  page: number;
  totalPages: number;
  pageStart: number;
  pageEnd: number;
  totalRecords: number;
  onPageChange: (nextPage: number) => void;
}) {
  const { lang, t } = useLanguage();
  const cfg = SENSOR_CONFIG[sensorType];
  const unit = detail?.unit || cfg.unit;

  const [rawOpen, setRawOpen] = useState(false);
  const [periodMenuOpen, setPeriodMenuOpen] = useState(false);
  const periodMenuRef = useRef<HTMLDivElement>(null);

  // Close popups whenever switching between BPM, RPM, and Weight.
  useEffect(() => {
    setRawOpen(false);
    setPeriodMenuOpen(false);
  }, [sensorType]);

  useEffect(() => {
    if (!periodMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        periodMenuRef.current &&
        !periodMenuRef.current.contains(e.target as Node)
      ) {
        setPeriodMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPeriodMenuOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [periodMenuOpen]);

  const records = detail?.records ?? [];
  const hasRealLiveData =
    (detail?.latestValue !== null && detail?.latestValue !== undefined) ||
    records.length > 0;
  const hasRealHistoricData =
    (detail?.series?.length ?? 0) > 0 ||
    (detail?.stats?.count ?? 0) > 0 ||
    records.length > 0;
  const hasRealData =
    mode === "realtime" ? hasRealLiveData : hasRealHistoricData;

  const chartPoints: ChartSample[] = useMemo(() => {
    if (mode === "realtime") {
      if (hasRealLiveData && records.length > 0) {
        return [...records]
          .reverse()
          .slice(-30)
          .map((r) => ({
            label: formatClock(r.recordedAt),
            value: r.value,
          }));
      }
      if (
        hasRealLiveData &&
        detail?.latestValue !== null &&
        detail?.latestValue !== undefined
      ) {
        return [{ label: t("Sekarang", "Now"), value: detail.latestValue }];
      }
      return ZERO_CHART_POINTS;
    }

    if (hasRealHistoricData && (detail?.series?.length ?? 0) > 0) {
      return detail!.series.map((pt) => ({
        label: pt.label,
        value: pt.value,
      }));
    }
    return ZERO_CHART_POINTS;
  }, [mode, hasRealLiveData, hasRealHistoricData, records, detail, t]);

  const currentVal = useMemo(() => {
    if (!hasRealData) return 0;
    if (detail?.latestValue !== null && detail?.latestValue !== undefined) {
      return detail.latestValue;
    }
    if (chartPoints.length > 0) {
      return chartPoints[chartPoints.length - 1].value;
    }
    return 0;
  }, [hasRealData, detail?.latestValue, chartPoints]);

  const { avgVal, minVal, maxVal } = useMemo(() => {
    if (!hasRealData) {
      return { avgVal: 0, minVal: 0, maxVal: 0 };
    }
    const s = detail?.stats;
    if (s && s.average !== null && s.min !== null && s.max !== null) {
      return { avgVal: s.average, minVal: s.min, maxVal: s.max };
    }
    const vals = chartPoints.map((p) => p.value);
    if (vals.length > 0) {
      const sum = vals.reduce((a, b) => a + b, 0);
      return {
        avgVal: sum / vals.length,
        minVal: Math.min(...vals),
        maxVal: Math.max(...vals),
      };
    }
    return { avgVal: 0, minVal: 0, maxVal: 0 };
  }, [hasRealData, detail?.stats, chartPoints]);

  const threshold = detail?.threshold ?? cfg.defaultThreshold;
  const rangeInfo = hasRealData
    ? cfg.getRange(currentVal, threshold, lang)
    : {
        cls: "bpm-range-pill--neutral",
        label: t("Belum ada data", "No data"),
      };

  const lastUpdateText =
    hasRealData && detail?.lastUpdatedAt
      ? formatClock(detail.lastUpdatedAt)
      : t("Belum ada data", "No data");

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
            <span>{cfg.kicker(lang)}</span>
          </div>

          <div
            className="bpm-mode-pill"
            role="tablist"
            aria-label={t("Mode grafik", "Chart mode")}
          >
            <button
              aria-selected={mode === "realtime"}
              className={`bpm-mode-pill__btn ${mode === "realtime" ? "bpm-mode-pill__btn--active" : ""}`}
              onClick={() => {
                onModeChange("realtime");
                setPeriodMenuOpen(false);
              }}
              role="tab"
              type="button"
            >
              <Icon name="activity" size={14} />
              <span>Live</span>
            </button>
            <span className="bpm-mode-pill__sep" aria-hidden="true" />
            <div className="bpm-hist-dropdown-wrap" ref={periodMenuRef}>
              <button
                aria-expanded={periodMenuOpen}
                aria-haspopup="menu"
                aria-selected={mode === "historic"}
                className={`bpm-mode-pill__btn ${mode === "historic" ? "bpm-mode-pill__btn--active" : ""}`}
                onClick={() => {
                  if (mode !== "historic") {
                    onModeChange("historic");
                    setPeriodMenuOpen(true);
                  } else {
                    setPeriodMenuOpen((open) => !open);
                  }
                }}
                role="tab"
                type="button"
              >
                <Icon name="calendar" size={14} />
                <span>
                  {mode === "historic"
                    ? `${t("Historis", "Historical")} (${days}${lang === "id" ? "h" : "d"})`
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
                      className={`bpm-hist-menu__item ${mode === "historic" && days === d ? "bpm-hist-menu__item--active" : ""}`}
                      key={d}
                      onClick={() => {
                        onDaysChange(d);
                        onModeChange("historic");
                        setPeriodMenuOpen(false);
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

            <div className="bpm-readout__updated">
              <Icon name="time" size={14} />
              <span>
                {t("Pembaruan Terakhir:", "Last Update:")} {lastUpdateText}
              </span>
            </div>
          </div>

          <SensorAreaChart
            ariaLabel={cfg.chartAria(lang)}
            decimals={cfg.decimals}
            gradientId={`sensorAreaFill-${sensorType}`}
            isLive={mode === "realtime"}
            latestValue={currentVal}
            points={chartPoints}
            unit={unit}
            yMinMax={cfg.yMinMax}
            yStep={cfg.yStep}
          />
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
                          className={`status-pill status-pill--${r.isValid ? "completed" : "abandoned"}`}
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
  );
}
