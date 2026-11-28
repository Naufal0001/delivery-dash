import { NavLink } from 'react-router-dom'
import type { NavigationItem, UserRole } from '../types'
import { Icon, IconButton } from './Icon'

type NavGroup = {
  heading: string
  items: NavigationItem[]
}

export function Sidebar({
  expanded,
  role,
  mqttConnected,
  mqttEnabled,
  onToggle,
}: {
  expanded: boolean
  role: UserRole
  mqttConnected?: boolean
  mqttEnabled?: boolean
  onToggle: () => void
}) {
  const groups: NavGroup[] = [
    {
      heading: role === 'ADMIN' ? 'Control Room' : 'Dashboard',
      items: [
        {
          label: role === 'ADMIN' ? 'Control Room' : 'Dashboard',
          path: '/dashboard',
          icon: 'dashboard',
        },
      ],
    },
    {
      heading: 'Monitoring Sensor',
      items: [
        { label: 'Sensor BPM', path: '/sensor/bpm', icon: 'heart' },
        { label: 'Sensor RPM', path: '/sensor/rpm', icon: 'activity' },
        { label: 'Sensor Weight', path: '/sensor/weight', icon: 'weight' },
      ],
    },
    {
      heading: 'Operasi & Data',
      items: [
        ...(role === 'ADMIN' ? [{ label: 'Controlling Buzzer', path: '/control', icon: 'control' as const }] : []),
        { label: role === 'ADMIN' ? 'Laporan & Import' : 'Laporan Saya', path: '/report', icon: 'report' },
      ],
    },
    {
      heading: 'DeliveryDash',
      items:
        role === 'ADMIN'
          ? [
              { label: 'Admin Panel', path: '/admin', icon: 'shield' },
              { label: 'Calorie Calculator', path: '/calculator', icon: 'calculator' },
            ]
          : [
              { label: 'Activity History', path: '/history', icon: 'history' },
              { label: 'Calorie Calculator', path: '/calculator', icon: 'calculator' },
              { label: 'My Profile', path: '/profile', icon: 'profile' },
            ],
    },
  ]

  const statusText = mqttEnabled === false ? 'Demo Mode' : mqttConnected ? 'MQTT Online' : 'MQTT Standby'

  return (
    <>
      {expanded && (
        <button
          aria-label="Close navigation"
          className="navigation-scrim"
          onClick={onToggle}
          type="button"
        />
      )}
      <aside className={`sidebar ${expanded ? 'sidebar--expanded' : ''}`} aria-label="Primary navigation">
        <div className="sidebar__brand">
          <span className="brand-mark">
            <Icon name="bike" size={24} />
          </span>
          <span className="brand-copy">
            <strong>DeliveryDash</strong>
            <small>IoT Control Room</small>
          </span>
          {expanded && (
            <IconButton
              className="sidebar__close"
              icon="close"
              label="Collapse navigation"
              onClick={onToggle}
            />
          )}
        </div>

        <nav className="sidebar__nav">
          {groups.map((group) => (
            <div className="sidebar__group" key={group.heading}>
              <span className="sidebar__group-label">{group.heading}</span>
              {group.items.map((item) => (
                <NavLink
                  className={({ isActive }) => `nav-item ${isActive ? 'nav-item--active' : ''}`}
                  key={item.path}
                  onClick={() => {
                    if (expanded) onToggle()
                  }}
                  title={!expanded ? item.label : undefined}
                  to={item.path}
                >
                  <span className="nav-item__icon">
                    <Icon name={item.icon} />
                  </span>
                  <span className="nav-item__label">{item.label}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="sidebar__footer">
          <div className={`connection-dot ${mqttConnected ? 'connection-dot--online' : ''}`} />
          <span className="sidebar__footer-copy">{statusText}</span>
        </div>
      </aside>
    </>
  )
}
