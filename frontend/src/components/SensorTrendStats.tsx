import { formatNumber } from "../utils/formatters";

export type TrendPoint = {
  label: string;
  value: number;
  at?: number;
};

function signed(value: number, digits = 1): string {
  const text = Math.abs(value).toFixed(digits);
  return `${value > 0 ? "+" : value < 0 ? "−" : ""}${text}`;
}

/**
 * Statistik "naik turun" dari jendela data yang sedang ditampilkan:
 * delta terakhir, laju perubahan per menit, arah tren, rentang, dan volatilitas.
 */
export function SensorTrendStats({
  points,
  unit,
  windowLabel,
}: {
  points: TrendPoint[];
  unit: string;
  windowLabel?: string;
}) {
  if (points.length === 0) {
    return (
      <div className="trend-stats-empty">
        Statistik tren akan muncul setelah ada minimal dua pembacaan sensor.
      </div>
    );
  }

  const values = points.map((p) => p.value);
  const current = values[values.length - 1];
  const previous = values.length > 1 ? values[values.length - 2] : null;
  const delta = previous !== null ? current - previous : null;

  const sum = values.reduce((total, value) => total + value, 0);
  const average = sum / values.length;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min;

  const epsilon = Math.max(0.5, span * 0.02);
  const trend =
    delta === null
      ? "flat"
      : delta > epsilon
        ? "up"
        : delta < -epsilon
          ? "down"
          : "flat";
  const trendLabel =
    trend === "up" ? "Naik" : trend === "down" ? "Turun" : "Stabil";
  const trendSymbol = trend === "up" ? "↑" : trend === "down" ? "↓" : "→";

  const withTime = points.filter(
    (p) => typeof p.at === "number" && Number.isFinite(p.at),
  );
  const first = withTime[0];
  const last = withTime[withTime.length - 1];
  const minutes =
    first && last && last.at! > first.at!
      ? (last.at! - first.at!) / 60000
      : null;
  const ratePerMinute =
    minutes !== null && minutes > 0
      ? (last!.value - first!.value) / minutes
      : null;

  const variance =
    values.length > 1
      ? values.reduce((total, value) => total + (value - average) ** 2, 0) /
        values.length
      : 0;
  const volatility = Math.sqrt(variance);
  const percentChange = previous ? (delta! / previous) * 100 : null;

  return (
    <div className="trend-stats-grid">
      <article className={`trend-stat trend-stat--${trend}`}>
        <span className="trend-stat__label">Arah tren</span>
        <strong className="trend-stat__value">
          <span className="trend-stat__arrow">{trendSymbol}</span>
          {trendLabel}
        </strong>
        <p>
          {delta !== null
            ? `Δ ${signed(delta)} ${unit} dari pembacaan sebelumnya`
            : "Butuh minimal dua pembacaan"}
        </p>
      </article>

      <article className="trend-stat">
        <span className="trend-stat__label">Laju perubahan</span>
        <strong className="trend-stat__value">
          {ratePerMinute !== null
            ? `${signed(ratePerMinute)} ${unit}/menit`
            : "--"}
        </strong>
        <p>
          {windowLabel ??
            "Dihitung dari selisih titik pertama dan terakhir jendela data"}
        </p>
      </article>

      <article className="trend-stat">
        <span className="trend-stat__label">Rata-rata jendela</span>
        <strong className="trend-stat__value">
          {formatNumber(average, unit)}
        </strong>
        <p>{values.length} pembacaan terakhir</p>
      </article>

      <article className="trend-stat">
        <span className="trend-stat__label">Rentang</span>
        <strong className="trend-stat__value">
          {formatNumber(min, "", 1)} – {formatNumber(max, unit, 1)}
        </strong>
        <p>Selisih {formatNumber(span, unit)}</p>
      </article>

      <article className="trend-stat">
        <span className="trend-stat__label">Volatilitas</span>
        <strong className="trend-stat__value">
          {formatNumber(volatility, unit, 1)}
        </strong>
        <p>Standar deviasi jendela data</p>
      </article>

      <article className="trend-stat">
        <span className="trend-stat__label">Perubahan relatif</span>
        <strong className="trend-stat__value">
          {percentChange !== null ? `${signed(percentChange)}%` : "--"}
        </strong>
        <p>Dibanding pembacaan tepat sebelumnya</p>
      </article>
    </div>
  );
}
