import { useEffect, useRef, useState } from 'react'
import { useLanguage } from '../i18n/LanguageContext'
import { useTheme } from '../theme/ThemeContext'
import type { IotAlert, UserRole } from '../types'
import { formatSessionDate } from '../utils/formatters'
import { Icon, IconButton } from './Icon'

export function TopBar({
  title,
  displayName,
  role,
  profilePhoto,
  alerts,
  onMenu,
  onProfile,
  onLogout,
}: {
  title: string
  displayName: string
  role: UserRole
  profilePhoto: string
  alerts: IotAlert[]
  onMenu: () => void
  onProfile?: () => void
  onLogout: () => void
}) {
  const { lang, setLang, t } = useLanguage()
  const { theme, setTheme } = useTheme()
  const [alertOpen, setAlertOpen] = useState(false)
  const alertRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!alertOpen) return
    const handleClickOutside = (event: MouseEvent) => {
      if (alertRef.current && !alertRef.current.contains(event.target as Node)) {
        setAlertOpen(false)
      }
    }
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setAlertOpen(false)
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [alertOpen])

  useEffect(() => {
    if (alerts.length === 0) setAlertOpen(false)
  }, [alerts.length])

  return (
    <header className="topbar">
      <div className="topbar__leading">
        <IconButton icon="menu" label={t('Buka navigasi', 'Open navigation')} onClick={onMenu} />
        <h1>{title}</h1>
      </div>

      <div className="topbar__actions">
        {alerts.length > 0 && (
          <div className="alert-dropdown-wrap" ref={alertRef}>
            <button
              aria-expanded={alertOpen}
              aria-haspopup="true"
              className="cr-alert-badge cr-alert-badge--btn"
              onClick={() => setAlertOpen((open) => !open)}
              title={t(`${alerts.length} peringatan aktif`, `${alerts.length} active alerts`)}
              type="button"
            >
              <Icon name="bell" size={15} />
              <span>{t(`${alerts.length} Peringatan`, `${alerts.length} Alert`)}</span>
            </button>

            {alertOpen && (
              <div className="alert-dropdown" role="region" aria-label={t('Detail peringatan', 'Alert details')}>
                <div className="alert-dropdown__header">
                  <strong>{t('Peringatan Aktif', 'Active Alerts')}</strong>
                  <span className="subtle-chip">{alerts.length}</span>
                </div>
                <div className="alert-dropdown__list">
                  {alerts.map((al) => (
                    <div
                      className={`alert-dropdown__item alert-dropdown__item--${al.severity.toLowerCase()}`}
                      key={al.id}
                    >
                      <div className="alert-dropdown__item-head">
                        <strong>{al.title}</strong>
                        <span className="alert-dropdown__severity">{al.severity}</span>
                      </div>
                      <p>{al.message}</p>
                      {al.timestamp && (
                        <small>{formatSessionDate(al.timestamp)}</small>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="lang-switch" role="group" aria-label={t('Pilih tema', 'Select theme')}>
          <button
            aria-label={t('Mode Terang', 'Light Mode')}
            aria-pressed={theme === 'light'}
            className={`lang-switch__btn ${theme === 'light' ? 'lang-switch__btn--active' : ''}`}
            onClick={() => setTheme('light')}
            title={t('Mode Terang', 'Light Mode')}
            type="button"
          >
            <svg aria-hidden="true" fill="none" height="16" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24" width="16">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
            </svg>
          </button>
          <button
            aria-label={t('Mode Gelap', 'Dark Mode')}
            aria-pressed={theme === 'dark'}
            className={`lang-switch__btn ${theme === 'dark' ? 'lang-switch__btn--active' : ''}`}
            onClick={() => setTheme('dark')}
            title={t('Mode Gelap', 'Dark Mode')}
            type="button"
          >
            <svg aria-hidden="true" fill="none" height="15" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24" width="15">
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
            </svg>
          </button>
        </div>

        <div className="lang-switch" role="group" aria-label={t('Pilih bahasa', 'Select language')}>
          <button
            aria-label="Bahasa Indonesia"
            aria-pressed={lang === 'id'}
            className={`lang-switch__btn ${lang === 'id' ? 'lang-switch__btn--active' : ''}`}
            onClick={() => setLang('id')}
            title="Bahasa Indonesia"
            type="button"
          >
            <svg aria-hidden="true" className="flag-icon" viewBox="0 0 24 16" width="18" height="12">
              <rect width="24" height="8" y="0" fill="#dc2626" />
              <rect width="24" height="8" y="8" fill="#ffffff" />
            </svg>
          </button>
          <button
            aria-label="English (USA)"
            aria-pressed={lang === 'en'}
            className={`lang-switch__btn ${lang === 'en' ? 'lang-switch__btn--active' : ''}`}
            onClick={() => setLang('en')}
            title="English (USA)"
            type="button"
          >
            <svg aria-hidden="true" className="flag-icon" viewBox="0 0 24 16" width="18" height="12">
              <rect width="24" height="16" fill="#ffffff" />
              <rect width="24" height="2.28" y="0" fill="#dc2626" />
              <rect width="24" height="2.28" y="4.57" fill="#dc2626" />
              <rect width="24" height="2.28" y="9.14" fill="#dc2626" />
              <rect width="24" height="2.29" y="13.71" fill="#dc2626" />
              <rect width="10.5" height="9.14" x="0" y="0" fill="#1d4ed8" />
            </svg>
          </button>
        </div>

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
          <>
            <span className="subtle-chip">
              {displayName} ({role})
            </span>
            <button className="logout-button" onClick={onLogout} type="button">
              <Icon name="logout" size={18} />
              <span>{t('Keluar', 'Logout')}</span>
            </button>
          </>
        )}
      </div>
    </header>
  )
}
