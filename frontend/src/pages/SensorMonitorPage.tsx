import { useEffect, useState } from "react"
import { SensorMonitorView } from "../components/SensorMonitorView"
import { useSensorMonitor } from "../hooks/useSensorMonitor"
import { fetchSensorDetailApi } from "../services/iotService"
import type { PeriodDays, SensorDetailResponse, SensorType } from "../types"

const PAGE_SIZE = 25

export function SensorMonitorPage({ sensorType }: { sensorType: SensorType }) {
  const [mode, setMode] = useState<"realtime" | "historic">("realtime")
  const [days, setDays] = useState<PeriodDays>(7)
  const [page, setPage] = useState(0)
  const [detail, setDetail] = useState<SensorDetailResponse | null>(null)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  const monitor = useSensorMonitor(mode === "realtime")

  useEffect(() => {
    setDetail(null)
    setError("")
    if (mode !== "historic") return
    let cancelled = false
    setLoading(true)
    fetchSensorDetailApi(
      sensorType,
      days,
      "ALL",
      null,
      PAGE_SIZE,
      page * PAGE_SIZE,
    )
      .then((data) => {
        if (!cancelled) setDetail(data)
      })
      .catch((err) => {
        if (!cancelled) setError(err.message)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [mode, sensorType, days, page])

  const total = detail?.recordTotal ?? detail?.records.length ?? 0
  return (
    <SensorMonitorView
      sensorType={sensorType}
      monitor={monitor}
      mode={mode}
      onModeChange={setMode}
      days={days}
      onDaysChange={(next) => {
        setPage(0)
        setDays(next)
      }}
      detail={mode === "historic" ? detail : null}
      error={mode === "historic" ? error : ""}
      loading={loading}
      onPageChange={setPage}
      page={page}
      pageStart={total ? page * PAGE_SIZE + 1 : 0}
      pageEnd={Math.min(
        total,
        page * PAGE_SIZE + (detail?.records.length ?? 0),
      )}
      totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))}
      totalRecords={total}
    />
  )
}
