import { useLanguage } from "../../i18n/LanguageContext";
import { formatNumber } from "../../utils/formatters";

export type LiveChartPoint = {
  label: string;
  value: number;
};

const WIDTH = 760;
const PAD = { top: 18, right: 22, bottom: 34, left: 52 };

/**
 * Grafik garis "scrolling": selalu menampilkan N titik terakhir.
 * Saat data baru masuk, jendela grafik bergeser ke kanan sehingga
 * data lama keluar dari layar dan data baru tetap terlihat.
 */
export function LiveScrollingChart({
  points,
  unit,
  color = "#30390d",
  maxPoints = 60,
  height = 240,
  emptyText,
  showZeroWhenEmpty = false,
  defaultYMax = 100,
}: {
  points: LiveChartPoint[];
  unit: string;
  color?: string;
  maxPoints?: number;
  height?: number;
  emptyText?: string;
  showZeroWhenEmpty?: boolean;
  defaultYMax?: number;
}) {
  const { lang, t } = useLanguage();
  const visible = points.slice(-maxPoints);

  if (visible.length === 0) {
    if (!showZeroWhenEmpty) {
      return (
        <div className="live-chart-empty" style={{ minHeight: height }}>
          <span className="live-chart-empty__dot" />
          <span>{emptyText ?? t("Menunggu data sensor…", "Waiting for sensor data…")}</span>
        </div>
      );
    }

    const innerW = WIDTH - PAD.left - PAD.right;
    const innerH = height - PAD.top - PAD.bottom;
    const baselineY = PAD.top + innerH;
    const ticks = [0, 0.25, 0.5, 0.75, 1];

    return (
      <div className="live-chart">
        <svg
          className="live-chart__svg"
          viewBox={`0 0 ${WIDTH} ${height}`}
          role="img"
          aria-label={`Grafik realtime ${unit}`}
        >
          {ticks.map((ratio) => {
            const y = PAD.top + innerH - ratio * innerH;
            const tickValue = ratio * defaultYMax;
            return (
              <g key={ratio}>
                <line
                  className="live-chart__grid"
                  x1={PAD.left}
                  x2={WIDTH - PAD.right}
                  y1={y}
                  y2={y}
                />
                <text
                  className="live-chart__axis"
                  x={PAD.left - 9}
                  y={y + 4}
                  textAnchor="end"
                >
                  {formatNumber(tickValue, "", 0)}
                </text>
              </g>
            );
          })}

          <line
            stroke={color}
            strokeLinecap="round"
            strokeWidth="2.4"
            x1={PAD.left}
            x2={WIDTH - PAD.right}
            y1={baselineY}
            y2={baselineY}
          />
          <circle cx={WIDTH - PAD.right} cy={baselineY} fill={color} r="4.5" />
          <circle
            cx={WIDTH - PAD.right}
            cy={baselineY}
            fill={color}
            opacity="0.18"
            r="9"
          />

          <text className="live-chart__axis" x={PAD.left} y={height - 9}>
            -30s
          </text>
          <text
            className="live-chart__axis"
            textAnchor="middle"
            x={PAD.left + innerW / 2}
            y={height - 9}
          >
            -15s
          </text>
          <text
            className="live-chart__axis"
            textAnchor="end"
            x={WIDTH - PAD.right}
            y={height - 9}
          >
            {t("Sekarang", "Now")}
          </text>
        </svg>

        <div className="live-chart__footer">
          <span className="live-chart__latest">
            {t("Belum ada data", "No data")}
          </span>
          <span className="live-chart__latest">
            <strong>0 {unit}</strong>
          </span>
        </div>
      </div>
    );
  }

  const values = visible.map((p) => p.value);
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const spanPadding = Math.max(1, (rawMax - rawMin) * 0.18);
  const yMin = Math.max(0, rawMin - spanPadding);
  const yMax = rawMax === rawMin ? rawMax + 1 : rawMax + spanPadding;
  const span = yMax - yMin || 1;

  const innerW = WIDTH - PAD.left - PAD.right;
  const innerH = height - PAD.top - PAD.bottom;
  const step = visible.length > 1 ? innerW / (visible.length - 1) : 0;

  const coords = visible.map((p, i) => ({
    x: PAD.left + (visible.length === 1 ? innerW / 2 : i * step),
    y: PAD.top + innerH - ((p.value - yMin) / span) * innerH,
    point: p,
  }));

  const pathD = coords
    .map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(" ");
  const areaD = `${pathD} L${coords[coords.length - 1].x.toFixed(1)},${PAD.top + innerH} L${coords[0].x.toFixed(1)},${PAD.top + innerH} Z`;

  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const last = coords[coords.length - 1];
  const first = visible[0];
  const middle = visible[Math.floor(visible.length / 2)];
  const latest = visible[visible.length - 1];

  return (
    <div className="live-chart">
      <svg
        className="live-chart__svg"
        viewBox={`0 0 ${WIDTH} ${height}`}
        role="img"
        aria-label={`Grafik realtime ${unit}`}
      >
        {ticks.map((t) => {
          const y = PAD.top + innerH - t * innerH;
          const tickValue = yMin + t * span;
          return (
            <g key={t}>
              <line
                className="live-chart__grid"
                x1={PAD.left}
                x2={WIDTH - PAD.right}
                y1={y}
                y2={y}
              />
              <text
                className="live-chart__axis"
                x={PAD.left - 9}
                y={y + 4}
                textAnchor="end"
              >
                {formatNumber(tickValue, "", 0)}
              </text>
            </g>
          );
        })}

        <path d={areaD} fill={color} fillOpacity="0.1" />
        <path
          d={pathD}
          fill="none"
          stroke={color}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2.4"
        />

        {visible.length <= 45 &&
          coords.map((c, i) => (
            <circle
              cx={c.x}
              cy={c.y}
              fill={color}
              key={i}
              opacity={0.55}
              r="2.4"
            />
          ))}

        <circle
          className="live-chart__last-dot"
          cx={last.x}
          cy={last.y}
          fill={color}
          r="5"
        />
        <circle cx={last.x} cy={last.y} fill={color} opacity="0.18" r="10" />

        <text className="live-chart__axis" x={PAD.left} y={height - 9}>
          {first.label}
        </text>
        {visible.length > 2 && (
          <text
            className="live-chart__axis"
            textAnchor="middle"
            x={PAD.left + innerW / 2}
            y={height - 9}
          >
            {middle.label}
          </text>
        )}
        <text
          className="live-chart__axis"
          textAnchor="end"
          x={WIDTH - PAD.right}
          y={height - 9}
        >
          {latest.label}
        </text>
      </svg>

      <div className="live-chart__footer">
        <span className="live-chart__live">
          <i />
          {lang === "id"
            ? `Realtime • ${visible.length} titik terakhir`
            : `Realtime • Last ${visible.length} points`}
        </span>
        <span className="live-chart__latest">
          {latest.label} • <strong>{formatNumber(latest.value, unit)}</strong>
        </span>
      </div>
    </div>
  );
}
