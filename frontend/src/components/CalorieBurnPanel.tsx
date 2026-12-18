import { useLanguage } from "../i18n/LanguageContext";
import type { SessionSummary } from "../types";
import { formatNumber } from "../utils/formatters";
import { Icon } from "./Icon";
import {
  LiveScrollingChart,
  type LiveChartPoint,
} from "./charts/LiveScrollingChart";

export function CalorieBurnPanel({
  active,
  calories,
  caloriesPerMinute,
  history,
  lastSession,
}: {
  active: boolean;
  calories: number | null;
  caloriesPerMinute: number | null;
  history: LiveChartPoint[];
  lastSession: SessionSummary | null;
}) {
  const { t } = useLanguage();
  const showingLastSession = !active && lastSession !== null;
  const displayCalories = active
    ? calories
    : (lastSession?.caloriesKcal ?? null);
  const displayPerMinute = active
    ? caloriesPerMinute
    : lastSession &&
        lastSession.durationSec &&
        lastSession.caloriesKcal !== null
      ? lastSession.caloriesKcal / (lastSession.durationSec / 60)
      : null;

  const subtitle = active
    ? t(
        "Estimasi berjalan dari rata-rata BPM, RPM, dan profil pengguna.",
        "Live estimate from average BPM, RPM, and user profile.",
      )
    : showingLastSession
      ? t(
          "Ringkasan kalori dari sesi bersepeda terakhir yang tersimpan.",
          "Calorie summary from the last saved cycling session.",
        )
      : t(
          "Mulai sesi dari web atau nyalakan game/RFID untuk melihat kalori secara live.",
          "Start a session from the web or activate game/RFID to view live calories.",
        );

  return (
    <section
      className="panel calorie-panel calorie-panel--compact dashboard-split__panel"
      aria-labelledby="calorie-panel-title"
    >
      <div className="calorie-panel__head">
        <div className="calorie-panel__title">
          <span className="calorie-panel__icon">
            <Icon name="flame" size={18} />
          </span>
          <div>
            <h2 id="calorie-panel-title">{t("Kalori Terbakar", "Calories Burned")}</h2>
          </div>
        </div>
        <span
          className={`cr-pill ${active ? "cr-pill--ok" : "cr-pill--neutral"}`}
        >
          {active
            ? t("Sedang membakar", "Burning")
            : showingLastSession
              ? t("Sesi terakhir", "Last session")
              : t("Belum mulai", "Not started")}
        </span>
      </div>

      <div className="dash-metric-body">
        <div className="dash-metric-left">
          <div className="calorie-panel__value">
            <strong>
              {displayCalories !== null && displayCalories !== undefined
                ? formatNumber(displayCalories, "", 0)
                : "--"}
            </strong>
            <span>kcal</span>
          </div>
          <p className="calorie-panel__sub">{subtitle}</p>
          <div className="dash-inline-meta">
            <span>{t("Laju pembakaran", "Burn rate")}:</span>
            <strong>
              {displayPerMinute !== null
                ? `${formatNumber(displayPerMinute)} ${t("kcal/menit", "kcal/min")}`
                : "--"}
            </strong>
          </div>
        </div>

        <div className="dash-metric-chart">
          <LiveScrollingChart
            color="#b42318"
            emptyText={
              active
                ? t(
                    "Menunggu data sensor untuk menghitung kalori…",
                    "Waiting for sensor data to calculate calories…",
                  )
                : t(
                    "Grafik kalori muncul saat sesi berjalan.",
                    "Calorie chart appears when session is active.",
                  )
            }
            height={210}
            maxPoints={60}
            points={active ? history : []}
            unit="kcal"
          />
        </div>
      </div>
    </section>
  );
}
