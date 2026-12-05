import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CalorieBurnPanel } from "../components/CalorieBurnPanel";
import { HeartRatePanel } from "../components/HeartRatePanel";
import { Icon } from "../components/Icon";
import { RecentActivity } from "../components/RecentActivity";
import { SessionCard } from "../components/SessionCard";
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
      label: "Weight",
      value: hasWeight
        ? formatNumber(liveData!.weightKg)
        : profile.weight || "--",
      unit: "kg",
      icon: "weight",
      detail: hasWeight
        ? "Live from sensor"
        : profile.weight
          ? "From your profile"
          : "Add weight in profile",
    },
    {
      label: "Speed",
      value: hasRpm ? rpmToKmh(liveData!.rpm!).toFixed(1) : "--",
      unit: "km/h",
      icon: "distance",
      detail: hasRpm ? `${liveData!.rpm} RPM live` : "Waiting for IoT data",
    },
    {
      label: "Time",
      value: formatStopwatch(elapsedSeconds),
      unit: "",
      icon: "time",
      detail: sessionActive
        ? `Session #${activeSessionId}`
        : latestSession
          ? "Last session duration"
          : "Starts with your workout",
    },
  ];

  return (
    <div className="dashboard">
      <section aria-labelledby="stats-title">
        <div className="section-heading section-heading--workout">
          <div>
            <p className="section-kicker">Workout session</p>
            <h2 id="stats-title">Activity Statistics</h2>
          </div>
          <span className="data-note">
            {sessionActive
              ? `Active DB Session #${activeSessionId} • ${liveData?.totalPoints ?? 0} data points`
              : "IoT values appear when available"}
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
              ? "Memproses…"
              : sessionActive
                ? "Stop Session"
                : "Start Workout"}
          </span>
        </button>
      </section>

      <div className="dashboard-split">
        <CalorieBurnPanel
          active={sessionActive}
          calories={liveCalories}
          caloriesPerMinute={liveCaloriesPerMinute}
          elapsedSeconds={elapsedSeconds}
          history={calorieHistory}
          lastSession={latestSession}
        />
        <HeartRatePanel
          active={sessionActive}
          bpm={hasBpm ? liveData!.bpm : null}
          history={bpmHistory}
        />
      </div>

      {!sessionActive && latestSession && (
        <section className="panel" aria-labelledby="last-session-chart-title">
          <div className="panel__header">
            <div>
              <p className="section-kicker">Hasil Sesi Terakhir</p>
              <h2 id="last-session-chart-title">Grafik Per Data Sensor</h2>
            </div>
            <Link className="ghost-button" to="/history">
              Riwayat Sesi →
            </Link>
          </div>
          <SessionChart sessionId={latestSession.sessionId} />
        </section>
      )}

      <section aria-label="Detail Monitoring">
        <p className="section-kicker">Detail Monitoring</p>
        <div className="dashboard-quicklinks">
          <Link className="cr-detail-link" to="/sensor/bpm">
            Sensor BPM →
          </Link>
          <Link className="cr-detail-link" to="/sensor/rpm">
            Sensor RPM →
          </Link>
          <Link className="cr-detail-link" to="/sensor/weight">
            Sensor Weight →
          </Link>
          <Link className="cr-detail-link" to="/report">
            Laporan Saya →
          </Link>
        </div>
      </section>

      <SessionCard active={sessionActive} />

      <RecentActivity session={latestSession} />
    </div>
  );
}
