export type IconName =
  | 'activity'
  | 'alert'
  | 'bell'
  | 'bike'
  | 'calculator'
  | 'calendar'
  | 'chevron'
  | 'close'
  | 'control'
  | 'dashboard'
  | 'distance'
  | 'download'
  | 'flame'
  | 'heart'
  | 'history'
  | 'logout'
  | 'menu'
  | 'pdf'
  | 'profile'
  | 'report'
  | 'rfid'
  | 'score'
  | 'shield'
  | 'sliders'
  | 'time'
  | 'upload'
  | 'weight'

export type UserRole = 'USER' | 'ADMIN'

export type NavigationItem = {
  label: string
  path: string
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

/** Kode pairing sekali pakai untuk menghubungkan website ke game Unity. */
export type PairingCode = {
  code: string
  expiresAt: string
  ttlSeconds: number
}

/** Status kode pairing saat web melakukan polling. */
export type PairingStatus = {
  status: 'PENDING' | 'CLAIMED' | 'EXPIRED'
  sessionId: number | null
  expiresAt: string
}

/** Listener tap RFID untuk menghubungkan web ke game. */
export type GameRfidListen = {
  listenId: string
  expiresAt: string
  ttlSeconds: number
}

/** Status listener tap RFID saat web melakukan polling. */
export type GameRfidStatus = {
  status: 'PENDING' | 'CONNECTED' | 'WRONG_CARD' | 'EXPIRED'
  sessionId: number | null
  message: string | null
  expiresAt: string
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
  weightKg: number | null
  avgBpm: number | null
  maxBpm: number | null
  avgRpm: number | null
  maxRpm: number | null
  avgWeightKg: number | null
  maxWeightKg: number | null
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
  controlTopic?: string
  controlAckTopic?: string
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

// ===== IoT Control Room Types =====

export type SensorType = 'bpm' | 'rpm' | 'weight'
export type PeriodDays = 1 | 3 | 7 | 14 | 30
export type DataSourceFilter = 'ALL' | 'LIVE' | 'IMPORT'

export type SparklinePoint = {
  label: string
  value: number
  source: string
}

export type OverviewSensorPanel = {
  sensorType: SensorType
  label: string
  unit: string
  latestValue: number | null
  status: 'NORMAL' | 'WARNING' | 'CRITICAL' | 'IDLE' | 'NO_DATA'
  threshold: number | null
  recordedAt: string | null
  deviceId: string
  dataSource: string | null
  sparkline: SparklinePoint[]
}

export type IotAlert = {
  id: string
  severity: 'CRITICAL' | 'WARNING' | 'INFO'
  title: string
  message: string
  timestamp: string
}

export type ControlCommandLog = {
  commandId: number
  deviceId: string
  actuator: string
  command: 'ON' | 'OFF'
  mode: 'MANUAL' | 'AUTO'
  triggerSource: string
  reason: string
  status: 'PENDING' | 'SENT' | 'EXECUTED' | 'FAILED'
  ackPayload: string | null
  createdAt: string
  executedAt: string | null
}

export type ControlSetting = {
  id: number
  automationMode: 'AUTO' | 'MANUAL'
  buzzerState: 'ON' | 'OFF'
  bpmThreshold: number
  useUserMaxHr: boolean
  autoOffBelowThreshold: boolean
  maxWeightKg: number
  updatedAt: string
  updatedBy: string | null
}

export type ControlSummary = {
  automationMode: 'AUTO' | 'MANUAL'
  buzzerState: 'ON' | 'OFF'
  bpmThreshold: number
  effectiveBpmThreshold: number
  useUserMaxHr: boolean
  autoOffBelowThreshold: boolean
  maxWeightKg: number
  updatedAt: string
  lastCommand: ControlCommandLog | null
}

export type RecentTelemetryRow = {
  logId: number
  recordedAt: string
  deviceId: string
  userName: string
  bpm: number | null
  rpm: number | null
  weightKg: number | null
  dataSource: 'LIVE' | 'IMPORT' | string
  isValid: boolean
}

export type IotOverview = {
  projectName: string
  scopeLabel: string
  mqtt: MqttStatus
  activeSession: SessionSummary | null
  sensors: OverviewSensorPanel[]
  controlSummary: ControlSummary
  dataSummary: {
    recentSampleCount: number
    liveCount: number
    importCount: number
    lastUpdatedAt: string | null
  }
  alerts: IotAlert[]
  recentReadings: RecentTelemetryRow[]
}

export type SensorStats = {
  average: number | null
  min: number | null
  max: number | null
  count: number
  liveCount: number
  importCount: number
  lastUpdatedAt: string | null
}

export type PeriodCoverage = {
  requestedDays: number
  availableDays: number
  earliestRecordAt: string | null
  isPartial: boolean
  notice: string | null
}

export type SensorDetailResponse = {
  sensorType: SensorType
  label: string
  unit: string
  scopeLabel: string
  days: number
  sourceFilter: DataSourceFilter
  latestValue: number | null
  latestDeviceId: string
  latestSource: string | null
  lastUpdatedAt: string | null
  status: string
  threshold: number | null
  stats: SensorStats
  coverage: PeriodCoverage
  series: Array<{
    timestamp: string
    label: string
    value: number
    source: string
    deviceId: string
  }>
  dailyBuckets: Array<{
    date: string
    avg: number
    min: number
    max: number
    count: number
  }>
  distribution: Array<{
    label: string
    value: number
  }>
  records: Array<{
    logId: number
    recordedAt: string
    deviceId: string
    sensorType: SensorType
    value: number
    unit: string
    dataSource: string
    isValid: boolean
    userName: string
  }>
}

export type ReportSummaryResponse = {
  isAdminView: boolean
  scopeLabel: string
  sensor: string
  days: number
  sourceFilter: DataSourceFilter
  generatedAt: string
  totalRows: number
  liveCount: number
  importCount: number
  coverage: PeriodCoverage
  sensorSummaries: Array<{
    sensorType: SensorType
    label: string
    unit: string
    stats: SensorStats
  }>
  dailyTrend: Array<{
    date: string
    avgBpm: number | null
    avgRpm: number | null
    avgWeight: number | null
    count: number
  }>
  records: RecentTelemetryRow[]
}

export type ImportResultResponse = {
  totalRows: number
  importedCount: number
  duplicateCount: number
  errorCount: number
  errors: Array<{
    rowNumber: number
    reason: string
  }>
}

export type ControlStatusResponse = {
  setting: ControlSetting
  effectiveBpmThreshold: number
  activeSession: SessionSummary | null
  activeUserMaxHr: number | null
  mqtt: MqttStatus
  history: ControlCommandLog[]
}
