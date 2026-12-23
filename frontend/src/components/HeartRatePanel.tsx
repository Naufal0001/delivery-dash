import { useLanguage } from "../i18n/LanguageContext";
import { formatStopwatch } from "../utils/formatters";
import { Icon } from "./Icon";
import {
  LiveScrollingChart,
  type LiveChartPoint,
} from "./charts/LiveScrollingChart";

export function HeartRatePanel({
  active,
  bpm,
  durationSeconds,
  history,
}: {
  active: boolean;
  bpm: number | null;
  durationSeconds: number;
  history: LiveChartPoint[];
}) {
  const { t } = useLanguage();
  const hasBpm = bpm !== null;

  return (
    <section
      className="panel calorie-panel calorie-panel--compact dashboard-split__panel"
      aria-labelledby="heart-panel-title"
    >
      <div className="calorie-panel__head">
        <div className="calorie-panel__title">
          <span className="calorie-panel__icon heart-panel__icon">
            <Icon name="heart" size={18} />
          </span>
          <div>
            <h2 id="heart-panel-title">{t("Detak Jantung", "Heart Rate")}</h2>
          </div>
        </div>
        <span
          className={`cr-pill ${hasBpm ? "cr-pill--ok" : "cr-pill--neutral"}`}
        >
          {hasBpm ? "Live" : active ? t("Menunggu sensor", "Waiting for sensor") : t("Belum mulai", "Not started")}
        </span>
      </div>

      <div className="dash-metric-body">
        <div className="dash-metric-left">
          <div className="calorie-panel__value">
            <strong>{hasBpm ? bpm : "--"}</strong>
            <span>BPM</span>
          </div>
          <p className="calorie-panel__sub">
            {hasBpm ? t("Langsung dari sensor", "Live from sensor") : t("Menunggu data IoT", "Waiting for IoT data")}
          </p>
          <div className="dash-inline-meta">
            <span>{t("Durasi", "Duration")}:</span>
            <strong>{formatStopwatch(durationSeconds)}</strong>
          </div>
        </div>

        <div className="dash-metric-chart">
          <LiveScrollingChart
            color="#e11d48"
            defaultYMax={180}
            emptyText={
              active
                ? t("Menunggu data sensor detak jantung…", "Waiting for heart rate sensor data…")
                : t("Grafik BPM muncul saat sesi berjalan.", "BPM chart appears when session is active.")
            }
            height={210}
            maxPoints={60}
            points={active ? history : []}
            showZeroWhenEmpty
            unit="BPM"
          />
        </div>
      </div>
    </section>
  );
}
