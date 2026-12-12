import type { ChartData, SessionSummary } from "../types";
import { apiFetch } from "./apiClient";

export type LiveTelemetry = {
  totalPoints: number;
  caloriesKcal: number | null;
  caloriesPerMinute?: number | null;
  elapsedSec?: number | null;
  avgBpm?: number | null;
  avgRpm?: number | null;
  bpm: number | null;
  rpm: number | null;
  weightKg?: number | null;
  recordedAt: string | null;
};

export type StartSessionResult = {
  sessionId: number;
  status: string;
  startTime: string;
  resumed: boolean;
};

/** User diambil dari token di server, tidak perlu (dan tidak bisa) mengirim userId. */
export function startWorkoutSessionApi(): Promise<StartSessionResult> {
  return apiFetch<StartSessionResult>("/sessions/start", { method: "POST" });
}

export function stopWorkoutSessionApi(
  sessionId: number,
): Promise<SessionSummary> {
  return apiFetch<SessionSummary>(`/sessions/${sessionId}/stop`, {
    method: "POST",
  });
}

export function fetchActiveSessionApi(): Promise<{
  active: boolean;
  session: SessionSummary | null;
}> {
  return apiFetch("/sessions/active");
}

export function fetchHistoryApi(limit = 50): Promise<SessionSummary[]> {
  return apiFetch<SessionSummary[]>(`/sessions/history?limit=${limit}`);
}

export function fetchLatestTelemetryApi(
  sessionId: number,
): Promise<LiveTelemetry> {
  return apiFetch<LiveTelemetry>(`/sessions/${sessionId}/latest`);
}

export function fetchSessionChartApi(sessionId: number): Promise<ChartData> {
  return apiFetch<ChartData>(`/sessions/${sessionId}/chart`);
}
