import { useEffect, useState } from "react"
import { apiFetch } from "../services/apiClient"
import type { SensorPreview } from "../services/sessionService"
import type { SensorType } from "../types"
import { useLanguage } from "../i18n/LanguageContext"

type Sample = { at: string; value: number }
type Monitor = {
  snapshot: SensorPreview & {
    bpmAt: string | null
    rpmAt: string | null
    weightAt: string | null
    sessionId: number | null
    openedAt: string | null
  }
  rpmThreshold: number
  bpmThreshold: number
  maxWeightKg: number
}

type State = {
  scope: string
  status: SensorPreview["status"]
  active: boolean
  samples: Record<SensorType, Sample[]>
  thresholds: Partial<Record<SensorType, number>>
}

const empty: State = {
  scope: "",
  status: "waiting",
  active: false,
  samples: { bpm: [], rpm: [], weight: [] },
  thresholds: {},
}

function update(previous: State, data: Monitor): State {
  const s = data.snapshot
  const scope = JSON.stringify([s.sessionId, s.openedAt])
  const samples = scope === previous.scope ? previous.samples : empty.samples
  function append(
    type: SensorType,
    value: number | null | undefined,
    at: string | null,
  ) {
    if (value == null || !at) return []
    const points = samples[type]
    if (points.at(-1)?.at === at) return points
    return [...points.slice(-29), { at, value }]
  }
  return {
    scope,
    status: s.status,
    active: s.sessionId != null,
    thresholds: { bpm: data.bpmThreshold, rpm: data.rpmThreshold, weight: data.maxWeightKg },
    samples: {
      bpm: append("bpm", s.bpm, s.bpmAt),
      rpm: append("rpm", s.rpm, s.rpmAt),
      weight: append("weight", s.weightKg, s.weightAt),
    },
  }
}

export function useSensorMonitor(enabled = true) {
  const { t } = useLanguage()
  const [state, setState] = useState(empty)
  useEffect(() => {
    if (!enabled) {
      setState(empty)
      return
    }
    let cancelled = false
    let timer: number
    async function poll() {
      if (document.hidden) {
        setState(empty)
      } else {
        try {
          const data = await apiFetch<Monitor>("/sessions/monitor", {
            cache: "no-store",
            signal: AbortSignal.timeout(5000),
          })
          if (!cancelled) setState((previous) => update(previous, data))
        } catch {
          if (!cancelled) setState({ ...empty, status: "offline" })
        }
      }
      if (!cancelled) timer = window.setTimeout(poll, 2000)
    }
    void poll()
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [enabled])

  const message =
    state.status === "busy"
      ? t("Sepeda sedang digunakan", "Bike in use")
      : state.status === "offline"
        ? t("Sensor terputus", "Sensor offline")
        : t("Menunggu data sensor", "Waiting for sensor data")
  const label = state.active
    ? t("Sesi aktif", "Active session")
    : "Live Preview"
  return { ...state, message, label }
}

export type SensorMonitor = ReturnType<typeof useSensorMonitor>
