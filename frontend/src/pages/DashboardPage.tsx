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
  fetchPreviewApi,
  type SensorPreview,
  type LiveTelemetry,
} from "../services/sessionService";
import type { IconName, SessionSummary, UserProfile } from "../types";
import {
  formatClock,
  formatNumber,
  formatStopwatch,
  formatDistance,
} from "../utils/formatters";

const POLL_INTERVAL_MS = 2000;

function hasSensorTelemetry(data: LiveTelemetry) {
  return (data.rpm ?? 0) > 0 || (data.bpm ?? 0) > 0 || (data.weightKg ?? 0) > 0;
}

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
  const [preview, setPreview] = useState<SensorPreview | null>(null);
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

  // Pratinjau tidak pernah menambah titik pada grafik latihan.
  useEffect(() => {
    if (sessionActive) return;
    let cancelled = false;
    let timer: number;
    async function poll() {
      if (document.hidden) {
        setPreview(null);
        timer = window.setTimeout(poll, POLL_INTERVAL_MS);
        return;
      }
      try {
        const data = await fetchPreviewApi();
        if (!cancelled) setPreview(data);
      } catch {
        if (!cancelled) setPreview({ status: "offline", bpm: null, rpm: null, speedKmh: null });
      }
      if (!cancelled) timer = window.setTimeout(poll, POLL_INTERVAL_MS);
    }
    void poll();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      setPreview(null);
    };
  }, [sessionActive]);

  // Tarik data BPM & RPM terbaru setiap 2 detik saat sesi aktif
  useEffect(() => {
    if (!sessionActive || !activeSessionId) {
      setLiveData(null);
      return;
    }
    let cancelled = false;
    let timer: number;
    setLiveData(null);
    const poll = async () => {
      try {
        const data = await fetchLatestTelemetryApi(activeSessionId);
        if (cancelled) return;
        setLiveData(data);
        const kcal = data.caloriesKcal;
        if (hasSensorTelemetry(data) && typeof kcal === "number") {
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
        if (!cancelled) setLiveData(null);
      } finally {
        if (!cancelled) timer = window.setTimeout(poll, POLL_INTERVAL_MS);
      }
    };
    void poll();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [sessionActive, activeSessionId]);

  const elapsedSeconds = sessionActive
    ? Math.max(0, Math.floor((now - (workoutStartedAt ?? now)) / 1000))
    : 0;

  const sensors = sessionActive ? liveData : preview;
  const [tone, label] = {
    ready: ["ok", t("Sensor siap", "Sensors ready")],
    waiting: ["warn", t("Menunggu sensor", "Waiting for sensors")],
    offline: ["danger", t("Sensor terputus", "Sensors offline")],
    busy: ["neutral", t("Sepeda sedang digunakan", "Bike in use")],
  }[preview?.status ?? "waiting"];
  const telemetry = sessionActive && liveData && hasSensorTelemetry(liveData)
    ? liveData
    : null;
  const liveCalories = telemetry?.caloriesKcal ?? null;
  const liveCaloriesPerMinute =
    telemetry?.caloriesPerMinute ??
    (liveCalories !== null && elapsedSeconds > 0
      ? liveCalories / (elapsedSeconds / 60)
      : null);

  const statistics: Array<{
    label: string;
    value: string;
    unit: string;
    icon: IconName;
    detail: string;
  }> = [
    {
      label: t("Berat Badan", "Weight"),
      value: sensors?.weightKg != null
        ? formatNumber(sensors.weightKg)
        : profile.weight || "--",
      unit: "kg",
      icon: "weight",
      detail: sensors?.weightKg != null
        ? t("Langsung dari sensor", "Live from sensor")
        : profile.weight
          ? t("Dari profil Anda", "From your profile")
          : t("Tambahkan berat di profil", "Add weight in profile"),
    },
    {
      label: t("Kecepatan", "Speed"),
      value: sensors?.speedKmh?.toFixed(1) ?? "--",
      unit: "km/h",
      icon: "distance",
      detail: sensors?.rpm != null
        ? `${sensors.rpm} RPM roller`
        : t("Menunggu data IoT", "Waiting for IoT data"),
    },
    {
      label: t("Waktu", "Time"),
      value: formatStopwatch(elapsedSeconds),
      unit: "",
      icon: "time",
      detail: `${t("Jarak", "Distance")} ${formatDistance(sessionActive ? liveData?.distanceM ?? 0 : 0)}`,
    },
  ];

  return (
    <div className="dashboard dashboard--single">
      <section className="dashboard-top" aria-labelledby="stats-title">
        <div className="dashboard-top__head">
          <h2 id="stats-title">{sessionActive ? t("Sesi Latihan", "Workout Session") : "Live Preview"}</h2>
          {!sessionActive && (
            <span role="status" className={`cr-pill cr-pill--${tone}`}>{label}</span>
          )}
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
                : t("Mulai Sesi", "Start Session")}
          </span>
        </button>
      </section>

      <div className="dashboard-split dashboard-split--compact">
        <CalorieBurnPanel
          active={sessionActive}
          calories={liveCalories}
          caloriesPerMinute={liveCaloriesPerMinute}
          history={calorieHistory}
        />
        <HeartRatePanel
          active={sessionActive}
          bpm={sensors?.bpm ?? null}
          durationSeconds={elapsedSeconds}
          history={bpmHistory}
        />
      </div>

      <RecentActivity session={latestSession} />
    </div>
  );
}
