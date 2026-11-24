import { useCallback, useEffect, useState } from 'react'
import { Sidebar } from './components/Sidebar'
import { TopBar } from './components/TopBar'
import { ActivityHistoryPage } from './pages/ActivityHistoryPage'
import { AdminDashboardPage } from './pages/AdminDashboardPage'
import { AuthPage } from './pages/AuthPage'
import { CalorieCalculatorPage } from './pages/CalorieCalculatorPage'
import { DashboardPage } from './pages/DashboardPage'
import { PlaceholderPage } from './pages/PlaceholderPage'
import { ProfilePage } from './pages/ProfilePage'
import { ApiError, UNAUTHORIZED_EVENT } from './services/apiClient'
import { clearAuthUser, getSavedAuthUser, saveAuthUser } from './services/authService'
import {
  fetchActiveSessionApi,
  fetchHistoryApi,
  startWorkoutSessionApi,
  stopWorkoutSessionApi,
} from './services/sessionService'
import { loadPhoto, savePhoto } from './services/storageService'
import { fetchProfileApi, updateProfileApi } from './services/userService'
import type { AuthUser, ServerProfile, SessionSummary, UserProfile } from './types'

type ActiveSession = { id: number; startedAt: number }

const ACTIVE_CHECK_INTERVAL_MS = 15000

function emptyProfile(user: AuthUser | null): UserProfile {
  return {
    name: user?.name ?? '',
    email: user?.email ?? '',
    accountType: user?.role ?? 'USER',
    photo: user ? loadPhoto(user.email) : '',
    birthDate: user?.birthDate ?? '',
    gender: user?.gender ?? '',
    weight: user?.weightKg ? String(user.weightKg) : '',
    height: user?.heightCm ? String(user.heightCm) : '',
  }
}

function profileFromServer(p: ServerProfile, photo: string): UserProfile {
  return {
    name: p.name,
    email: p.email,
    accountType: 'USER',
    photo,
    birthDate: p.birthDate ?? '',
    gender: p.gender ?? '',
    weight: p.weightKg ? String(p.weightKg) : '',
    height: p.heightCm ? String(p.heightCm) : '',
  }
}

function toActive(session: { sessionId: number; startTime: string }): ActiveSession {
  const startedAt = new Date(session.startTime).getTime()
  return { id: session.sessionId, startedAt: Number.isNaN(startedAt) ? Date.now() : startedAt }
}

