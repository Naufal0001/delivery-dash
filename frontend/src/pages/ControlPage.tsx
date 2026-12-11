import { useCallback, useEffect, useState } from "react";
import { useLanguage } from "../i18n/LanguageContext";
import { Icon } from "../components/Icon";
import {
  fetchControlStatusApi,
  sendBuzzerCommandApi,
  updateControlSettingsApi,
} from "../services/iotService";
import type { ControlStatusResponse } from "../types";
import { formatSessionDate } from "../utils/formatters";

export function ControlPage() {
  const { lang, t } = useLanguage();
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
                {t("Sub-Dashboard Controlling (Khusus Admin)", "Controlling Sub-Dashboard (Admin Only)")}
              </p>
              <h2>{t("Pengendalian Buzzer & Aturan Keselamatan", "Buzzer Control & Safety Rules")}</h2>
            </div>
          </div>
          <span
            className={`cr-pill ${mqtt?.mqttConnected ? "cr-pill--ok" : "cr-pill--warn"}`}
          >
            {!mqtt?.enabled
              ? t("Mode Demo MQTT", "MQTT Demo Mode")
              : mqtt.mqttConnected
                ? t("MQTT Siap Kirim", "MQTT Ready")
                : t("MQTT Terputus", "MQTT Disconnected")}
          </span>
        </div>

        <div className="cr-meta-strip">
          <div className="cr-meta-item">
            <span>{t("Topik Kontrol", "Control Topic")}</span>
            <strong>
              <code>
                {mqtt?.controlTopic ?? "itenas/d11/deliverydash/control"}
              </code>
            </strong>
          </div>
          <div className="cr-meta-item">
            <span>{t("Topik ACK Perangkat", "Device ACK Topic")}</span>
            <strong>
              <code>
                {mqtt?.controlAckTopic ?? "itenas/d11/deliverydash/control/ack"}
              </code>
            </strong>
          </div>
          <div className="cr-meta-item">
            <span>{t("Ambang Efektif Saat Ini", "Current Effective Threshold")}</span>
            <strong>{status?.effectiveBpmThreshold ?? "--"} BPM</strong>
          </div>
          <div className="cr-meta-item">
            <span>{t("Pengendara Aktif", "Active Rider")}</span>
            <strong>
              {status?.activeSession
                ? `${status.activeSession.userName} (MaxHR: ${status.activeUserMaxHr ?? "-"})`
                : t("Tidak ada sesi aktif", "No active session")}
            </strong>
          </div>
        </div>
      </section>

      <div className="cr-two-col">
        {/* Kartu Kendali Manual Buzzer */}
        <section className="panel">
          <div className="panel__header">
            <div>
              <p className="section-kicker">{t("Kontrol Aktuator Manual", "Manual Actuator Control")}</p>
              <h2>{t("Kendali Buzzer Peringatan", "Alert Buzzer Control")}</h2>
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
                  ? t("Buzzer Sedang Menyala", "Buzzer is Currently ON")
                  : t("Buzzer Dalam Kondisi Mati", "Buzzer is Currently OFF")}
              </strong>
              <p>
                {buzzerOn
                  ? t(
                      "Peringatan aktif. Pastikan kondisi pengendara aman sebelum mematikan alarm.",
                      "Alert is active. Ensure the rider is safe before turning off the alarm.",
                    )
                  : t(
                      "Buzzer akan menyala otomatis jika mode AUTO aktif dan BPM melewati batas aman.",
                      "Buzzer will turn on automatically when AUTO mode is active and BPM exceeds the safe threshold.",
                    )}
              </p>
            </div>
          </div>

          <div className="control-form">
            <label htmlFor="buzzer-reason">
              {t("Catatan / Alasan Perintah (Opsional)", "Command Note / Reason (Optional)")}
            </label>
            <input
              id="buzzer-reason"
              onChange={(e) => setReason(e.target.value)}
              placeholder={t(
                "Contoh: Uji alarm keselamatan / peringatan kelelahan",
                "Example: Safety alarm test / fatigue warning",
              )}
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
                <span>{busyCmd ? t("Mengirim…", "Sending…") : t("Nyalakan Buzzer", "Turn ON Buzzer")}</span>
              </button>
              <button
                className="primary-button"
                disabled={busyCmd}
                onClick={() => sendCommand("OFF")}
                type="button"
              >
                <Icon name="shield" size={18} />
                <span>{busyCmd ? t("Mengirim…", "Sending…") : t("Matikan Buzzer", "Turn OFF Buzzer")}</span>
              </button>
            </div>
          </div>
        </section>

        {/* Aturan Otomatisasi Berbasis Kondisi */}
        <section className="panel">
          <div className="panel__header">
            <div>
              <p className="section-kicker">{t("Otomatisasi Berbasis Kondisi", "Condition-Based Automation")}</p>
              <h2>{t("Aturan Otomatisasi Keselamatan", "Safety Automation Rules")}</h2>
            </div>
            <span className="subtle-chip">Mode: {automationMode}</span>
          </div>

          <div className="control-form">
            <label>{t("Mode Operasi Sistem", "System Operation Mode")}</label>
            <div className="auth-tabs" role="group" aria-label={t("Mode operasi", "Operation mode")}>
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
                {t("Otomatis", "Automatic")}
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
                {t("Manual", "Manual")}
              </button>
            </div>

            <div className="control-grid-2">
              <div>
                <label htmlFor="bpm-threshold">{t("Ambang Batas Aman BPM", "Safe BPM Threshold")}</label>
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
                  {t("Batas Peringatan Berat (kg)", "Weight Warning Limit (kg)")}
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
              <span>
                {t(
                  "Gunakan Max HR profil rider aktif jika tersedia",
                  "Use active rider's profile Max HR if available",
                )}
              </span>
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
                {t(
                  "Matikan buzzer otomatis saat BPM kembali di bawah ambang aman",
                  "Automatically turn off buzzer when BPM returns below safe threshold",
                )}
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
                {savingRule
                  ? t("Menyimpan…", "Saving…")
                  : t("Simpan Aturan Otomatisasi", "Save Automation Rules")}
              </span>
            </button>
          </div>
        </section>
      </div>

      {/* Riwayat Controlling */}
      <section className="panel">
        <div className="panel__header">
          <div>
            <p className="section-kicker">{t("Audit Trail Aktuator", "Actuator Audit Trail")}</p>
            <h2>{t("Riwayat Eksekusi Perintah Controlling", "Control Command Execution History")}</h2>
          </div>
          <span className="subtle-chip">
            {status?.history.length ?? 0} {t("perintah", "commands")}
          </span>
        </div>

        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>{t("Waktu", "Time")}</th>
                <th>{t("Perangkat", "Device")}</th>
                <th>{t("Perintah", "Command")}</th>
                <th>{t("Mode", "Mode")}</th>
                <th>{t("Pemicu", "Trigger")}</th>
                <th>{t("Alasan", "Reason")}</th>
                <th>{t("Status Eksekusi", "Execution Status")}</th>
              </tr>
            </thead>
            <tbody>
              {(!status || status.history.length === 0) && (
                <tr>
                  <td colSpan={7}>
                    {t("Belum ada riwayat perintah controlling.", "No control command history yet.")}
                  </td>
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
