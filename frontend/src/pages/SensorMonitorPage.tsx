import { useCallback, useEffect, useState } from "react";
import { BpmMonitorView } from "../components/BpmMonitorView";
import { translateCoverageNotice, useLanguage, type Language } from "../i18n/LanguageContext";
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

function getSensorMeta(lang: Language): Record<
  SensorType,
  {
    color: string;
    icon: "heart" | "activity" | "weight";
    thresholdLabel: string;
    panelTitle: string;
    trendTitle: string;
    rawTitle: string;
  }
> {
  const id = lang === "id";
  return {
    bpm: {
      color: "#b42318",
      icon: "heart",
      thresholdLabel: id ? "Ambang Aman BPM" : "Safe BPM Threshold",
      panelTitle: id ? "Detak Jantung (BPM)" : "Heart Rate (BPM)",
      trendTitle: id ? "Perubahan BPM Seiring Waktu" : "BPM Changes Over Time",
      rawTitle: id ? "Data Mentah BPM" : "Raw BPM Data",
    },
    rpm: {
      color: "#30390d",
      icon: "activity",
      thresholdLabel: id ? "Referensi RPM" : "RPM Reference",
      panelTitle: id ? "Kecepatan Kayuhan (RPM)" : "Cadence (RPM)",
      trendTitle: id
        ? "Perubahan Kecepatan Kayuhan Seiring Waktu"
        : "Cadence Changes Over Time",
      rawTitle: id ? "Data Mentah RPM" : "Raw RPM Data",
    },
    weight: {
      color: "#2f6fed",
      icon: "weight",
      thresholdLabel: id ? "Batas Beban Maks" : "Max Load Limit",
      panelTitle: id ? "Berat Badan" : "Weight",
      trendTitle: id
        ? "Perubahan Berat Badan Seiring Waktu"
        : "Weight Changes Over Time",
      rawTitle: id ? "Data Mentah Berat Badan" : "Raw Weight Data",
    },
  };
}

