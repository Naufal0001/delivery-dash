import { useCallback, useEffect, useRef, useState } from "react";
import { LanguageProvider, useLanguage, type Language } from "./i18n/LanguageContext";
import { ThemeProvider } from "./theme/ThemeContext";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { Sidebar } from "./components/Sidebar";
import { TopBar } from "./components/TopBar";
import { ActivityHistoryPage } from "./pages/ActivityHistoryPage";
import { AdminDashboardPage } from "./pages/AdminDashboardPage";
import { AllSensorsPage } from "./pages/AllSensorsPage";
import { AuthPage } from "./pages/AuthPage";
import { CalorieCalculatorPage } from "./pages/CalorieCalculatorPage";
import { ControlPage } from "./pages/ControlPage";
import { ControlRoomPage } from "./pages/ControlRoomPage";
import { DashboardPage } from "./pages/DashboardPage";
import { LandingPage } from "./pages/LandingPage";
import { ProfilePage } from "./pages/ProfilePage";
import { ReportPage } from "./pages/ReportPage";
import { SensorMonitorPage } from "./pages/SensorMonitorPage";
import { ApiError, UNAUTHORIZED_EVENT } from "./services/apiClient";
import {
  clearAuthUser,
  getSavedAuthUser,
  saveAuthUser,
} from "./services/authService";
import { fetchIotOverviewApi } from "./services/iotService";
import {
  fetchActiveSessionApi,
  fetchHistoryApi,
  startWorkoutSessionApi,
  stopWorkoutSessionApi,
} from "./services/sessionService";
import { loadPhoto, savePhoto } from "./services/storageService";
import { fetchProfileApi, updateProfileApi } from "./services/userService";
import { applyPageSeo, resolvePageSeo } from "./utils/seo";
import type {
  AuthUser,
  IotAlert,
  ServerProfile,
  SessionSummary,
  UserProfile,
} from "./types";

type ActiveSession = { id: number; startedAt: number };

const ACTIVE_CHECK_INTERVAL_MS = 4000;

function emptyProfile(user: AuthUser | null): UserProfile {
  return {
    name: user?.name ?? "",
    email: user?.email ?? "",
    accountType: user?.role ?? "USER",
    photo: user ? loadPhoto(user.email) : "",
    birthDate: user?.birthDate ?? "",
    gender: user?.gender ?? "",
    weight: user?.weightKg ? String(user.weightKg) : "",
    height: user?.heightCm ? String(user.heightCm) : "",
  };
}

function profileFromServer(p: ServerProfile, photo: string): UserProfile {
  return {
    name: p.name,
    email: p.email,
    accountType: "USER",
    photo,
    birthDate: p.birthDate ?? "",
    gender: p.gender ?? "",
    weight: p.weightKg ? String(p.weightKg) : "",
    height: p.heightCm ? String(p.heightCm) : "",
  };
}

function toActive(session: {
  sessionId: number;
  startTime: string;
}): ActiveSession {
  const startedAt = new Date(session.startTime).getTime();
  return {
    id: session.sessionId,
    startedAt: Number.isNaN(startedAt) ? Date.now() : startedAt,
  };
}

function resolvePageTitle(pathname: string, isAdmin: boolean, lang: Language): string {
  const id = lang === "id";
  switch (pathname) {
    case "/dashboard":
      return isAdmin ? (id ? "Ruang Kontrol IoT" : "IoT Control Room") : "Dashboard";
    case "/sensor/bpm":
      return id ? "Monitoring Sensor BPM" : "BPM Sensor Monitoring";
    case "/sensor/rpm":
      return id ? "Monitoring Sensor RPM" : "RPM Sensor Monitoring";
    case "/sensor/weight":
      return id ? "Monitoring Sensor Berat" : "Weight Sensor Monitoring";
    case "/sensor/all":
      return id ? "Semua Sensor" : "All Sensors";
    case "/control":
      return id ? "Kontrol Buzzer" : "Buzzer Control";
    case "/report":
      return isAdmin
        ? id
          ? "Laporan & Pengolahan Data"
          : "Data Reports & Processing"
        : id
          ? "Laporan Data Pribadi"
          : "Personal Data Report";
    case "/admin":
      return id ? "Panel Admin" : "Admin Panel";
    case "/history":
      return id ? "Riwayat Aktivitas" : "Activity History";
    case "/calculator":
      return id ? "Kalkulator Kalori" : "Calorie Calculator";
    case "/profile":
      return id ? "Profil Saya" : "My Profile";
    default:
      return id ? "Ruang Kontrol IoT" : "IoT Control Room";
  }
}

