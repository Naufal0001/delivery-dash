import type { ChartData, SessionSummary } from "../types";
import { apiFetch } from "./apiClient";
import { fetchProfileApi } from "./userService";

export type LiveTelemetry = {
  speedKmh: number | null;
  distanceM: number;
  totalPoints: number;
  caloriesKcal: number | null;
  calorieWeightKg?: number | null;
  calorieMethod?:
    | "KEYTEL"
    | "PAUSED"
    | "UNAVAILABLE"
    | "NO_PROFILE"
    | "NO_BPM"
    | "INVALID_BPM"
    | "UNAVAILABLE_RATE";
  caloriesPerMinute?: number | null;
  elapsedSec?: number | null;
  avgBpm?: number | null;
  avgRpm?: number | null;
  bpm: number | null;
  rpm: number | null;
  weightKg?: number | null;
  recordedAt: string | null;
};

export function estimateRideApi(targetKcal: number, bpm: number) {
  const query = new URLSearchParams({ targetKcal: String(targetKcal), bpm: String(bpm) });
  return apiFetch<{ method: string; durationSec: number | null }>("/sessions/calorie-estimate?" + query, {
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
}

export type SensorPreview = Pick<LiveTelemetry, "bpm" | "rpm" | "weightKg" | "speedKmh"> & {
  status: "ready" | "waiting" | "offline" | "busy";
};

export function fetchPreviewApi(): Promise<SensorPreview> {
  return apiFetch("/sessions/preview", {
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
}

export type StartSessionResult = {
  weightKg?: number | null;
  sessionId: number;
  startTime: string;
  resumed: boolean;
};

export async function startWorkoutSessionApi(): Promise<StartSessionResult> {
  // Ambil ulang jika admin baru saja mengganti atau melepas kartu.
  const { rfidUid } = await fetchProfileApi();
  if (!rfidUid?.trim()) {
    throw new Error("Akun Anda belum terhubung dengan kartu RFID. Hubungi admin untuk mendaftarkan kartu.");
  }
  return apiFetch<StartSessionResult>("/game/auth", {
    method: "POST",
    body: JSON.stringify({ rfidUid }),
  });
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
  return apiFetch<LiveTelemetry>(`/sessions/${sessionId}/latest`, {
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
}

export function fetchSessionChartApi(sessionId: number): Promise<ChartData> {
  return apiFetch<ChartData>(`/sessions/${sessionId}/chart`);
}
