import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Icon } from "../components/Icon";
import { PeriodFilterBar } from "../components/PeriodFilterBar";
import {
  SensorTrendStats,
  type TrendPoint,
} from "../components/SensorTrendStats";
import { StatCard } from "../components/StatCard";
import { DailyBarChart } from "../components/charts/DailyBarChart";
import {
  LiveScrollingChart,
  type LiveChartPoint,
} from "../components/charts/LiveScrollingChart";
import { TrendLineChart } from "../components/charts/TrendLineChart";
import { ZoneDonutChart } from "../components/charts/ZoneDonutChart";
import { fetchAdminUsersApi } from "../services/adminService";
import { fetchSensorDetailApi } from "../services/iotService";
import type {
  DataSourceFilter,
  PeriodDays,
  SensorDetailResponse,
  SensorType,
  ServerProfile,
  UserRole,
} from "../types";
import {
  formatClock,
  formatNumber,
  formatSessionDate,
} from "../utils/formatters";

const SENSOR_META: Record<
  SensorType,
  {
    color: string;
    icon: "heart" | "activity" | "weight";
    thresholdLabel: string;
  }
> = {
  bpm: { color: "#b42318", icon: "heart", thresholdLabel: "Ambang Aman BPM" },
  rpm: { color: "#30390d", icon: "activity", thresholdLabel: "Referensi RPM" },
  weight: {
    color: "#2f6fed",
    icon: "weight",
    thresholdLabel: "Batas Beban Maks",
  },
};

const STATUS_META: Record<string, { label: string; cls: string }> = {
  NORMAL: { label: "Normal", cls: "cr-pill--ok" },
  IDLE: { label: "Standby", cls: "cr-pill--neutral" },
  WARNING: { label: "Waspada", cls: "cr-pill--warn" },
  CRITICAL: { label: "Melebihi batas", cls: "cr-pill--danger" },
  NO_DATA: { label: "Belum ada data", cls: "cr-pill--neutral" },
};

const PAGE_SIZE = 25;
const REALTIME_RECORDS = 120;
const REALTIME_POLL_MS = 2000;

type SensorMode = "realtime" | "historic";

