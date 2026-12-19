import { NavLink, useNavigate } from 'react-router-dom'
import { useLanguage } from '../i18n/LanguageContext'
import type { NavigationItem, UserRole } from '../types'
import { Icon, IconButton } from './Icon'

type NavGroup = {
  heading: string
  items: NavigationItem[]
}

export function Sidebar({
  expanded,
  role,
  onToggle,
}: {
  expanded: boolean
  role: UserRole
  onToggle: () => void
}) {
  const { t } = useLanguage()
  const navigate = useNavigate()

  const groups: NavGroup[] = [
    {
      heading: role === 'ADMIN' ? t('Ruang Kontrol', 'Control Room') : 'Dashboard',
      items: [
        {
          label: role === 'ADMIN' ? t('Ruang Kontrol', 'Control Room') : 'Dashboard',
          path: '/dashboard',
          icon: 'dashboard',
        },
      ],
    },
    {
      heading: t('Monitoring Sensor', 'Sensor Monitoring'),
      items: [
        { label: t('Sensor BPM', 'BPM Sensor'), path: '/sensor/bpm', icon: 'heart' },
        { label: t('Sensor RPM', 'RPM Sensor'), path: '/sensor/rpm', icon: 'activity' },
        { label: t('Sensor Berat', 'Weight Sensor'), path: '/sensor/weight', icon: 'weight' },
        { label: t('Semua Sensor', 'All Sensors'), path: '/sensor/all', icon: 'sliders' },
      ],
    },
    {
      heading: t('Operasi & Data', 'Operations & Data'),
      items: [
        ...(role === 'ADMIN' ? [{ label: t('Kontrol Buzzer', 'Buzzer Control'), path: '/control', icon: 'control' as const }] : []),
        {
          label: role === 'ADMIN' ? t('Laporan & Import', 'Reports & Import') : t('Laporan Saya', 'My Reports'),
          path: '/report',
          icon: 'report',
        },
      ],
    },
    {
      heading: 'DeliveryDash',
      items:
        role === 'ADMIN'
          ? [
              { label: t('Panel Admin', 'Admin Panel'), path: '/admin', icon: 'shield' },
              { label: t('Kalkulator Kalori', 'Calorie Calculator'), path: '/calculator', icon: 'calculator' },
            ]
          : [
              { label: t('Riwayat Aktivitas', 'Activity History'), path: '/history', icon: 'history' },
              { label: t('Kalkulator Kalori', 'Calorie Calculator'), path: '/calculator', icon: 'calculator' },
              { label: t('Profil Saya', 'My Profile'), path: '/profile', icon: 'profile' },
            ],
    },
  ]

  return (
    <>
      {expanded && (
        <button
          aria-label={t('Tutup navigasi', 'Close navigation')}
          className="navigation-scrim"
          onClick={onToggle}
          type="button"
        />
      )}
      <aside className={`sidebar ${expanded ? 'sidebar--expanded' : ''}`} aria-label={t('Navigasi utama', 'Primary navigation')}>
        <div className="sidebar__brand">
          <button
            aria-label={t('Kembali ke halaman utama', 'Back to landing page')}
            className="sidebar__brand-btn"
            onClick={() => {
              if (expanded) onToggle()
              navigate('/landing')
            }}
            title={t('Kembali ke halaman utama', 'Back to landing page')}
            type="button"
          >
            <span className="brand-mark">
              <Icon name="bike" size={24} />
            </span>
            <span className="brand-copy">
              <strong>DeliveryDash</strong>
            </span>
          </button>
          {expanded && (
            <IconButton
              className="sidebar__close"
              icon="close"
              label={t('Ciutkan navigasi', 'Collapse navigation')}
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
      </aside>
    </>
  )
}
