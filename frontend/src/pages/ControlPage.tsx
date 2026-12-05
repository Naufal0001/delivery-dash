import { useCallback, useEffect, useState } from "react";
import { Icon } from "../components/Icon";
import {
  fetchControlStatusApi,
  sendBuzzerCommandApi,
  updateControlSettingsApi,
} from "../services/iotService";
import type { ControlStatusResponse } from "../types";
import { formatSessionDate } from "../utils/formatters";

export function ControlPage() {
  const [status, setStatus] = useState<ControlStatusResponse | null>(null);
  const [automationMode, setAutomationMode] = useState<"AUTO" | "MANUAL">(
    "AUTO",
  );
  const [bpmThreshold, setBpmThreshold] = useState(170);
  const [useUserMaxHr, setUseUserMaxHr] = useState(false);
  const [autoOffBelowThreshold, setAutoOffBelowThreshold] = useState(true);
  const [maxWeightKg, setMaxWeightKg] = useState(120);
  const [reason, setReason] = useState("");
  const [dirtyForm, setDirtyForm] = useState(false);

  const [busyCmd, setBusyCmd] = useState(false);
  const [savingRule, setSavingRule] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    try {
      const data = await fetchControlStatusApi();
      setStatus(data);
      if (!dirtyForm) {
        setAutomationMode(data.setting.automationMode);
        setBpmThreshold(data.setting.bpmThreshold);
        setUseUserMaxHr(data.setting.useUserMaxHr);
        setAutoOffBelowThreshold(data.setting.autoOffBelowThreshold);
        setMaxWeightKg(data.setting.maxWeightKg);
      }
      setError("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memuat status controlling",
      );
    }
  }, [dirtyForm]);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(refresh, 4000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const sendCommand = async (cmd: "ON" | "OFF") => {
    setBusyCmd(true);
    setError("");
    setFeedback("");
    try {
      const log = await sendBuzzerCommandApi(cmd, reason);
      setFeedback(
        `Perintah Buzzer ${log.command} dicatat dengan status ${log.status}.` +
          (log.status === "FAILED"
            ? " (Broker MQTT belum terhubung/nonaktif)"
            : ""),
      );
      setReason("");
      await refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal mengirim perintah buzzer",
      );
    } finally {
      setBusyCmd(false);
    }
  };

  const saveSettings = async () => {
    setSavingRule(true);
    setError("");
    setFeedback("");
    try {
      await updateControlSettingsApi({
        automationMode,
        bpmThreshold: Number(bpmThreshold),
        useUserMaxHr,
        autoOffBelowThreshold,
        maxWeightKg: Number(maxWeightKg),
      });
      setDirtyForm(false);
      setFeedback("Aturan otomatisasi dan keselamatan berhasil disimpan.");
      await refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal menyimpan pengaturan kontrol",
      );
    } finally {
      setSavingRule(false);
    }
  };

  const setting = status?.setting;
  const mqtt = status?.mqtt;
  const buzzerOn = setting?.buzzerState === "ON";

  return (
    <div className="cr-page">
      {error && (
        <div className="app-notice" role="alert">
          <span>{error}</span>
          <button
            aria-label="Tutup pesan"
            onClick={() => setError("")}
            type="button"
          >
            ×
          </button>
        </div>
      )}
      {feedback && (
        <div className="app-notice app-notice--success" role="status">
          <span>{feedback}</span>
          <button
            aria-label="Tutup pesan"
            onClick={() => setFeedback("")}
            type="button"
          >
            ×
          </button>
        </div>
      )}

      {/* Status & Koneksi Kontrol */}
      <section className="panel">
        <div className="panel__header">
          <div className="cr-tile__title">
            <span className="cr-tile__icon">
              <Icon name="control" size={22} />
            </span>
            <div>
              <p className="section-kicker">
                Sub-Dashboard Controlling (Khusus Admin)
              </p>
              <h2>Pengendalian Buzzer &amp; Aturan Keselamatan</h2>
            </div>
          </div>
          <span
            className={`cr-pill ${mqtt?.mqttConnected ? "cr-pill--ok" : "cr-pill--warn"}`}
          >
            {!mqtt?.enabled
              ? "MQTT Demo Mode"
              : mqtt.mqttConnected
                ? "MQTT Siap Kirim"
                : "MQTT Terputus"}
          </span>
        </div>

        <div className="cr-meta-strip">
          <div className="cr-meta-item">
            <span>Topik Kontrol</span>
            <strong>
              <code>
                {mqtt?.controlTopic ?? "itenas/d11/deliverydash/control"}
              </code>
            </strong>
          </div>
          <div className="cr-meta-item">
            <span>Topik ACK Perangkat</span>
            <strong>
              <code>
                {mqtt?.controlAckTopic ?? "itenas/d11/deliverydash/control/ack"}
              </code>
            </strong>
          </div>
          <div className="cr-meta-item">
            <span>Ambang Efektif Saat Ini</span>
            <strong>{status?.effectiveBpmThreshold ?? "--"} BPM</strong>
          </div>
          <div className="cr-meta-item">
            <span>Rider Aktif</span>
            <strong>
              {status?.activeSession
                ? `${status.activeSession.userName} (MaxHR: ${status.activeUserMaxHr ?? "-"})`
                : "Tidak ada sesi aktif"}
            </strong>
          </div>
        </div>
      </section>

      <div className="cr-two-col">
        {/* Kartu Kendali Manual Buzzer */}
        <section className="panel">
          <div className="panel__header">
            <div>
              <p className="section-kicker">Manual Actuator Control</p>
              <h2>Kendali Buzzer Peringatan</h2>
            </div>
            <span
              className={`cr-pill ${buzzerOn ? "cr-pill--danger" : "cr-pill--ok"}`}
            >
              {buzzerOn ? "STATUS: ON" : "STATUS: OFF"}
            </span>
          </div>

          <div
            className={`buzzer-banner ${buzzerOn ? "buzzer-banner--on" : ""}`}
          >
            <Icon name="bell" size={28} />
            <div>
              <strong>
                {buzzerOn
                  ? "Buzzer Sedang Menyala"
                  : "Buzzer Dalam Kondisi Mati"}
              </strong>
              <p>
                {buzzerOn
                  ? "Peringatan aktif. Pastikan kondisi rider aman sebelum mematikan alarm."
                  : "Buzzer akan menyala otomatis jika mode AUTO aktif dan BPM melewati batas aman."}
              </p>
            </div>
          </div>

          <div className="control-form">
            <label htmlFor="buzzer-reason">
              Catatan / Alasan Perintah (Opsional)
            </label>
            <input
              id="buzzer-reason"
              onChange={(e) => setReason(e.target.value)}
              placeholder="Contoh: Uji alarm keselamatan / peringatan kelelahan"
              type="text"
              value={reason}
            />

            <div className="control-actions-row">
              <button
                className="danger-button"
                disabled={busyCmd}
                onClick={() => sendCommand("ON")}
                type="button"
              >
                <Icon name="bell" size={18} />
                <span>{busyCmd ? "Mengirim…" : "Nyalakan Buzzer (ON)"}</span>
              </button>
              <button
                className="primary-button"
                disabled={busyCmd}
                onClick={() => sendCommand("OFF")}
                type="button"
              >
                <Icon name="shield" size={18} />
                <span>{busyCmd ? "Mengirim…" : "Matikan Buzzer (OFF)"}</span>
              </button>
            </div>
          </div>
        </section>

        {/* Aturan Otomatisasi Berbasis Kondisi */}
        <section className="panel">
          <div className="panel__header">
            <div>
              <p className="section-kicker">Condition-Based Automation</p>
              <h2>Aturan Otomatisasi Keselamatan</h2>
            </div>
            <span className="subtle-chip">Mode: {automationMode}</span>
          </div>

          <div className="control-form">
            <label>Mode Operasi Sistem</label>
            <div className="auth-tabs" role="group" aria-label="Mode operasi">
              <button
                className={
                  automationMode === "AUTO"
                    ? "auth-tab auth-tab--active"
                    : "auth-tab"
                }
                onClick={() => {
                  setAutomationMode("AUTO");
                  setDirtyForm(true);
                }}
                type="button"
              >
                Otomatis
              </button>
              <button
                className={
                  automationMode === "MANUAL"
                    ? "auth-tab auth-tab--active"
                    : "auth-tab"
                }
                onClick={() => {
                  setAutomationMode("MANUAL");
                  setDirtyForm(true);
                }}
                type="button"
              >
                Manual Saja
              </button>
            </div>

            <div className="control-grid-2">
              <div>
                <label htmlFor="bpm-threshold">Ambang Batas Aman BPM</label>
                <input
                  id="bpm-threshold"
                  max={240}
                  min={60}
                  onChange={(e) => {
                    setBpmThreshold(Number(e.target.value));
                    setDirtyForm(true);
                  }}
                  type="number"
                  value={bpmThreshold}
                />
              </div>

              <div>
                <label htmlFor="weight-limit">
                  Batas Peringatan Weight (kg)
                </label>
                <input
                  id="weight-limit"
                  max={300}
                  min={20}
                  onChange={(e) => {
                    setMaxWeightKg(Number(e.target.value));
                    setDirtyForm(true);
                  }}
                  step="0.5"
                  type="number"
                  value={maxWeightKg}
                />
              </div>
            </div>

            <label className="checkbox-row">
              <input
                checked={useUserMaxHr}
                onChange={(e) => {
                  setUseUserMaxHr(e.target.checked);
                  setDirtyForm(true);
                }}
                type="checkbox"
              />
              <span>Gunakan Max HR profil rider aktif jika tersedia</span>
            </label>

            <label className="checkbox-row">
              <input
                checked={autoOffBelowThreshold}
                onChange={(e) => {
                  setAutoOffBelowThreshold(e.target.checked);
                  setDirtyForm(true);
                }}
                type="checkbox"
              />
              <span>
                Matikan buzzer otomatis saat BPM kembali di bawah ambang aman
              </span>
            </label>

            <button
              className="primary-button"
              disabled={savingRule}
              onClick={saveSettings}
              type="button"
            >
              <Icon name="sliders" size={18} />
              <span>
                {savingRule ? "Menyimpan…" : "Simpan Aturan Otomatisasi"}
              </span>
            </button>
          </div>
        </section>
      </div>

      {/* Riwayat Controlling */}
      <section className="panel">
        <div className="panel__header">
          <div>
            <p className="section-kicker">Audit Trail Aktuator</p>
            <h2>Riwayat Eksekusi Perintah Controlling</h2>
          </div>
          <span className="subtle-chip">
            {status?.history.length ?? 0} perintah
          </span>
        </div>

        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Waktu</th>
                <th>Perangkat</th>
                <th>Perintah</th>
                <th>Mode</th>
                <th>Pemicu</th>
                <th>Alasan</th>
                <th>Status Eksekusi</th>
              </tr>
            </thead>
            <tbody>
              {(!status || status.history.length === 0) && (
                <tr>
                  <td colSpan={7}>Belum ada riwayat perintah controlling.</td>
                </tr>
              )}
              {status?.history.map((c) => (
                <tr key={c.commandId}>
                  <td>{formatSessionDate(c.createdAt)}</td>
                  <td>
                    <code>{c.deviceId}</code> / {c.actuator}
                  </td>
                  <td>
                    <span
                      className={`cr-pill ${c.command === "ON" ? "cr-pill--danger" : "cr-pill--ok"}`}
                    >
                      {c.command}
                    </span>
                  </td>
                  <td>{c.mode}</td>
                  <td>{c.triggerSource}</td>
                  <td className="admin-table__message">{c.reason}</td>
                  <td>
                    <span
                      className={`status-pill status-pill--${
                        c.status === "EXECUTED"
                          ? "completed"
                          : c.status === "SENT"
                            ? "active"
                            : "abandoned"
                      }`}
                    >
                      {c.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
