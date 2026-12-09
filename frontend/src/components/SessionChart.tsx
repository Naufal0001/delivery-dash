import { useEffect, useState } from "react";
import { useLanguage } from "../i18n/LanguageContext";
import { fetchSessionChartApi } from "../services/sessionService";
import type { ChartData } from "../types";
import { formatNumber } from "../utils/formatters";

const WIDTH = 420;
const HEIGHT = 170;
const PAD = { top: 14, right: 16, bottom: 28, left: 40 };

type SensorSeries = {
  key: string;
  label: string;
  unit: string;
  color: string;
  values: Array<number | null>;
};

function buildPath(
  values: Array<number | null>,
  min: number,
  max: number,
): string {
  const innerW = WIDTH - PAD.left - PAD.right;
  const innerH = HEIGHT - PAD.top - PAD.bottom;
  const span = max - min || 1;
  const step = values.length > 1 ? innerW / (values.length - 1) : 0;
  let d = "";
  let penDown = false;
  values.forEach((value, index) => {
    if (value === null || value === undefined) {
      penDown = false;
      return;
    }
    const x = PAD.left + (values.length === 1 ? innerW / 2 : index * step);
    const y = PAD.top + innerH - ((value - min) / span) * innerH;
    d += `${penDown ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)} `;
    penDown = true;
  });
  return d.trim();
}

function SensorLineChart({
  series,
  labels,
}: {
  series: SensorSeries;
  labels: string[];
}) {
  const { lang, t } = useLanguage();
  const valid = series.values.filter(
    (value): value is number => value !== null && value !== undefined,
  );

  if (valid.length === 0) {
    return (
      <article className="session-sensor-card">
        <div className="session-sensor-card__head">
          <span
            className="session-sensor-card__dot"
            style={{ background: series.color }}
          />
          <h4>{series.label}</h4>
          <span>{series.unit}</span>
        </div>
        <p className="chart-message">
          {lang === "id"
            ? `Data ${series.label.toLowerCase()} tidak tersedia untuk sesi ini.`
            : `${series.label} data is not available for this session.`}
        </p>
      </article>
    );
  }

  const rawMin = Math.min(...valid);
  const rawMax = Math.max(...valid);
  const padding = Math.max(0.5, (rawMax - rawMin) * 0.15);
  const min = Math.max(0, rawMin - padding);
  const max = rawMax === rawMin ? rawMax + 1 : rawMax + padding;
  const average =
    valid.reduce((total, value) => total + value, 0) / valid.length;
  const innerH = HEIGHT - PAD.top - PAD.bottom;
  const ticks = [0, 0.5, 1];
  const path = buildPath(series.values, min, max);
  const firstLabel = labels[0] ?? "";
  const lastLabel = labels[labels.length - 1] ?? "";

  return (
    <article className="session-sensor-card">
      <div className="session-sensor-card__head">
        <span
          className="session-sensor-card__dot"
          style={{ background: series.color }}
        />
        <h4>{series.label}</h4>
        <span>{series.unit}</span>
      </div>

      <svg
        className="session-sensor-card__chart"
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={`Grafik ${series.label} sesi`}
      >
        {ticks.map((t) => {
          const y = PAD.top + innerH - t * innerH;
          return (
            <g key={t}>
              <line
                className="session-chart__grid"
                x1={PAD.left}
                x2={WIDTH - PAD.right}
                y1={y}
                y2={y}
              />
              <text
                className="session-chart__axis"
                x={PAD.left - 7}
                y={y + 4}
                textAnchor="end"
              >
                {formatNumber(min + t * (max - min), "", 0)}
              </text>
            </g>
          );
        })}
        <path
          d={path}
          fill="none"
          stroke={series.color}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2.2"
        />
        <text className="session-chart__axis" x={PAD.left} y={HEIGHT - 7}>
          {firstLabel}
        </text>
        <text
          className="session-chart__axis"
          textAnchor="end"
          x={WIDTH - PAD.right}
          y={HEIGHT - 7}
        >
          {lastLabel}
        </text>
      </svg>

      <div className="session-sensor-card__stats">
        <span>
          {t("Rata-rata", "Average")} <strong>{formatNumber(average, series.unit)}</strong>
        </span>
        <span>
          Min <strong>{formatNumber(rawMin, series.unit)}</strong>
        </span>
        <span>
          {t("Maks", "Max")} <strong>{formatNumber(rawMax, series.unit)}</strong>
        </span>
        <span>
          {t("Titik", "Points")} <strong>{valid.length}</strong>
        </span>
      </div>
    </article>
  );
}

/** Grafik per data sensor (BPM, RPM, Weight) untuk satu sesi yang sudah selesai. */
export function SessionChart({ sessionId }: { sessionId: number }) {
  const { t } = useLanguage();
  const [data, setData] = useState<ChartData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError("");
    fetchSessionChartApi(sessionId)
      .then((d) => !cancelled && setData(d))
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  if (error)
    return <p className="chart-message chart-message--error">{error}</p>;
  if (!data) return <p className="chart-message">{t("Memuat grafik…", "Loading chart…")}</p>;
  if (data.labels.length === 0)
    return (
      <p className="chart-message">
        {t("Belum ada data sensor untuk sesi ini.", "No sensor data for this session yet.")}
      </p>
    );

  const seriesList: SensorSeries[] = [
    {
      key: "bpm",
      label: t("Detak Jantung", "Heart Rate"),
      unit: "BPM",
      color: "#b42318",
      values: data.bpmData,
    },
    {
      key: "rpm",
      label: t("Kecepatan Kayuhan", "Cadence"),
      unit: "RPM",
      color: "#30390d",
      values: data.rpmData,
    },
    {
      key: "weight",
      label: t("Berat Badan", "Weight"),
      unit: "kg",
      color: "#2f6fed",
      values: data.weightData ?? [],
    },
  ];

  return (
    <div className="session-sensor-grid">
      {seriesList.map((series) => (
        <SensorLineChart
          key={series.key}
          labels={data.labels}
          series={series}
        />
      ))}
    </div>
  );
}
