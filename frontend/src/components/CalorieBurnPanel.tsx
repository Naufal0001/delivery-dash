import type { LiveTelemetry } from "../services/sessionService";
import { useLanguage } from "../i18n/LanguageContext";
import { formatNumber } from "../utils/formatters";
import { Icon } from "./Icon";
import {
  LiveScrollingChart,
  type LiveChartPoint,
} from "./charts/LiveScrollingChart";

export function CalorieBurnPanel({
  active,
  method,
  weightKg,
  calories,
  caloriesPerMinute,
  history,
}: {
  active: boolean;
  method?: LiveTelemetry["calorieMethod"];
  weightKg?: number | null;
  calories: number | null;
  caloriesPerMinute: number | null;
  history: LiveChartPoint[];
}) {
  const { t } = useLanguage();
  const state = method ?? "UNAVAILABLE";
  const tracking = active && state === "KEYTEL";
  const [badge, subtitle] = active
    ? {
        KEYTEL: [
          t("Aktif", "Active"),
          t(
            `Keytel · Berat awal sesi ${formatNumber(weightKg, "kg")}`,
            `Keytel · Starting weight ${formatNumber(weightKg, "kg")}`,
          ),
        ],
        PAUSED: [
          t("Dijeda", "Paused"),
          t("Putaran roller di bawah 100 RPM.", "Roller speed is below 100 RPM."),
        ],
        NO_PROFILE: [
          t("Profil belum lengkap", "Incomplete profile"),
          t(
            "Lengkapi berat badan, tanggal lahir, dan jenis kelamin.",
            "Add weight, birth date, and sex to your profile.",
          ),
        ],
        NO_BPM: [
          t("Menunggu BPM", "Waiting for BPM"),
          t("Menunggu data detak jantung.", "Waiting for heart rate data."),
        ],
        INVALID_BPM: [
          t("Dijeda", "Paused"),
          t(
            "BPM di luar rentang perhitungan 90–200.",
            "Heart rate is outside the 90–200 BPM calculation range.",
          ),
        ],
        UNAVAILABLE_RATE: [
          t("Dijeda", "Paused"),
          t(
            "Keytel tidak menghasilkan estimasi positif.",
            "Keytel returned no positive estimate.",
          ),
        ],
        UNAVAILABLE: [
          t("Menunggu sensor", "Waiting for sensor"),
          t("Menunggu data putaran roller.", "Waiting for roller data."),
        ],
      }[state]
    : [
        t("Belum mulai", "Not started"),
        t(
          "Kalori mulai dihitung saat sesi dimulai.",
          "Calorie tracking starts with the session.",
        ),
      ];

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
            <h2 id="calorie-panel-title">
              {t("Estimasi Kalori", "Estimated Calories")}
            </h2>
          </div>
        </div>
        <span
          className={`cr-pill ${tracking ? "cr-pill--ok" : "cr-pill--neutral"}`}
        >
          {badge}
        </span>
      </div>

      <div className="dash-metric-body">
        <div className="dash-metric-left">
          <div className="calorie-panel__value">
            <strong>
              {calories !== null && calories !== undefined
                ? formatNumber(calories)
                : "--"}
            </strong>
            <span>kcal</span>
          </div>
          <p className="calorie-panel__sub">{subtitle}</p>
          <div className="dash-inline-meta">
            <span>{t("Laju pembakaran", "Burn rate")}:</span>
            <strong>
              {caloriesPerMinute !== null
                ? `${formatNumber(caloriesPerMinute)} ${t("kcal/menit", "kcal/min")}`
                : "--"}
            </strong>
          </div>
        </div>

        <div className="dash-metric-chart">
          <LiveScrollingChart
            color="#b42318"
            defaultYMax={100}
            emptyText={
              active
                ? t(
                    "Menunggu interval kayuhan dengan BPM valid…",
                    "Waiting for cycling data with a valid heart rate…",
                  )
                : t(
                    "Grafik kalori muncul saat sesi berjalan.",
                    "Calorie chart appears when session is active.",
                  )
            }
            height={210}
            maxPoints={60}
            points={active ? history : []}
            showZeroWhenEmpty
            unit="kcal"
          />
        </div>
      </div>
    </section>
  );
}