export default function App() {
  const [authUser, setAuthUser] = useState<AuthUser | null>(() => getSavedAuthUser())
  const [sidebarExpanded, setSidebarExpanded] = useState(false)
  const [activePage, setActivePage] = useState('Dashboard')
  const [profile, setProfile] = useState<UserProfile>(() => emptyProfile(getSavedAuthUser()))
  const [sessions, setSessions] = useState<SessionSummary[]>([])
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(null)
  const [workoutBusy, setWorkoutBusy] = useState(false)
  const [notice, setNotice] = useState('')

  const handleLogout = useCallback(() => {
    clearAuthUser()
    setAuthUser(null)
    setProfile(emptyProfile(null))
    setActivePage('Dashboard')
    setSidebarExpanded(false)
    setActiveSession(null)
    setSessions([])
  }, [])

  // Token kedaluwarsa / ditolak server -> kembali ke halaman login
  useEffect(() => {
    const onUnauthorized = () => {
      handleLogout()
      setNotice('Sesi login berakhir. Silakan login kembali.')
    }
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized)
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized)
  }, [handleLogout])

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSidebarExpanded(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [])

  /** Ambil profil, riwayat, dan sesi aktif dari server (juga memulihkan sesi setelah refresh). */
  const loadUserData = useCallback(async (user: AuthUser) => {
    if (user.role !== 'USER') return
    const [profileRes, historyRes, activeRes] = await Promise.allSettled([
      fetchProfileApi(),
      fetchHistoryApi(),
      fetchActiveSessionApi(),
    ])
    if (profileRes.status === 'fulfilled') {
      setProfile(profileFromServer(profileRes.value, loadPhoto(user.email)))
    }
    if (historyRes.status === 'fulfilled') setSessions(historyRes.value)
    if (activeRes.status === 'fulfilled') {
      const s = activeRes.value.session
      setActiveSession(s ? toActive(s) : null)
    }
    const failed = [profileRes, historyRes, activeRes].find((r) => r.status === 'rejected')
    if (failed && failed.status === 'rejected' && !(failed.reason instanceof ApiError && failed.reason.status === 401)) {
      setNotice(failed.reason instanceof Error ? failed.reason.message : 'Gagal memuat data dari server')
    }
  }, [])

  useEffect(() => {
    if (authUser) void loadUserData(authUser)
  }, [authUser, loadUserData])

  // Sesi bisa diakhiri dari tempat lain (Unity / admin) -> cek berkala agar dashboard tidak "menggantung"
  useEffect(() => {
    if (!authUser || !activeSession) return
    const timer = window.setInterval(async () => {
      try {
        const res = await fetchActiveSessionApi()
        if (!res.session || res.session.sessionId !== activeSession.id) {
          setNotice('Sesi Anda telah diakhiri dari perangkat lain.')
          void loadUserData(authUser)
        }
      } catch {
        // abaikan gangguan jaringan sesaat
      }
    }, ACTIVE_CHECK_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [authUser, activeSession, loadUserData])

  const navigate = (page: string) => {
    setActivePage(page)
    setSidebarExpanded(false)
  }

  const handleLogin = (user: AuthUser) => {
    setNotice('')
    setAuthUser(user)
    setProfile(emptyProfile(user))
    setSessions([])
    setActiveSession(null)
    setActivePage('Dashboard')
  }

  const saveProfile = async (next: UserProfile): Promise<void> => {
    if (!authUser) return
    const saved = await updateProfileApi({
      name: next.name.trim(),
      birthDate: next.birthDate || null,
      gender: next.gender || null,
      weightKg: Number(next.weight),
      heightCm: Number(next.height),
    })
    savePhoto(authUser.email, next.photo)
    setProfile(profileFromServer(saved, next.photo))
    const updatedUser = { ...authUser, name: saved.name, weightKg: saved.weightKg, heightCm: saved.heightCm }
    saveAuthUser(updatedUser)
  }

  const toggleWorkout = async () => {
    if (!authUser || workoutBusy) return
    setWorkoutBusy(true)
    setNotice('')
    try {
      if (activeSession) {
        const finished = await stopWorkoutSessionApi(activeSession.id)
        setSessions((current) => [finished, ...current.filter((s) => s.sessionId !== finished.sessionId)])
        setActiveSession(null)
      } else {
        const res = await startWorkoutSessionApi()
        setActiveSession(toActive(res))
        if (res.resumed) setNotice('Melanjutkan sesi yang masih berjalan.')
      }
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Gagal terhubung ke server backend')
      // 409 = status di server berbeda (mis. sudah diakhiri Unity) -> sinkronkan ulang
      if (err instanceof ApiError && err.status === 409 && activeSession) void loadUserData(authUser)
    } finally {
      setWorkoutBusy(false)
    }
  }

  if (!authUser) {
    return <AuthPage notice={notice} onLogin={handleLogin} />
  }

  if (authUser.role === 'ADMIN') {
    return <AdminDashboardPage admin={authUser} onLogout={handleLogout} />
  }

  return (
    <div className="app-shell">
      <Sidebar
        activePage={activePage}
        expanded={sidebarExpanded}
        onNavigate={navigate}
        onToggle={() => setSidebarExpanded((value) => !value)}
      />
      <div className="app-content">
        <TopBar
          displayName={profile.name || authUser.name}
          onLogout={handleLogout}
          onMenu={() => setSidebarExpanded(true)}
          onProfile={() => navigate('My Profile')}
          profilePhoto={profile.photo}
          title={activePage}
        />
        <main>
          {notice && (
            <div className="app-notice" role="status">
              <span>{notice}</span>
              <button aria-label="Tutup pesan" onClick={() => setNotice('')} type="button">
                ×
              </button>
            </div>
          )}
          {activePage === 'Dashboard' ? (
            <DashboardPage
              activeSessionId={activeSession?.id ?? null}
              busy={workoutBusy}
              latestSession={sessions[0] ?? null}
              onToggleWorkout={toggleWorkout}
              profile={profile}
              workoutStartedAt={activeSession?.startedAt ?? null}
            />
          ) : activePage === 'Calorie Calculator' ? (
            <CalorieCalculatorPage profile={profile} />
          ) : activePage === 'Activity History' ? (
            <ActivityHistoryPage onRefresh={() => loadUserData(authUser)} sessions={sessions} />
          ) : activePage === 'My Profile' ? (
            <ProfilePage onSave={saveProfile} profile={profile} />
          ) : (
            <PlaceholderPage page={activePage} onBack={() => navigate('Dashboard')} />
          )}
        </main>
      </div>
    </div>
  )
}
