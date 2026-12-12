import { useLanguage } from "../i18n/LanguageContext";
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
  const { lang, t } = useLanguage();
  if (points.length === 0) {
    return (
      <div className="trend-stats-empty">
        {t(
          "Statistik tren akan muncul setelah ada minimal dua pembacaan sensor.",
          "Trend statistics will appear once at least two sensor readings are available.",
        )}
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
    trend === "up"
      ? t("Naik", "Rising")
      : trend === "down"
        ? t("Turun", "Falling")
        : t("Stabil", "Stable");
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
        <span className="trend-stat__label">{t("Arah tren", "Trend direction")}</span>
        <strong className="trend-stat__value">
          <span className="trend-stat__arrow">{trendSymbol}</span>
          {trendLabel}
        </strong>
        <p>
          {delta !== null
            ? lang === "id"
              ? `Δ ${signed(delta)} ${unit} dari pembacaan sebelumnya`
              : `Δ ${signed(delta)} ${unit} from previous reading`
            : t("Butuh minimal dua pembacaan", "Needs at least two readings")}
        </p>
      </article>

      <article className="trend-stat">
        <span className="trend-stat__label">{t("Laju perubahan", "Rate of change")}</span>
        <strong className="trend-stat__value">
          {ratePerMinute !== null
            ? `${signed(ratePerMinute)} ${unit}/${t("menit", "min")}`
            : "--"}
        </strong>
        <p>
          {windowLabel ??
            t(
              "Dihitung dari selisih titik pertama dan terakhir jendela data",
              "Calculated from the difference between first and last points in the window",
            )}
        </p>
      </article>

      <article className="trend-stat">
        <span className="trend-stat__label">{t("Rata-rata jendela", "Window average")}</span>
        <strong className="trend-stat__value">
          {formatNumber(average, unit)}
        </strong>
        <p>
          {lang === "id"
            ? `${values.length} pembacaan terakhir`
            : `Last ${values.length} readings`}
        </p>
      </article>

      <article className="trend-stat">
        <span className="trend-stat__label">{t("Rentang", "Range")}</span>
        <strong className="trend-stat__value">
          {formatNumber(min, "", 1)} – {formatNumber(max, unit, 1)}
        </strong>
        <p>
          {t("Selisih", "Spread")} {formatNumber(span, unit)}
        </p>
      </article>

      <article className="trend-stat">
        <span className="trend-stat__label">{t("Volatilitas", "Volatility")}</span>
        <strong className="trend-stat__value">
          {formatNumber(volatility, unit, 1)}
        </strong>
        <p>{t("Standar deviasi jendela data", "Standard deviation of data window")}</p>
      </article>

      <article className="trend-stat">
        <span className="trend-stat__label">{t("Perubahan relatif", "Relative change")}</span>
        <strong className="trend-stat__value">
          {percentChange !== null ? `${signed(percentChange)}%` : "--"}
        </strong>
        <p>{t("Dibanding pembacaan tepat sebelumnya", "Compared to the immediately preceding reading")}</p>
      </article>
    </div>
  );
}
