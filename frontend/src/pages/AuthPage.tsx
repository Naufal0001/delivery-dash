import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLanguage } from "../i18n/LanguageContext";
import { Icon } from "../components/Icon";
import { ApiError } from "../services/apiClient";
import {
  claimRfidScanApi,
  fetchLatestRfidScanApi,
  loginManualApi,
  saveAuthUser,
} from "../services/authService";
import type { AuthUser } from "../types";

export function AuthPage({
  onLogin,
  notice = "",
}: {
  onLogin: (user: AuthUser) => void;
  notice?: string;
}) {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [method, setMethod] = useState<"password" | "rfid">("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [scanStatus, setScanStatus] = useState("");
  const lastScanTimeRef = useRef("");
  const claimingRef = useRef(false);
  const loadingRef = useRef(false);
  const onLoginRef = useRef(onLogin);

  useEffect(() => {
    loadingRef.current = loading;
  }, [loading]);

  useEffect(() => {
    onLoginRef.current = onLogin;
  }, [onLogin]);

  // Polling scan RFID: tap kartu langsung login tanpa harus membuka tab RFID.
  useEffect(() => {
    let cancelled = false;

    const poll = async () => {
      if (cancelled || claimingRef.current || loadingRef.current) return;

      let scan;
      try {
        scan = await fetchLatestRfidScanApi(0);
      } catch {
        return;
      }
      if (cancelled || !scan || scan.scannedAt === lastScanTimeRef.current)
        return;

      claimingRef.current = true;
      setScanStatus("Kartu terdeteksi, memverifikasi…");
      try {
        const user = await claimRfidScanApi(scan.scanId);
        lastScanTimeRef.current = scan.scannedAt;
        if (cancelled) return;
        saveAuthUser(user);
        setScanStatus(`Selamat datang, ${user.name}!`);
        onLoginRef.current(user);
      } catch (err) {
        if (err instanceof ApiError && [403, 404, 409, 410].includes(err.status)) {
          lastScanTimeRef.current = scan.scannedAt;
          if (!cancelled) {
            setScanStatus(
              err.status === 403
                ? "Akun pengguna tidak aktif. Hubungi admin."
                : err.status === 404
                  ? "Kartu belum terdaftar. Hubungi admin untuk mendaftarkan kartu."
                  : "Scan sudah dipakai atau kedaluwarsa. Tempelkan kartu lagi.",
            );
          }
        }
      } finally {
        claimingRef.current = false;
      }
    };

    void poll();
    const timer = window.setInterval(poll, 1000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  const submitManualLogin = async () => {
    setError("");
    if (!email.trim() || !password) {
      setError("Masukkan email dan password Anda.");
      return;
    }

    setLoading(true);
    try {
      const user = await loginManualApi(email.trim(), password);
      saveAuthUser(user);
      onLogin(user);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Terjadi kesalahan saat login.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-shell">
      <section className="auth-brand-panel">
        <button
          aria-label={t("Kembali ke halaman utama", "Back to landing page")}
          className="auth-brand auth-brand-btn"
          onClick={() => navigate("/")}
          title={t("Kembali ke halaman utama", "Back to landing page")}
          type="button"
        >
          <span className="brand-mark">
            <Icon name="bike" size={24} />
          </span>
          <div>
            <strong>DeliveryDash</strong>
            <small>{t("Pemantau aktivitas bersepeda", "Bicycle activity monitor")}</small>
          </div>
        </button>
        <div className="auth-brand-panel__copy">
          <p className="section-kicker">{t("Kayuh. Antar. Berkembang.", "Ride. Deliver. Progress.")}</p>
          <h1>{t("Aktivitas bersepeda Anda, semua dalam satu tempat.", "Your cycling activity, all in one place.")}</h1>
          <p>
            {t(
              "Satu pintu akses untuk memantau aktivitas latihan pengguna maupun pengelolaan sistem.",
              "A single portal to monitor user workout activity and manage the system.",
            )}
          </p>
        </div>
        <div className="auth-brand-panel__status">
          <span className="status-dot" />
          {t("Terhubung ke API Backend", "Connected to Backend API")}
        </div>
      </section>

      <main className="auth-main">
        <section className="auth-card" aria-labelledby="auth-title">
          <div className="auth-card__heading">
            <p className="section-kicker">{t("Selamat datang kembali", "Welcome back")}</p>
            <h2 id="auth-title">{t("Masuk ke DeliveryDash", "Log in to DeliveryDash")}</h2>
            <p>{t("Masuk menggunakan akun User atau Admin Anda.", "Sign in using your User or Admin account.")}</p>
          </div>

          {notice && (
            <p className="auth-message auth-message--error" role="status">
              {notice}
            </p>
          )}

          <div className="auth-tabs" role="tablist" aria-label={t("Metode masuk", "Login method")}>
            <button
              aria-selected={method === "password"}
              className={
                method === "password" ? "auth-tab auth-tab--active" : "auth-tab"
              }
              onClick={() => {
                setMethod("password");
                setError("");
              }}
              role="tab"
              type="button"
            >
              {t("Email & Kata Sandi", "Email & Password")}
            </button>
            <button
              aria-selected={method === "rfid"}
              className={
                method === "rfid" ? "auth-tab auth-tab--active" : "auth-tab"
              }
              onClick={() => {
                setMethod("rfid");
                setError("");
              }}
              role="tab"
              type="button"
            >
              RFID
            </button>
          </div>

          {scanStatus && (
            <p className="auth-message auth-message--notice" role="status">
              {scanStatus}
            </p>
          )}

          {method === "rfid" ? (
            <div className="auth-form">
              <div className="rfid-state" style={{ minHeight: "210px" }}>
                <div className="rfid-illustration">
                  <span className="rfid-wave rfid-wave--one" />
                  <span className="rfid-wave rfid-wave--two" />
                  <span className="rfid-card">
                    <Icon name="rfid" size={36} />
                  </span>
                </div>
                <h3>{t("Tempelkan Kartu RFID", "Tap RFID Card")}</h3>
                <p>{t("Dekatkan kartu ke RFID Reader", "Hold card near the RFID Reader")}</p>
              </div>
            </div>
          ) : (
            <div className="auth-form">
              <label htmlFor="auth-email">{t("Alamat email", "Email address")}</label>
              <input
                autoComplete="email"
                id="auth-email"
                onChange={(event) => {
                  setEmail(event.target.value);
                  setError("");
                }}
                placeholder={t("nama@email.com", "name@email.com")}
                type="email"
                value={email}
              />

              <label htmlFor="auth-password">{t("Kata sandi", "Password")}</label>
              <div className="password-field">
                <input
                  autoComplete="current-password"
                  id="auth-password"
                  onChange={(event) => {
                    setPassword(event.target.value);
                    setError("");
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !loading) submitManualLogin();
                  }}
                  placeholder={t("Masukkan kata sandi", "Enter password")}
                  type={showPassword ? "text" : "password"}
                  value={password}
                />
                <button
                  aria-label={showPassword ? t("Sembunyikan kata sandi", "Hide password") : t("Tampilkan kata sandi", "Show password")}
                  onClick={() => setShowPassword((value) => !value)}
                  type="button"
                >
                  {showPassword ? t("Sembunyikan", "Hide") : t("Tampilkan", "Show")}
                </button>
              </div>

              {error && (
                <p className="auth-message auth-message--error" role="alert">
                  {error}
                </p>
              )}

              <button
                className="primary-button auth-submit"
                disabled={loading}
                onClick={submitManualLogin}
                type="button"
              >
                {loading ? (
                  <span className="button-spinner" />
                ) : (
                  <Icon name="profile" size={18} />
                )}
                <span>{loading ? t("Memproses…", "Processing…") : t("Masuk", "Log in")}</span>
                {!loading && <Icon name="chevron" size={17} />}
              </button>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
