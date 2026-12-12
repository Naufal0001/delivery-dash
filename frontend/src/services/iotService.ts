import type {
  ControlCommandLog,
  ControlSetting,
  ControlStatusResponse,
  DataSourceFilter,
  ImportResultResponse,
  IotOverview,
  PeriodDays,
  ReportSummaryResponse,
  SensorDetailResponse,
  SensorType,
} from "../types";
import { apiDownload, apiFetch, apiUpload } from "./apiClient";

function buildQuery(
  params: Record<string, string | number | null | undefined>,
): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== null && v !== undefined && v !== "") {
      qs.set(k, String(v));
    }
  }
  const str = qs.toString();
  return str ? `?${str}` : "";
}

export function fetchIotOverviewApi(
  userId?: number | null,
): Promise<IotOverview> {
  return apiFetch<IotOverview>(`/iot/overview${buildQuery({ userId })}`);
}

export function fetchSensorDetailApi(
  sensorType: SensorType,
  days: PeriodDays,
  source: DataSourceFilter,
  userId?: number | null,
  recordLimit?: number,
  recordOffset?: number,
): Promise<SensorDetailResponse> {
  return apiFetch<SensorDetailResponse>(
    `/iot/sensors/${sensorType}${buildQuery({ days, source, userId, recordLimit, recordOffset })}`,
  );
}

export function fetchReportSummaryApi(
  sensor: string,
  days: PeriodDays,
  source: DataSourceFilter,
  userId?: number | null,
): Promise<ReportSummaryResponse> {
  return apiFetch<ReportSummaryResponse>(
    `/iot/report${buildQuery({ sensor, days, source, userId })}`,
  );
}

export function exportIotDataApi(
  sensor: string,
  days: PeriodDays,
  source: DataSourceFilter,
  format: "xlsx" | "csv",
  userId?: number | null,
): Promise<void> {
  const fallback = `deliverydash-iot-${sensor}-${days}d.${format}`;
  return apiDownload(
    `/iot/data/export${buildQuery({ sensor, days, source, format, userId })}`,
    fallback,
  );
}

export function downloadImportTemplateApi(): Promise<void> {
  return apiDownload(
    "/iot/data/template",
    "template-import-sensor-deliverydash.xlsx",
  );
}

export function importExcelApi(file: File): Promise<ImportResultResponse> {
  const formData = new FormData();
  formData.append("file", file);
  return apiUpload<ImportResultResponse>("/iot/data/import", formData);
}

export function fetchControlStatusApi(): Promise<ControlStatusResponse> {
  return apiFetch<ControlStatusResponse>("/iot/control/status");
}

export function updateControlSettingsApi(payload: {
  automationMode: "AUTO" | "MANUAL";
  bpmThreshold: number;
  useUserMaxHr: boolean;
  autoOffBelowThreshold: boolean;
  maxWeightKg: number;
}): Promise<ControlSetting> {
  return apiFetch<ControlSetting>("/iot/control/settings", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function sendBuzzerCommandApi(
  command: "ON" | "OFF",
  reason?: string,
): Promise<ControlCommandLog> {
  return apiFetch<ControlCommandLog>("/iot/control/buzzer", {
    method: "POST",
    body: JSON.stringify({ command, reason: reason?.trim() || undefined }),
  });
}
