import type { SessionSummary } from "../types";
import { formatNumber, formatStopwatch } from "../utils/formatters";
import { Icon } from "./Icon";
import {
  LiveScrollingChart,
  type LiveChartPoint,
} from "./charts/LiveScrollingChart";

export function CalorieBurnPanel({
  active,
  calories,
  caloriesPerMinute,
  elapsedSeconds,
  avgBpm,
  avgRpm,
  history,
  lastSession,
}: {
  active: boolean;
  calories: number | null;
  caloriesPerMinute: number | null;
  elapsedSeconds: number;
  avgBpm: number | null;
  avgRpm: number | null;
  history: LiveChartPoint[];
  lastSession: SessionSummary | null;
}) {
  const showingLastSession = !active && lastSession !== null;
  const displayCalories = active
    ? calories
    : (lastSession?.caloriesKcal ?? null);
  const displayElapsed = active
    ? elapsedSeconds
    : (lastSession?.durationSec ?? 0);
  const displayPerMinute = active
    ? caloriesPerMinute
    : lastSession &&
        lastSession.durationSec &&
        lastSession.caloriesKcal !== null
      ? lastSession.caloriesKcal / (lastSession.durationSec / 60)
      : null;
  const displayBpm = active ? avgBpm : (lastSession?.avgBpm ?? null);
  const displayRpm = active ? avgRpm : (lastSession?.avgRpm ?? null);

  const subtitle = active
    ? "Estimasi berjalan dari rata-rata BPM, RPM, dan profil pengguna."
    : showingLastSession
      ? "Ringkasan kalori dari sesi bersepeda terakhir yang tersimpan."
      : "Mulai sesi dari web atau nyalakan game/RFID untuk melihat kalori secara live.";

  return (
    <section
      className="panel calorie-panel"
      aria-labelledby="calorie-panel-title"
    >
      <div className="calorie-panel__head">
        <div className="calorie-panel__title">
          <span className="calorie-panel__icon">
            <Icon name="flame" size={24} />
          </span>
          <div>
            <p className="section-kicker">Energi sesi bersepeda</p>
            <h2 id="calorie-panel-title">Kalori Terbakar</h2>
          </div>
        </div>
        <span
          className={`cr-pill ${active ? "cr-pill--ok" : "cr-pill--neutral"}`}
        >
          {active
            ? "Sedang membakar"
            : showingLastSession
              ? "Sesi terakhir"
              : "Belum mulai"}
        </span>
      </div>

      <div className="calorie-panel__hero">
        <div className="calorie-panel__value">
          <strong>
            {displayCalories !== null && displayCalories !== undefined
              ? formatNumber(displayCalories, "", 0)
              : "--"}
          </strong>
          <span>kcal</span>
        </div>
        <p className="calorie-panel__sub">{subtitle}</p>
      </div>

      <div className="calorie-panel__metrics">
        <div>
          <span>Laju pembakaran</span>
          <strong>
            {displayPerMinute !== null
              ? `${formatNumber(displayPerMinute)} kcal/menit`
              : "--"}
          </strong>
        </div>
        <div>
          <span>Durasi</span>
          <strong>{formatStopwatch(displayElapsed)}</strong>
        </div>
        <div>
          <span>Rata-rata BPM</span>
          <strong>
            {displayBpm !== null
              ? `${formatNumber(displayBpm, "", 0)} BPM`
              : "--"}
          </strong>
        </div>
        <div>
          <span>Rata-rata RPM</span>
          <strong>
            {displayRpm !== null
              ? `${formatNumber(displayRpm, "", 0)} RPM`
              : "--"}
          </strong>
        </div>
      </div>

      <div className="calorie-panel__chart">
        <LiveScrollingChart
          color="#b42318"
          emptyText={
            active
              ? "Menunggu data sensor untuk menghitung kalori…"
              : "Grafik kalori akan muncul saat sesi bersepeda berjalan."
          }
          height={180}
          maxPoints={60}
          points={active ? history : []}
          unit="kcal"
        />
      </div>

      <p className="calorie-panel__note">
        <Icon name="activity" size={16} />
        <span>
          Estimasi memakai rumus Keytel (jika BPM valid) atau MET berdasarkan
          intensitas RPM. Angka bersifat perkiraan dan dipengaruhi berat badan,
          umur, serta gender di profil.
        </span>
      </p>
    </section>
  );
}