function SensorRecordsTable({
  records,
  emptyText,
}: {
  records: SensorDetailResponse["records"];
  emptyText: string;
}) {
  return (
    <div className="admin-table-wrap">
      <table className="admin-table">
        <thead>
          <tr>
            <th>Waktu Pencatatan</th>
            <th>Device ID</th>
            <th>Pengguna</th>
            <th>Nilai</th>
            <th>Satuan</th>
            <th>Status</th>
            <th>Sumber</th>
          </tr>
        </thead>
        <tbody>
          {records.length === 0 && (
            <tr>
              <td colSpan={7}>{emptyText}</td>
            </tr>
          )}
          {records.map((r) => (
            <tr key={r.logId}>
              <td>{formatSessionDate(r.recordedAt)}</td>
              <td>
                <code>{r.deviceId}</code>
              </td>
              <td>{r.userName}</td>
              <td>
                <strong>{formatNumber(r.value)}</strong>
              </td>
              <td>{r.unit}</td>
              <td>
                <span
                  className={`status-pill status-pill--${r.isValid ? "completed" : "abandoned"}`}
                >
                  {r.isValid ? "Valid" : "Invalid"}
                </span>
              </td>
              <td>
                <span
                  className={`source-badge source-badge--${r.dataSource.toLowerCase()}`}
                >
                  {r.dataSource}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function SensorMonitorPage({
  sensorType,
  role,
}: {
  sensorType: SensorType;
  role: UserRole;
}) {
  const isAdmin = role === "ADMIN";
  const [mode, setMode] = useState<SensorMode>("realtime");
  const [days, setDays] = useState<PeriodDays>(7);
  const [source, setSource] = useState<DataSourceFilter>("ALL");
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [users, setUsers] = useState<ServerProfile[]>([]);
  const [detail, setDetail] = useState<SensorDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(0);

  const loadRealtime = useCallback(async () => {
    try {
      const res = await fetchSensorDetailApi(
        sensorType,
        1,
        source,
        isAdmin ? selectedUserId : null,
        REALTIME_RECORDS,
        0,
      );
      setDetail(res);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat data sensor");
    } finally {
      setLoading(false);
    }
  }, [sensorType, source, isAdmin, selectedUserId]);

  const loadHistoric = useCallback(async () => {
    try {
      const res = await fetchSensorDetailApi(
        sensorType,
        days,
        source,
        isAdmin ? selectedUserId : null,
        PAGE_SIZE,
        page * PAGE_SIZE,
      );
      setDetail(res);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat data sensor");
    } finally {
      setLoading(false);
    }
  }, [sensorType, days, source, isAdmin, selectedUserId, page]);

  useEffect(() => {
    if (!isAdmin) return;
    fetchAdminUsersApi()
      .then(setUsers)
      .catch(() => {});
  }, [isAdmin]);

  // Realtime: polling cepat supaya grafik benar-benar terus bergerak.
  useEffect(() => {
    if (mode !== "realtime") return;
    setLoading(true);
    void loadRealtime();
    const timer = window.setInterval(loadRealtime, REALTIME_POLL_MS);
    return () => window.clearInterval(timer);
  }, [mode, loadRealtime]);

  // Historis: fetch sekali per perubahan filter/halaman.
  useEffect(() => {
    if (mode !== "historic") return;
    setLoading(true);
    void loadHistoric();
  }, [mode, loadHistoric]);

  useEffect(() => {
    setPage(0);
  }, [sensorType, days, source, selectedUserId]);

  const meta = SENSOR_META[sensorType];
  const stats = detail?.stats;
  const status =
    STATUS_META[detail?.status ?? "NO_DATA"] ?? STATUS_META.NO_DATA;
  const records = detail?.records ?? [];
  const chronological = [...records].reverse();
  const livePoints: LiveChartPoint[] = chronological.map((r) => ({
    label: formatClock(r.recordedAt),
    value: r.value,
  }));
  const trendPoints: TrendPoint[] = chronological.map((r) => ({
    label: formatClock(r.recordedAt),
    value: r.value,
    at: new Date(r.recordedAt).getTime(),
  }));

  const totalRecords = detail?.recordTotal ?? records.length;
  const totalPages = Math.max(1, Math.ceil(totalRecords / PAGE_SIZE));
  const pageStart = totalRecords === 0 ? 0 : page * PAGE_SIZE + 1;
  const pageEnd = Math.min(totalRecords, page * PAGE_SIZE + records.length);

  return (
    <div className="cr-page">
      <div className="subpage-nav-bar">
        <div className="subpage-nav-links">
          <Link className="ghost-button" to="/dashboard">
            {isAdmin ? "← Control Room" : "← Dashboard"}
          </Link>
          <Link
            className={`auth-tab ${sensorType === "bpm" ? "auth-tab--active" : ""}`}
            to="/sensor/bpm"
          >
            Sensor BPM
          </Link>
          <Link
            className={`auth-tab ${sensorType === "rpm" ? "auth-tab--active" : ""}`}
            to="/sensor/rpm"
          >
            Sensor RPM
          </Link>
          <Link
            className={`auth-tab ${sensorType === "weight" ? "auth-tab--active" : ""}`}
            to="/sensor/weight"
          >
            Sensor Weight
          </Link>
        </div>
        <span className="subtle-chip">{detail?.scopeLabel ?? "-"}</span>
      </div>

      <section className="panel">
        <div className="panel__header">
          <div className="cr-tile__title">
            <span className="cr-tile__icon">
              <Icon name={meta.icon} size={22} />
            </span>
            <div>
              <p className="section-kicker">Sub-Dashboard Monitoring Sensor</p>
              <h2>{detail?.label ?? `Sensor ${sensorType.toUpperCase()}`}</h2>
            </div>
          </div>
          <div className="panel__actions">
            <span className={`cr-pill ${status.cls}`}>{status.label}</span>
            <button
              className="ghost-button"
              onClick={() =>
                void (mode === "realtime" ? loadRealtime() : loadHistoric())
              }
              type="button"
            >
              Refresh
            </button>
          </div>
        </div>

        <div
          className="sensor-mode-tabs"
          role="tablist"
          aria-label="Mode tampilan sensor"
        >
          <button
            aria-selected={mode === "realtime"}
            className={`sensor-mode-tab ${mode === "realtime" ? "sensor-mode-tab--active" : ""}`}
            onClick={() => setMode("realtime")}
            role="tab"
            type="button"
          >
            <span className="live-dot" />
            Realtime
          </button>
          <button
            aria-selected={mode === "historic"}
            className={`sensor-mode-tab ${mode === "historic" ? "sensor-mode-tab--active" : ""}`}
            onClick={() => setMode("historic")}
            role="tab"
            type="button"
          >
            Historis
          </button>
        </div>

        {mode === "realtime" ? (
          <div className="period-filter-bar">
            <span className="sensor-realtime-note">
              <span className="live-dot" />
              Data mentah diperbarui otomatis setiap {REALTIME_POLL_MS /
                1000}{" "}
              detik
            </span>
            <div className="period-controls-right">
              <label className="inline-select">
                <span>Sumber</span>
                <select
                  value={source}
                  onChange={(e) =>
                    setSource(e.target.value as DataSourceFilter)
                  }
                >
                  <option value="ALL">Semua (Live &amp; Import)</option>
                  <option value="LIVE">Live Sensor</option>
                  <option value="IMPORT">Hasil Import</option>
                </select>
              </label>
              {isAdmin && (
                <label className="inline-select">
                  <span>Pengguna</span>
                  <select
                    value={selectedUserId ?? ""}
                    onChange={(e) =>
                      setSelectedUserId(
                        e.target.value ? Number(e.target.value) : null,
                      )
                    }
                  >
                    <option value="">Semua Pengguna</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          </div>
        ) : (
          <PeriodFilterBar
            days={days}
            isAdmin={isAdmin}
            onDaysChange={setDays}
            onSourceChange={setSource}
            onUserChange={setSelectedUserId}
            selectedUserId={selectedUserId}
            source={source}
            users={users}
          />
        )}

        {error && (
          <div className="app-notice" role="alert">
            <span>{error}</span>
          </div>
        )}

        {mode === "historic" && detail?.coverage.notice && (
          <div className="coverage-banner" role="status">
            <Icon name="alert" size={18} />
            <span>{detail.coverage.notice}</span>
          </div>
        )}
      </section>

      {mode === "realtime" ? (
        <>
          <section className="panel sensor-live-hero">
            <div className="sensor-live-hero__main">
              <div>
                <p className="section-kicker">Pembacaan terbaru</p>
                <div className="sensor-live-hero__value">
                  <strong>
                    {detail?.latestValue !== null &&
                    detail?.latestValue !== undefined
                      ? formatNumber(detail.latestValue)
                      : "--"}
                  </strong>
                  <span>{detail?.unit ?? ""}</span>
                </div>
                <p className="sensor-live-hero__meta">
                  Update:{" "}
                  {detail?.lastUpdatedAt
                    ? formatSessionDate(detail.lastUpdatedAt)
                    : "Belum ada data"}
                  {" • "}
                  Device: {detail?.latestDeviceId ?? "-"}
                  {detail?.latestSource
                    ? ` • Sumber: ${detail.latestSource}`
                    : ""}
                </p>
              </div>
              <span className={`cr-pill ${status.cls}`}>{status.label}</span>
            </div>
          </section>

          <section className="panel">
            <div className="panel__header">
              <div>
                <p className="section-kicker">Statistik Naik-Turun</p>
                <h2>
                  Perubahan {detail?.label ?? sensorType.toUpperCase()} terhadap
                  Waktu
                </h2>
              </div>
              <span className="subtle-chip">
                {loading ? "Memuat…" : `${trendPoints.length} pembacaan`}
              </span>
            </div>
            <SensorTrendStats
              points={trendPoints}
              unit={detail?.unit ?? ""}
              windowLabel={`Dihitung dari ${trendPoints.length} pembacaan terbaru`}
            />
          </section>

          <section className="panel">
            <div className="panel__header">
              <div>
                <p className="section-kicker">Grafik Realtime Scrolling</p>
                <h2>Data Mentah {detail?.label ?? sensorType.toUpperCase()}</h2>
              </div>
              <span className="subtle-chip">
                <span className="live-dot" /> Live
              </span>
            </div>
            <LiveScrollingChart
              color={meta.color}
              emptyText="Menunggu data sensor masuk…"
              maxPoints={60}
              points={livePoints}
              unit={detail?.unit ?? ""}
            />
          </section>

          <section className="panel">
            <div className="panel__header">
              <div>
                <p className="section-kicker">Log Pengukuran Database</p>
                <h2>Data Mentah Terbaru ({REALTIME_RECORDS} baris terakhir)</h2>
              </div>
              <span className="subtle-chip">
                <span className="live-dot" /> Auto-refresh
              </span>
            </div>
            <SensorRecordsTable
              emptyText="Belum ada data pengukuran pada filter ini."
              records={records}
            />
          </section>
        </>
      ) : (
        <>
          <div className="stats-grid cr-kpi-grid">
            <StatCard
              detail={
                detail?.lastUpdatedAt
                  ? formatSessionDate(detail.lastUpdatedAt)
                  : "Belum ada data"
              }
              icon={meta.icon}
              label="Nilai Terbaru"
              unit={detail?.unit ?? ""}
              value={
                detail?.latestValue !== null &&
                detail?.latestValue !== undefined
                  ? formatNumber(detail.latestValue)
                  : "--"
              }
            />
            <StatCard
              detail={`Periode ${days} hari`}
              icon="activity"
              label="Rata-rata"
              unit={detail?.unit ?? ""}
              value={
                stats?.average !== null && stats?.average !== undefined
                  ? formatNumber(stats.average)
                  : "--"
              }
            />
            <StatCard
              detail="Nilai terendah periode"
              icon="distance"
              label="Minimum"
              unit={detail?.unit ?? ""}
              value={
                stats?.min !== null && stats?.min !== undefined
                  ? formatNumber(stats.min)
                  : "--"
              }
            />
            <StatCard
              detail="Nilai tertinggi periode"
              icon="flame"
              label="Maksimum"
              unit={detail?.unit ?? ""}
              value={
                stats?.max !== null && stats?.max !== undefined
                  ? formatNumber(stats.max)
                  : "--"
              }
            />
            <StatCard
              detail={`Live: ${stats?.liveCount ?? 0} • Import: ${stats?.importCount ?? 0}`}
              icon="report"
              label="Jumlah Data"
              unit="baris"
              value={stats ? String(stats.count) : "--"}
            />
            <StatCard
              detail={detail?.latestDeviceId ?? "ESP32-BIKE-01"}
              icon="time"
              label="Pembaruan Terakhir"
              unit=""
              value={
                stats?.lastUpdatedAt
                  ? formatSessionDate(stats.lastUpdatedAt)
                  : "--"
              }
            />
          </div>

          <section className="panel">
            <div className="panel__header">
              <div>
                <p className="section-kicker">Grafik Historis</p>
                <h2>
                  Tren Perubahan {detail?.label ?? sensorType.toUpperCase()}
                </h2>
              </div>
              <span className="subtle-chip">
                {loading ? "Memuat…" : `${detail?.series.length ?? 0} titik`}
              </span>
            </div>
            <TrendLineChart
              lineColor={meta.color}
              points={detail?.series ?? []}
              threshold={detail?.threshold}
              thresholdLabel={meta.thresholdLabel}
              unit={detail?.unit ?? ""}
            />
          </section>

          <section className="panel">
            <div className="panel__header">
              <div>
                <p className="section-kicker">Log Pengukuran Database</p>
                <h2>Data Mentah Periode {days} Hari</h2>
              </div>
              <span className="subtle-chip">{totalRecords} baris</span>
            </div>

            <SensorRecordsTable
              emptyText="Tidak ada data pengukuran pada filter ini."
              records={records}
            />

            <div className="raw-table-pagination">
              <span>
                Menampilkan {pageStart}–{pageEnd} dari {totalRecords} baris
              </span>
              <div className="pagination">
                <button
                  className="ghost-button"
                  disabled={page === 0 || loading}
                  onClick={() => setPage((current) => Math.max(0, current - 1))}
                  type="button"
                >
                  ← Sebelumnya
                </button>
                <span className="subtle-chip">
                  Halaman {page + 1} / {totalPages}
                </span>
                <button
                  className="ghost-button"
                  disabled={page + 1 >= totalPages || loading}
                  onClick={() => setPage((current) => current + 1)}
                  type="button"
                >
                  Berikutnya →
                </button>
              </div>
            </div>
          </section>

          <details className="panel sensor-processed">
            <summary>
              <span>
                <strong>Ringkasan Olahan</strong>
                <small>
                  Rata-rata harian dan distribusi zona (data turunan, bukan data
                  mentah)
                </small>
              </span>
              <Icon name="chevron" size={18} />
            </summary>
            <div className="cr-two-col">
              <section className="panel">
                <div className="panel__header">
                  <div>
                    <p className="section-kicker">Perbandingan Harian</p>
                    <h2>Rata-rata per Hari</h2>
                  </div>
                </div>
                <DailyBarChart
                  barColor={meta.color}
                  buckets={detail?.dailyBuckets ?? []}
                  unit={detail?.unit ?? ""}
                />
              </section>

              <section className="panel">
                <div className="panel__header">
                  <div>
                    <p className="section-kicker">Distribusi Kategori</p>
                    <h2>Proporsi Zona Pengukuran</h2>
                  </div>
                </div>
                <ZoneDonutChart
                  centerLabel="Pembacaan"
                  slices={detail?.distribution ?? []}
                />
              </section>
            </div>
          </details>
        </>
      )}
    </div>
  );
}
