import type {
  AdminOverview,
  AdminUserPayload,
  ServerProfile,
  SessionSummary,
  SystemLogEntry,
} from "../types";
import { apiFetch } from "./apiClient";

export function fetchAdminOverviewApi(): Promise<AdminOverview> {
  return apiFetch<AdminOverview>("/admin/overview");
}

export function fetchAdminUsersApi(): Promise<ServerProfile[]> {
  return apiFetch<ServerProfile[]>("/admin/users");
}

export function setUserActiveApi(
  userId: number,
  isActive: boolean,
): Promise<ServerProfile> {
  return apiFetch<ServerProfile>(`/admin/users/${userId}/active`, {
    method: "PUT",
    body: JSON.stringify({ isActive }),
  });
}

export function createAdminUserApi(
  payload: AdminUserPayload,
): Promise<ServerProfile> {
  return apiFetch<ServerProfile>("/admin/users", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateAdminUserApi(
  userId: number,
  payload: AdminUserPayload,
): Promise<ServerProfile> {
  return apiFetch<ServerProfile>(`/admin/users/${userId}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function deleteAdminUserApi(userId: number): Promise<void> {
  return apiFetch<void>(`/admin/users/${userId}`, { method: "DELETE" });
}

export function fetchAdminSessionsApi(limit = 50): Promise<SessionSummary[]> {
  return apiFetch<SessionSummary[]>(`/admin/sessions?limit=${limit}`);
}

export function forceStopSessionApi(
  sessionId: number,
): Promise<SessionSummary> {
  return apiFetch<SessionSummary>(`/admin/sessions/${sessionId}/stop`, {
    method: "POST",
  });
}

export function fetchSystemLogsApi(limit = 50): Promise<SystemLogEntry[]> {
  return apiFetch<SystemLogEntry[]>(`/admin/system-logs?limit=${limit}`);
}
