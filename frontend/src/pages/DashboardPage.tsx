import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { GameConnectCard } from '../components/GameConnectCard'
import { Icon } from '../components/Icon'
import { RecentActivity } from '../components/RecentActivity'
import { SessionCard } from '../components/SessionCard'
import { StatCard } from '../components/StatCard'
import { fetchLatestTelemetryApi, type LiveTelemetry } from '../services/sessionService'
import type { IconName, SessionSummary, UserProfile } from '../types'
import { formatNumber, formatStopwatch, rpmToKmh } from '../utils/formatters'

const POLL_INTERVAL_MS = 2000

export function DashboardPage({
  profile,
  latestSession,
  activeSessionId,
  workoutStartedAt,
  busy,
  onToggleWorkout,
  onGameConnected,
}: {
  profile: UserProfile
  latestSession: SessionSummary | null
  activeSessionId: number | null
  workoutStartedAt: number | null
  busy: boolean
  onToggleWorkout: () => void
  onGameConnected?: () => void
}) {
  const sessionActive = workoutStartedAt !== null && activeSessionId !== null
  const [now, setNow] = useState(() => Date.now())
  const [liveData, setLiveData] = useState<LiveTelemetry | null>(null)

  // Stopwatch: selalu dihitung dari startTime server, jadi tetap benar setelah refresh
  useEffect(() => {
    if (!sessionActive) return
    setNow(Date.now())
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [sessionActive])

  // Tarik data BPM & RPM terbaru setiap 2 detik saat sesi aktif
  useEffect(() => {
    if (!sessionActive || !activeSessionId) {
      setLiveData(null)
      return
    }
    let cancelled = false
    const poll = async () => {
      try {
        const data = await fetchLatestTelemetryApi(activeSessionId)
        if (!cancelled) setLiveData(data)
      } catch {
        // Abaikan error sementara saat polling
      }
    }
    void poll()
    const interval = window.setInterval(poll, POLL_INTERVAL_MS)
    return () => {
      cancelled = true
      window.clearInterval(interval)
    }
  }, [sessionActive, activeSessionId])

  const elapsedSeconds = sessionActive
    ? Math.max(0, Math.floor((now - (workoutStartedAt ?? now)) / 1000))
    : (latestSession?.durationSec ?? 0)

  const hasRpm = sessionActive && liveData?.rpm !== null && liveData?.rpm !== undefined
  const hasBpm = sessionActive && liveData?.bpm !== null && liveData?.bpm !== undefined
  const hasWeight = sessionActive && liveData?.weightKg !== null && liveData?.weightKg !== undefined
  const liveCalories = sessionActive
    ? liveData?.caloriesKcal ?? null
    : latestSession?.caloriesKcal ?? null

  const statistics: Array<{
    label: string
    value: string
    unit: string
    icon: IconName
    detail: string
  }> = [
    {
      label: 'Weight',
      value: hasWeight ? formatNumber(liveData!.weightKg) : (profile.weight || '--'),
      unit: 'kg',
      icon: 'weight',
      detail: hasWeight
        ? 'Live from sensor'
        : profile.weight
          ? 'From your profile'
          : 'Add weight in profile',
    },
    {
      label: 'Speed',
      value: hasRpm ? rpmToKmh(liveData!.rpm!).toFixed(1) : '--',
      unit: 'km/h',
      icon: 'distance',
      detail: hasRpm ? `${liveData!.rpm} RPM live` : 'Waiting for IoT data',
    },
    {
      label: 'Time',
      value: formatStopwatch(elapsedSeconds),
      unit: '',
      icon: 'time',
      detail: sessionActive
        ? `Session #${activeSessionId}`
        : latestSession
          ? 'Last session duration'
          : 'Starts with your workout',
    },
    {
      label: 'Heart Rate',
      value: hasBpm ? String(liveData!.bpm) : '--',
      unit: 'BPM',
      icon: 'heart',
      detail: hasBpm ? 'Live from sensor' : 'Waiting for IoT data',
    },
    {
      label: 'Calories Burned',
      value: liveCalories !== null && liveCalories !== undefined ? formatNumber(liveCalories) : '--',
      unit: 'kcal',
      icon: 'flame',
      detail: sessionActive
        ? hasBpm || hasRpm
          ? 'Live estimate from session data'
          : 'Waiting for IoT data'
        : latestSession
          ? 'Last completed session'
          : 'No workout data',
    },
  ]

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
              : 'IoT values appear when available'}
          </span>
        </div>
        <div className="stats-grid">
          {statistics.map((stat) => (
            <StatCard {...stat} key={stat.label} />
          ))}
        </div>
        <button
          className={`workout-session-button ${sessionActive ? 'workout-session-button--stop' : ''}`}
          disabled={busy}
          onClick={onToggleWorkout}
          type="button"
        >
          {busy ? <span className="button-spinner" /> : <Icon name={sessionActive ? 'close' : 'bike'} size={19} />}
          <span>{busy ? 'Memproses…' : sessionActive ? 'Stop Session' : 'Start Workout'}</span>
        </button>
      </section>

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

      <GameConnectCard onConnected={onGameConnected} />

      <RecentActivity session={latestSession} />
    </div>
  )
}