function AppShell() {
  const { lang } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();
  const [authUser, setAuthUser] = useState<AuthUser | null>(() =>
    getSavedAuthUser(),
  );
  const [sidebarExpanded, setSidebarExpanded] = useState(false);
  const [profile, setProfile] = useState<UserProfile>(() =>
    emptyProfile(getSavedAuthUser()),
  );
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(
    null,
  );
  const [workoutBusy, setWorkoutBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [alerts, setAlerts] = useState<IotAlert[]>([]);
  const [mqttStatus, setMqttStatus] = useState<{
    connected: boolean;
    enabled: boolean;
  }>({
    connected: false,
    enabled: true,
  });
  const activeSessionRef = useRef<ActiveSession | null>(null);

  useEffect(() => {
    activeSessionRef.current = activeSession;
  }, [activeSession]);

  const handleLogout = useCallback(() => {
    clearAuthUser();
    setAuthUser(null);
    setProfile(emptyProfile(null));
    setSidebarExpanded(false);
    setActiveSession(null);
    activeSessionRef.current = null;
    setSessions([]);
    setAlerts([]);
    setMqttStatus({ connected: false, enabled: true });
  }, []);

  useEffect(() => {
    const onUnauthorized = () => {
      handleLogout();
      setNotice("Sesi login berakhir. Silakan login kembali.");
      navigate("/login", { replace: true });
    };
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, [handleLogout, navigate]);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSidebarExpanded(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, []);

  const loadUserData = useCallback(async (user: AuthUser) => {
    if (user.role !== "USER") return;
    const [profileRes, historyRes, activeRes] = await Promise.allSettled([
      fetchProfileApi(),
      fetchHistoryApi(),
      fetchActiveSessionApi(),
    ]);
    if (profileRes.status === "fulfilled") {
      setProfile(profileFromServer(profileRes.value, loadPhoto(user.email)));
    }
    if (historyRes.status === "fulfilled") setSessions(historyRes.value);
    if (activeRes.status === "fulfilled") {
      const s = activeRes.value.session;
      const next = s ? toActive(s) : null;
      setActiveSession(next);
      activeSessionRef.current = next;
    }
    const failed = [profileRes, historyRes, activeRes].find(
      (r) => r.status === "rejected",
    );
    if (
      failed &&
      failed.status === "rejected" &&
      !(failed.reason instanceof ApiError && failed.reason.status === 401)
    ) {
      setNotice(
        failed.reason instanceof Error
          ? failed.reason.message
          : "Gagal memuat data dari server",
      );
    }
  }, []);

  useEffect(() => {
    if (!authUser) return;
    void loadUserData(authUser);
    fetchIotOverviewApi()
      .then((ov) => {
        setAlerts(ov.alerts);
        setMqttStatus({
          connected: ov.mqtt.mqttConnected,
          enabled: ov.mqtt.enabled,
        });
      })
      .catch(() => {});
  }, [authUser, loadUserData]);

  // Pantau sesi aktif terus-menerus, termasuk saat belum ada sesi.
  // Ini yang membuat dashboard otomatis menyala ketika game Unity/RFID memulai sesi.
  useEffect(() => {
    if (!authUser || authUser.role !== "USER") return;
    let cancelled = false;

    const checkActiveSession = async () => {
      try {
        const res = await fetchActiveSessionApi();
        if (cancelled) return;
        const next = res.session ? toActive(res.session) : null;
        const current = activeSessionRef.current;

        if (next && (!current || current.id !== next.id)) {
          setActiveSession(next);
          activeSessionRef.current = next;
          if (!current) {
            setNotice(
              `Sesi #${next.id} terdeteksi. Dashboard otomatis berjalan.`,
            );
            navigate("/dashboard");
          }
          return;
        }

        if (!next && current) {
          setActiveSession(null);
          activeSessionRef.current = null;
          setNotice(
            "Sesi bersepeda telah berakhir. Ringkasan sesi diperbarui.",
          );
          void loadUserData(authUser);
        }
      } catch {
        // abaikan gangguan jaringan sesaat; polling berikutnya akan mencoba lagi
      }
    };

    void checkActiveSession();
    const timer = window.setInterval(
      checkActiveSession,
      ACTIVE_CHECK_INTERVAL_MS,
    );
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [authUser, loadUserData, navigate]);

  const handleLogin = (user: AuthUser) => {
    setNotice("");
    setAuthUser(user);
    setProfile(emptyProfile(user));
    setSessions([]);
    setActiveSession(null);
    activeSessionRef.current = null;
    navigate("/dashboard", { replace: true });
  };

  const saveProfile = async (next: UserProfile): Promise<void> => {
    if (!authUser) return;
    const saved = await updateProfileApi({
      name: next.name.trim(),
      birthDate: next.birthDate || null,
      gender: next.gender || null,
      weightKg: Number(next.weight),
      heightCm: Number(next.height),
    });
    savePhoto(authUser.email, next.photo);
    setProfile(profileFromServer(saved, next.photo));
    const updatedUser = {
      ...authUser,
      name: saved.name,
      weightKg: saved.weightKg,
      heightCm: saved.heightCm,
    };
    saveAuthUser(updatedUser);
  };

  const toggleWorkout = async () => {
    if (!authUser || workoutBusy) return;
    setWorkoutBusy(true);
    setNotice("");
    try {
      if (activeSession) {
        const finished = await stopWorkoutSessionApi(activeSession.id);
        setSessions((current) => [
          finished,
          ...current.filter((s) => s.sessionId !== finished.sessionId),
        ]);
        setActiveSession(null);
        activeSessionRef.current = null;
      } else {
        const res = await startWorkoutSessionApi();
        const next = toActive(res);
        setActiveSession(next);
        activeSessionRef.current = next;
        if (res.resumed) setNotice("Melanjutkan sesi yang masih berjalan.");
      }
    } catch (err) {
      setNotice(
        err instanceof Error
          ? err.message
          : "Gagal terhubung ke server backend",
      );
      if (err instanceof ApiError && err.status === 409 && activeSession)
        void loadUserData(authUser);
    } finally {
      setWorkoutBusy(false);
    }
  };

  const handleMqttChange = useCallback(
    (connected: boolean, enabled: boolean) => {
      setMqttStatus({ connected, enabled });
    },
    [],
  );

  const pageSeo = resolvePageSeo(
    location.pathname,
    authUser?.role ?? null,
    lang,
  );

  useEffect(() => {
    applyPageSeo(pageSeo);
  }, [
    pageSeo.documentTitle,
    pageSeo.description,
    pageSeo.canonicalPath,
    pageSeo.robots,
    pageSeo.ogLocale,
  ]);

  if (!authUser) {
    return (
      <Routes>
        <Route
          element={
            <LandingPage
              isLoggedIn={false}
              onLoginClick={() => navigate("/login")}
              onStartCycling={() => navigate("/login")}
            />
          }
          path="/"
        />
        <Route
          element={<AuthPage notice={notice} onLogin={handleLogin} />}
          path="/login"
        />
        <Route element={<Navigate replace to="/" />} path="*" />
      </Routes>
    );
  }

  if (location.pathname === "/landing") {
    return (
      <LandingPage
        isLoggedIn
        onLoginClick={() => navigate("/dashboard")}
        onStartCycling={() => navigate("/dashboard")}
      />
    );
  }

  const isAdmin = authUser.role === "ADMIN";
  const pageTitle = resolvePageTitle(location.pathname, isAdmin, lang);

  return (
    <div className="app-shell">
      <Sidebar
        expanded={sidebarExpanded}
        onToggle={() => setSidebarExpanded((value) => !value)}
        role={authUser.role}
      />
      <div className="app-content">
        <TopBar
          alerts={alerts}
          displayName={profile.name || authUser.name}
          onLogout={handleLogout}
          onMenu={() => setSidebarExpanded(true)}
          onProfile={!isAdmin ? () => navigate("/profile") : undefined}
          profilePhoto={profile.photo}
          role={authUser.role}
          title={pageSeo.pageTitle || pageTitle}
        />
        <main>
          {notice && (
            <div className="app-notice" role="status">
              <span>{notice}</span>
              <button
                aria-label="Tutup pesan"
                onClick={() => setNotice("")}
                type="button"
              >
                ×
              </button>
            </div>
          )}
          <Routes>
            <Route
              element={
                isAdmin ? (
                  <ControlRoomPage
                    activeSessionId={activeSession?.id ?? null}
                    onAlertsChange={setAlerts}
                    onMqttChange={handleMqttChange}
                    onToggleWorkout={toggleWorkout}
                    role={authUser.role}
                    workoutBusy={workoutBusy}
                    workoutStartedAt={activeSession?.startedAt ?? null}
                  />
                ) : (
                  <DashboardPage
                    activeSessionId={activeSession?.id ?? null}
                    busy={workoutBusy}
                    latestSession={sessions[0] ?? null}
                    onToggleWorkout={toggleWorkout}
                    profile={profile}
                    workoutStartedAt={activeSession?.startedAt ?? null}
                  />
                )
              }
              path="/dashboard"
            />
            <Route
              element={
                <SensorMonitorPage role={authUser.role} sensorType="bpm" />
              }
              path="/sensor/bpm"
            />
            <Route
              element={
                <SensorMonitorPage role={authUser.role} sensorType="rpm" />
              }
              path="/sensor/rpm"
            />
            <Route
              element={
                <SensorMonitorPage role={authUser.role} sensorType="weight" />
              }
              path="/sensor/weight"
            />
            <Route element={<AllSensorsPage />} path="/sensor/all" />
            <Route
              element={
                isAdmin ? <ControlPage /> : <Navigate replace to="/dashboard" />
              }
              path="/control"
            />
            <Route
              element={<ReportPage role={authUser.role} />}
              path="/report"
            />
            <Route
              element={
                isAdmin ? (
                  <AdminDashboardPage
                    admin={authUser}
                    embedded
                    onLogout={handleLogout}
                  />
                ) : (
                  <Navigate replace to="/dashboard" />
                )
              }
              path="/admin"
            />
            <Route
              element={
                !isAdmin ? (
                  <ActivityHistoryPage
                    onRefresh={() => loadUserData(authUser)}
                    sessions={sessions}
                  />
                ) : (
                  <Navigate replace to="/admin" />
                )
              }
              path="/history"
            />
            <Route
              element={<CalorieCalculatorPage profile={profile} />}
              path="/calculator"
            />
            <Route
              element={
                !isAdmin ? (
                  <ProfilePage onLogout={handleLogout} onSave={saveProfile} profile={profile} />
                ) : (
                  <Navigate replace to="/dashboard" />
                )
              }
              path="/profile"
            />
            <Route element={<Navigate replace to="/dashboard" />} path="/login" />
            <Route element={<Navigate replace to="/dashboard" />} path="/" />
            <Route element={<Navigate replace to="/dashboard" />} path="*" />
          </Routes>
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <BrowserRouter>
          <AppShell />
        </BrowserRouter>
      </LanguageProvider>
    </ThemeProvider>
  );
}