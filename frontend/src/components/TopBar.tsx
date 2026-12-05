import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import type { UserRole } from '../types'
import { Icon, IconButton } from './Icon'

export function TopBar({
  title,
  eyebrow,
  displayName,
  role,
  profilePhoto,
  mqttConnected,
  mqttEnabled,
  alertCount,
  onMenu,
  onProfile,
  onLogout,
}: {
  title: string
  eyebrow: string
  displayName: string
  role: UserRole
  profilePhoto: string
  mqttConnected?: boolean
  mqttEnabled?: boolean
  alertCount: number
  onMenu: () => void
  onProfile?: () => void
  onLogout: () => void
}) {
  const location = useLocation()
  const [clock, setClock] = useState(() => new Date())

  useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const timeText = clock.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  const mqttLabel = mqttEnabled === false ? 'MQTT: Demo' : mqttConnected ? 'MQTT: Online' : 'MQTT: Offline'

  return (
    <header className="topbar">
      <div className="topbar__leading">
        <IconButton icon="menu" label="Open navigation" onClick={onMenu} />
        <div>
          <p className="topbar__eyebrow">
            {eyebrow} <span className="topbar__route-pill">{location.pathname}</span>
          </p>
          <h1>{title}</h1>
        </div>
      </div>

      <div className="topbar__actions">
        <span className={`cr-status-chip ${mqttConnected ? 'cr-status-chip--ok' : 'cr-status-chip--warn'}`}>
          <span className={`status-dot ${mqttConnected ? 'status-dot--active' : 'status-dot--neutral'}`} />
          <span>{mqttLabel}</span>
        </span>

        {alertCount > 0 && (
          <span className="cr-alert-badge" title={`${alertCount} peringatan aktif`}>
            <Icon name="bell" size={15} />
            <span>{alertCount} Alert</span>
          </span>
        )}

        <span className="cr-clock" aria-label="Waktu saat ini">
          {timeText}
        </span>

        {onProfile ? (
          <button className="profile-button" onClick={onProfile} type="button">
            <span className="profile-button__avatar">
              {profilePhoto ? <img alt="" src={profilePhoto} /> : <Icon name="profile" size={19} />}
            </span>
            <span className="profile-button__copy">
              <strong>{displayName}</strong>
              <small>{role}</small>
            </span>
            <Icon name="chevron" size={16} />
          </button>
        ) : (
          <span className="subtle-chip">
            {displayName} ({role})
          </span>
        )}

        <button className="logout-button" onClick={onLogout} type="button">
          <Icon name="logout" size={18} />
          <span>Logout</span>
        </button>
      </div>
    </header>
  )
}
