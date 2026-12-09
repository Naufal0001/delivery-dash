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
  const hasBpm = active && bpm !== null;

  return (
    <section
      className="panel calorie-panel dashboard-split__panel"
      aria-labelledby="heart-panel-title"
    >
      <div className="calorie-panel__head">
        <div className="calorie-panel__title">
          <span className="calorie-panel__icon heart-panel__icon">
            <Icon name="heart" size={24} />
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

      <div className="calorie-panel__hero">
        <div className="calorie-panel__value">
          <strong>{hasBpm ? bpm : "--"}</strong>
          <span>BPM</span>
        </div>
        <p className="calorie-panel__sub">
          {hasBpm ? t("Langsung dari sensor", "Live from sensor") : t("Menunggu data IoT", "Waiting for IoT data")}
        </p>
      </div>

      <div className="calorie-panel__metrics">
        <div>
          <span>{t("Durasi", "Duration")}</span>
          <strong>{formatStopwatch(durationSeconds)}</strong>
        </div>
      </div>

      <div className="calorie-panel__chart">
        <LiveScrollingChart
          color="#e11d48"
          emptyText={
            active
              ? t("Menunggu data sensor detak jantung…", "Waiting for heart rate sensor data…")
              : t("Grafik BPM akan muncul saat sesi bersepeda berjalan.", "BPM chart will appear while a cycling session is active.")
          }
          height={180}
          maxPoints={60}
          points={active ? history : []}
          unit="BPM"
        />
      </div>
    </section>
  );
}
