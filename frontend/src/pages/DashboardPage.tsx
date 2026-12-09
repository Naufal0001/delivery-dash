import { useEffect, useState } from "react";
import { useLanguage } from "../i18n/LanguageContext";
import { CalorieBurnPanel } from "../components/CalorieBurnPanel";
import { HeartRatePanel } from "../components/HeartRatePanel";
import { Icon } from "../components/Icon";
import { RecentActivity } from "../components/RecentActivity";
import { SessionChart } from "../components/SessionChart";
import { StatCard } from "../components/StatCard";
import type { LiveChartPoint } from "../components/charts/LiveScrollingChart";
import {
  fetchLatestTelemetryApi,
  type LiveTelemetry,
} from "../services/sessionService";
import type { IconName, SessionSummary, UserProfile } from "../types";
import {
  formatClock,
  formatNumber,
  formatStopwatch,
  rpmToKmh,
} from "../utils/formatters";

const POLL_INTERVAL_MS = 2000;

export function DashboardPage({
  profile,
  latestSession,
  activeSessionId,
  workoutStartedAt,
  busy,
  onToggleWorkout,
}: {
  profile: UserProfile;
  latestSession: SessionSummary | null;
  activeSessionId: number | null;
  workoutStartedAt: number | null;
  busy: boolean;
  onToggleWorkout: () => void;
}) {
  const { lang, t } = useLanguage();
  const sessionActive = workoutStartedAt !== null && activeSessionId !== null;
  const [now, setNow] = useState(() => Date.now());
  const [liveData, setLiveData] = useState<LiveTelemetry | null>(null);
  const [calorieHistory, setCalorieHistory] = useState<LiveChartPoint[]>([]);
  const [bpmHistory, setBpmHistory] = useState<LiveChartPoint[]>([]);

  // Grafik kalori & BPM selalu mulai dari nol setiap sesi baru.
  useEffect(() => {
    setCalorieHistory([]);
    setBpmHistory([]);
  }, [activeSessionId]);

  // Stopwatch: selalu dihitung dari startTime server, jadi tetap benar setelah refresh
  useEffect(() => {
    if (!sessionActive) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [sessionActive]);

  // Tarik data BPM & RPM terbaru setiap 2 detik saat sesi aktif
  useEffect(() => {
    if (!sessionActive || !activeSessionId) {
      setLiveData(null);
      return;
    }
    let cancelled = false;
    const poll = async () => {
      try {
        const data = await fetchLatestTelemetryApi(activeSessionId);
        if (cancelled) return;
        setLiveData(data);
        const kcal = data.caloriesKcal;
        if (typeof kcal === "number") {
          const label = formatClock(new Date().toISOString());
          setCalorieHistory((current) => {
            const point = { label, value: kcal };
            const last = current[current.length - 1];
            const next =
              last && last.label === label
                ? [...current.slice(0, -1), point]
                : [...current, point];
            return next.slice(-120);
          });
        }
        const bpmNow = data.bpm;
        if (typeof bpmNow === "number") {
          const label = formatClock(new Date().toISOString());
          setBpmHistory((current) => {
            const point = { label, value: bpmNow };
            const last = current[current.length - 1];
            const next =
              last && last.label === label
                ? [...current.slice(0, -1), point]
                : [...current, point];
            return next.slice(-120);
          });
        }
      } catch {
        // Abaikan error sementara saat polling
      }
    };
    void poll();
    const interval = window.setInterval(poll, POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [sessionActive, activeSessionId]);

  const elapsedSeconds = sessionActive
    ? Math.max(0, Math.floor((now - (workoutStartedAt ?? now)) / 1000))
    : (latestSession?.durationSec ?? 0);

  const hasRpm =
    sessionActive && liveData?.rpm !== null && liveData?.rpm !== undefined;
  const hasBpm =
    sessionActive && liveData?.bpm !== null && liveData?.bpm !== undefined;
  const hasWeight =
    sessionActive &&
    liveData?.weightKg !== null &&
    liveData?.weightKg !== undefined;
  const liveCalories = sessionActive
    ? (liveData?.caloriesKcal ?? null)
    : (latestSession?.caloriesKcal ?? null);
  const liveCaloriesPerMinute = sessionActive
    ? (liveData?.caloriesPerMinute ??
      (liveCalories !== null && elapsedSeconds > 0
        ? liveCalories / (elapsedSeconds / 60)
        : null))
    : null;

  const statistics: Array<{
    label: string;
    value: string;
    unit: string;
    icon: IconName;
    detail: string;
  }> = [
    {
      label: t("Berat Badan", "Weight"),
      value: hasWeight
        ? formatNumber(liveData!.weightKg)
        : profile.weight || "--",
      unit: "kg",
      icon: "weight",
      detail: hasWeight
        ? t("Langsung dari sensor", "Live from sensor")
        : profile.weight
          ? t("Dari profil Anda", "From your profile")
          : t("Tambahkan berat di profil", "Add weight in profile"),
    },
    {
      label: t("Kecepatan", "Speed"),
      value: hasRpm ? rpmToKmh(liveData!.rpm!).toFixed(1) : "--",
      unit: "km/h",
      icon: "distance",
      detail: hasRpm
        ? `${liveData!.rpm} RPM live`
        : t("Menunggu data IoT", "Waiting for IoT data"),
    },
    {
      label: t("Waktu", "Time"),
      value: formatStopwatch(elapsedSeconds),
      unit: "",
      icon: "time",
      detail: sessionActive
        ? `${t("Sesi", "Session")} #${activeSessionId}`
        : latestSession
          ? t("Durasi sesi terakhir", "Last session duration")
          : t("Dimulai saat latihan", "Starts with your workout"),
    },
  ];

  return (
    <div className="dashboard">
      <section aria-labelledby="stats-title">
        <div className="section-heading section-heading--workout">
          <div>
            <p className="section-kicker">{t("Sesi latihan", "Workout session")}</p>
            <h2 id="stats-title">{t("Statistik Aktivitas", "Activity Statistics")}</h2>
          </div>
          <span className="data-note">
            {sessionActive
              ? lang === "id"
                ? `Sesi DB Aktif #${activeSessionId} • ${liveData?.totalPoints ?? 0} titik data`
                : `Active DB Session #${activeSessionId} • ${liveData?.totalPoints ?? 0} data points`
              : t("Nilai IoT muncul saat tersedia", "IoT values appear when available")}
          </span>
        </div>
        <div className="stats-grid stats-grid--center">
          {statistics.map((stat) => (
            <StatCard {...stat} key={stat.label} />
          ))}
        </div>
        <button
          className={`workout-session-button ${sessionActive ? "workout-session-button--stop" : ""}`}
          disabled={busy}
          onClick={onToggleWorkout}
          type="button"
        >
          {busy ? (
            <span className="button-spinner" />
          ) : (
            <Icon name={sessionActive ? "close" : "bike"} size={19} />
          )}
          <span>
            {busy
              ? t("Memproses…", "Processing…")
              : sessionActive
                ? t("Hentikan Sesi", "Stop Session")
                : t("Mulai Latihan", "Start Workout")}
          </span>
        </button>
      </section>

      <div className="dashboard-split">
        <CalorieBurnPanel
          active={sessionActive}
          calories={liveCalories}
          caloriesPerMinute={liveCaloriesPerMinute}
          history={calorieHistory}
          lastSession={latestSession}
        />
        <HeartRatePanel
          active={sessionActive}
          bpm={hasBpm ? liveData!.bpm : null}
          durationSeconds={
            sessionActive ? elapsedSeconds : (latestSession?.durationSec ?? 0)
          }
          history={bpmHistory}
        />
      </div>

      {!sessionActive && latestSession && (
        <section className="panel" aria-labelledby="last-session-chart-title">
          <div className="panel__header">
            <div>
              <h2 id="last-session-chart-title">{t("Grafik Per Data Sensor", "Chart by Sensor Data")}</h2>
            </div>
          </div>
          <SessionChart sessionId={latestSession.sessionId} />
        </section>
      )}

      <RecentActivity session={latestSession} />
    </div>
  );
}
