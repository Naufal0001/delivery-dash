export const ESTIMATED_CALORIES_PER_MINUTE_PER_KMH = 0.4;

/** Keliling roda (m), sama dengan session.wheel-circumference-m di backend. */
export const WHEEL_CIRCUMFERENCE_M = 2.1;

export function rpmToKmh(rpm: number): number {
  return (rpm * WHEEL_CIRCUMFERENCE_M * 60) / 1000;
}

export function formatNumber(
  value: number | null | undefined,
  unit = "",
  digits = 1,
): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "--";
  const text = Number.isInteger(value) ? String(value) : value.toFixed(digits);
  return unit ? `${text} ${unit}` : text;
}

export function formatDistance(meters: number | null | undefined): string {
  if (meters === null || meters === undefined) return "--";
  return meters >= 1000
    ? `${(meters / 1000).toFixed(2)} km`
    : `${Math.round(meters)} m`;
}

export const STATUS_LABEL: Record<string, string> = {
  active: "Berjalan",
  completed: "Selesai",
  abandoned: "Ditutup otomatis",
};

export function formatClock(value: string | null | undefined): string {
  if (!value) return "--";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "--";
  return new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(date);
}

export function formatSessionDate(value: string | null | undefined): string {
  if (!value) return "--";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "--";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function formatStopwatch(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
}

export function formatRideTime(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return [
    hours > 0 ? `${hours} hr` : "",
    minutes > 0 ? `${minutes} min` : "",
    seconds > 0 ? `${seconds} sec` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

export function calculateAge(birthDate: string): string {
  if (!birthDate) return "-";
  const birth = new Date(`${birthDate}T00:00:00`);
  if (Number.isNaN(birth.getTime())) return "-";
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const birthdayPending =
    today.getMonth() < birth.getMonth() ||
    (today.getMonth() === birth.getMonth() &&
      today.getDate() < birth.getDate());
  if (birthdayPending) age -= 1;
  return age >= 0 ? String(age) : "-";
}