function getStatusMeta(lang: Language): Record<string, { label: string; cls: string }> {
  const id = lang === "id";
  return {
    NORMAL: { label: "Normal", cls: "cr-pill--ok" },
    IDLE: { label: id ? "Siaga" : "Standby", cls: "cr-pill--neutral" },
    WARNING: { label: id ? "Waspada" : "Warning", cls: "cr-pill--warn" },
    CRITICAL: { label: id ? "Melebihi batas" : "Critical", cls: "cr-pill--danger" },
    NO_DATA: { label: id ? "Belum ada data" : "No data yet", cls: "cr-pill--neutral" },
  };
}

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
  const { t } = useLanguage();
  return (
    <div className="admin-table-wrap">
      <table className="admin-table">
        <thead>
          <tr>
            <th>{t("Waktu Pencatatan", "Recorded At")}</th>
            <th>Device ID</th>
            <th>{t("Pengguna", "User")}</th>
            <th>{t("Nilai", "Value")}</th>
            <th>{t("Satuan", "Unit")}</th>
            <th>Status</th>
            <th>{t("Sumber", "Source")}</th>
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
  const { lang, t } = useLanguage();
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

  const meta = getSensorMeta(lang)[sensorType];
  const statusMap = getStatusMeta(lang);
  const stats = detail?.stats;
  const status =
    statusMap[detail?.status ?? "NO_DATA"] ?? statusMap.NO_DATA;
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

  if (sensorType === "bpm" || sensorType === "rpm" || sensorType === "weight") {
    return (
      <BpmMonitorView
        days={days}
        detail={detail}
        error={error}
        loading={loading}
        mode={mode}
        onDaysChange={setDays}
        onModeChange={setMode}
        onPageChange={setPage}
        page={page}
        pageEnd={pageEnd}
        pageStart={pageStart}
        sensorType={sensorType}
        totalPages={totalPages}
        totalRecords={totalRecords}
      />
    );
  }

  return (
    <div className="cr-page">
      <section className="panel">
        <div className="panel__header">
          <div className="cr-tile__title">
            <span className="cr-tile__icon">
              <Icon name={meta.icon} size={22} />
            </span>
            <div>
              <h2>{meta.panelTitle}</h2>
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
              {t("Muat Ulang", "Refresh")}
            </button>
          </div>
        </div>

        <div
          className="sensor-mode-tabs"
          role="tablist"
          aria-label={t("Mode tampilan sensor", "Sensor view mode")}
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
            {t("Historis", "Historical")}
          </button>
        </div>

        {mode === "realtime" ? (
          <div className="period-filter-bar">
            <span className="sensor-realtime-note">
              <span className="live-dot" />
              {lang === "id"
                ? `Data mentah diperbarui otomatis setiap ${REALTIME_POLL_MS / 1000} detik`
                : `Raw data auto-refreshes every ${REALTIME_POLL_MS / 1000} seconds`}
            </span>
            <div className="period-controls-right">
              <label className="inline-select">
                <span>{t("Sumber", "Source")}</span>
                <select
                  value={source}
                  onChange={(e) =>
                    setSource(e.target.value as DataSourceFilter)
                  }
                >
                  <option value="ALL">{t("Semua (Live & Import)", "All (Live & Import)")}</option>
                  <option value="LIVE">{t("Sensor Live", "Live Sensor")}</option>
                  <option value="IMPORT">{t("Hasil Import", "Imported Data")}</option>
                </select>
              </label>
              {isAdmin && (
                <label className="inline-select">
                  <span>{t("Pengguna", "User")}</span>
                  <select
                    value={selectedUserId ?? ""}
                    onChange={(e) =>
                      setSelectedUserId(
                        e.target.value ? Number(e.target.value) : null,
                      )
                    }
                  >
                    <option value="">{t("Semua Pengguna", "All Users")}</option>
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
            <span>{translateCoverageNotice(detail.coverage.notice, lang)}</span>
          </div>
        )}
      </section>

      {mode === "realtime" ? (
        <>
          <section className="panel sensor-live-hero">
            <div className="sensor-live-hero__main">
              <div>
                <p className="section-kicker">{t("Pembacaan terbaru", "Latest reading")}</p>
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
                  {detail?.lastUpdatedAt ? (
                    <>
                      {t("Pembaruan", "Updated")}: {formatSessionDate(detail.lastUpdatedAt)}
                      {" • "}
                      Device: {detail.latestDeviceId ?? "-"}
                      {detail.latestSource
                        ? ` • ${t("Sumber", "Source")}: ${detail.latestSource}`
                        : ""}
                    </>
                  ) : (
                    t("Belum ada data", "No data yet")
                  )}
                </p>
              </div>
              <span className={`cr-pill ${status.cls}`}>{status.label}</span>
            </div>
          </section>

          <section className="panel">
            <div className="panel__header">
              <div>
                <h2>{meta.trendTitle}</h2>
              </div>
              <span className="subtle-chip">
                {loading
                  ? t("Memuat…", "Loading…")
                  : lang === "id"
                    ? `${trendPoints.length} pembacaan`
                    : `${trendPoints.length} readings`}
              </span>
            </div>
            <SensorTrendStats
              points={trendPoints}
              unit={detail?.unit ?? ""}
              windowLabel={
                lang === "id"
                  ? `Dihitung dari ${trendPoints.length} pembacaan terbaru`
                  : `Calculated from ${trendPoints.length} latest readings`
              }
            />
          </section>

          <section className="panel">
            <div className="panel__header">
              <div>
                <h2>{meta.rawTitle}</h2>
              </div>
              <span className="subtle-chip">
                <span className="live-dot" /> Live
              </span>
            </div>
            <LiveScrollingChart
              color={meta.color}
              emptyText={t("Menunggu data sensor masuk…", "Waiting for incoming sensor data…")}
              maxPoints={60}
              points={livePoints}
              unit={detail?.unit ?? ""}
            />
          </section>

          <section className="panel">
            <div className="panel__header">
              <div>
                <h2>
                  {lang === "id"
                    ? `Data Mentah Terbaru (${REALTIME_RECORDS} baris terakhir)`
                    : `Latest Raw Data (last ${REALTIME_RECORDS} rows)`}
                </h2>
              </div>
              <span className="subtle-chip">
                <span className="live-dot" /> Auto-refresh
              </span>
            </div>
            <SensorRecordsTable
              emptyText={t("Belum ada data pengukuran pada filter ini.", "No measurement data for this filter yet.")}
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
                  : t("Belum ada data", "No data yet")
              }
              icon={meta.icon}
              label={t("Nilai Terbaru", "Latest Value")}
              unit={detail?.unit ?? ""}
              value={
                detail?.latestValue !== null &&
                detail?.latestValue !== undefined
                  ? formatNumber(detail.latestValue)
                  : "--"
              }
            />
            <StatCard
              detail={lang === "id" ? `Periode ${days} hari` : `${days}-day period`}
              icon="activity"
              label={t("Rata-rata", "Average")}
              unit={detail?.unit ?? ""}
              value={
                stats?.average !== null && stats?.average !== undefined
                  ? formatNumber(stats.average)
                  : "--"
              }
            />
            <StatCard
              detail={t("Nilai terendah periode", "Lowest in period")}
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
              detail={t("Nilai tertinggi periode", "Highest in period")}
              icon="flame"
              label={t("Maksimum", "Maximum")}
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
              label={t("Jumlah Data", "Record Count")}
              unit={t("baris", "rows")}
              value={stats ? String(stats.count) : "--"}
            />
            <StatCard
              detail={detail?.latestDeviceId ?? "ESP32-BIKE-01"}
              icon="time"
              label={t("Pembaruan Terakhir", "Last Updated")}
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
                <h2>
                  {lang === "id"
                    ? `Tren Perubahan ${meta.panelTitle}`
                    : `${meta.panelTitle} Trend`}
                </h2>
              </div>
              <span className="subtle-chip">
                {loading
                  ? t("Memuat…", "Loading…")
                  : `${detail?.series.length ?? 0} ${t("titik", "points")}`}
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
                <h2>
                  {lang === "id"
                    ? `Data Mentah Periode ${days} Hari`
                    : `Raw Data (${days}-Day Period)`}
                </h2>
              </div>
              <span className="subtle-chip">
                {totalRecords} {t("baris", "rows")}
              </span>
            </div>

            <SensorRecordsTable
              emptyText={t("Tidak ada data pengukuran pada filter ini.", "No measurement data for this filter.")}
              records={records}
            />

            <div className="raw-table-pagination">
              <span>
                {lang === "id"
                  ? `Menampilkan ${pageStart}–${pageEnd} dari ${totalRecords} baris`
                  : `Showing ${pageStart}–${pageEnd} of ${totalRecords} rows`}
              </span>
              <div className="pagination">
                <button
                  className="ghost-button"
                  disabled={page === 0 || loading}
                  onClick={() => setPage((current) => Math.max(0, current - 1))}
                  type="button"
                >
                  {t("← Sebelumnya", "← Previous")}
                </button>
                <span className="subtle-chip">
                  {t("Halaman", "Page")} {page + 1} / {totalPages}
                </span>
                <button
                  className="ghost-button"
                  disabled={page + 1 >= totalPages || loading}
                  onClick={() => setPage((current) => current + 1)}
                  type="button"
                >
                  {t("Berikutnya →", "Next →")}
                </button>
              </div>
            </div>
          </section>

          <details className="panel sensor-processed">
            <summary>
              <span>
                <strong>{t("Ringkasan Olahan", "Processed Summary")}</strong>
                <small>
                  {t(
                    "Rata-rata harian dan distribusi zona (data turunan, bukan data mentah)",
                    "Daily averages and zone distribution (derived data, not raw data)",
                  )}
                </small>
              </span>
              <Icon name="chevron" size={18} />
            </summary>
            <div className="cr-two-col">
              <section className="panel">
                <div className="panel__header">
                  <div>
                    <h2>{t("Rata-rata per Hari", "Daily Average")}</h2>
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
                    <h2>{t("Proporsi Zona Pengukuran", "Zone Proportion")}</h2>
                  </div>
                </div>
                <ZoneDonutChart
                  centerLabel={t("Pembacaan", "Readings")}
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
