import type { UserRole } from '../types'
import { Icon, IconButton } from './Icon'

export function TopBar({
  title,
  displayName,
  role,
  profilePhoto,
  alertCount,
  onMenu,
  onProfile,
  onLogout,
}: {
  title: string
  displayName: string
  role: UserRole
  profilePhoto: string
  alertCount: number
  onMenu: () => void
  onProfile?: () => void
  onLogout: () => void
}) {

  return (
    <header className="topbar">
      <div className="topbar__leading">
        <IconButton icon="menu" label="Open navigation" onClick={onMenu} />
        <h1>{title}</h1>
      </div>

      <div className="topbar__actions">
        {alertCount > 0 && (
          <span className="cr-alert-badge" title={`${alertCount} peringatan aktif`}>
            <Icon name="bell" size={15} />
            <span>{alertCount} Alert</span>
          </span>
        )}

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
