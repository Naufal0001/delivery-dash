export type IconName =
  | 'activity'
  | 'bike'
  | 'calculator'
  | 'calendar'
  | 'chevron'
  | 'close'
  | 'dashboard'
  | 'distance'
  | 'flame'
  | 'heart'
  | 'history'
  | 'logout'
  | 'menu'
  | 'profile'
  | 'rfid'
  | 'score'
  | 'time'
  | 'weight'

export type UserRole = 'USER' | 'ADMIN'

export type NavigationItem = {
  label: string
  icon: IconName
}

/** Hasil login dari backend (disimpan di localStorage beserta token). */
export type AuthUser = {
  id: number
  name: string
  email: string
  role: UserRole
  token: string
  weightKg?: number | null
  heightCm?: number | null
  birthDate?: string | null
  gender?: string | null
}

/** Scan RFID terbaru untuk halaman login (tanpa UID). */
export type RfidScan = {
  scanId: number
  scannedAt: string
}

/** Scan RFID terbaru untuk admin (dengan UID lengkap). */
export type RfidScanWithUid = RfidScan & {
  rfidUid: string
  claimed: boolean
}

/** Profil di form (string agar mudah diikat ke input). Disimpan ke server, kecuali foto. */
export type UserProfile = {
  name: string
  email: string
  accountType: UserRole
  photo: string
  birthDate: string
  gender: string
  weight: string
  height: string
}

/** Profil dari GET /api/users/me */
export type ServerProfile = {
  id: number
  name: string
  email: string
  hasRfid: boolean
  rfidUid: string | null
  birthDate: string | null
  gender: string | null
  weightKg: number | null
  heightCm: number | null
  maxHr: number | null
  isActive: boolean
  createdAt: string
}

export type SessionStatus = 'active' | 'completed' | 'abandoned'

/** Ringkasan sesi dari backend (riwayat, sesi aktif, admin). */
export type SessionSummary = {
  sessionId: number
  userId: number
  userName: string
  status: SessionStatus
  startTime: string
  endTime: string | null
  durationSec: number | null
  distanceM: number | null
  avgBpm: number | null
  maxBpm: number | null
  avgRpm: number | null
  maxRpm: number | null
  caloriesKcal: number | null
  totalScore: number | null
}

export type ChartData = {
  labels: string[]
  bpmData: Array<number | null>
  rpmData: Array<number | null>
}

export type SystemLogEntry = {
  logId: number
  timestamp: string
  errorType: string
  message: string
}

export type MqttStatus = {
  enabled: boolean
  broker: string
  mqttConnected: boolean
  masterStatus: string
  messageCount: number
  lastMessageAt: string | null
  savedToDb: number
  lastSaveResult: string
  subscribedRfidTopic?: string | null
  rfidScanCount?: number
  lastRfidUid?: string | null
  lastRfidAt?: string | null
}

export type AdminOverview = {
  totalUsers: number
  totalSessions: number
  completedSessions: number
  abandonedSessions: number
  activeSession: SessionSummary | null
  mqtt: MqttStatus
}
