import { useEffect, useState } from "react";
import { useLanguage } from "../i18n/LanguageContext";
import { CalorieBurnPanel } from "../components/CalorieBurnPanel";
import { HeartRatePanel } from "../components/HeartRatePanel";
import { Icon } from "../components/Icon";
import { RecentActivity } from "../components/RecentActivity";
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
  const { t } = useLanguage();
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
        const hasSensorTelemetry =
          (data.rpm !== null && data.rpm !== undefined && data.rpm > 0) ||
          (data.bpm !== null && data.bpm !== undefined && data.bpm > 0) ||
          (data.weightKg !== null && data.weightKg !== undefined && data.weightKg > 0);
        const kcal = data.caloriesKcal;
        if (hasSensorTelemetry && typeof kcal === "number") {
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
  const hasAnySensor =
    (hasRpm && liveData!.rpm! > 0) ||
    (hasBpm && liveData!.bpm! > 0) ||
    (hasWeight && liveData!.weightKg! > 0);
  const liveCalories = sessionActive
    ? hasAnySensor
      ? (liveData?.caloriesKcal ?? null)
      : null
    : (latestSession?.caloriesKcal ?? null);
  const liveCaloriesPerMinute = sessionActive
    ? hasAnySensor
      ? (liveData?.caloriesPerMinute ??
        (liveCalories !== null && elapsedSeconds > 0
          ? liveCalories / (elapsedSeconds / 60)
          : null))
      : null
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
      value: hasWeight ? formatNumber(liveData!.weightKg) : "-",
      unit: "kg",
      icon: "weight",
      detail: hasWeight
        ? t("Langsung dari sensor loadcell", "Live from loadcell sensor")
        : t("Menunggu data loadcell", "Waiting for loadcell data"),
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
    <div className="dashboard dashboard--single">
      <section className="dashboard-top" aria-labelledby="stats-title">
        <div className="dashboard-top__head">
          <h2 id="stats-title">{t("Sesi Latihan", "Workout Session")}</h2>
        </div>
        <div className="stats-grid stats-grid--center dashboard-stats">
          {statistics.map((stat) => (
            <StatCard {...stat} key={stat.label} />
          ))}
        </div>
        <button
          className={`workout-session-button dashboard-workout-btn ${sessionActive ? "workout-session-button--stop" : ""}`}
          disabled={busy}
          onClick={onToggleWorkout}
          type="button"
        >
          {busy ? (
            <span className="button-spinner" />
          ) : (
            <Icon name={sessionActive ? "close" : "bike"} size={18} />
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

      <div className="dashboard-split dashboard-split--compact">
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

      <RecentActivity session={latestSession} />
    </div>
  );
}
