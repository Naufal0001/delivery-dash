import { useState } from 'react'
import { useLanguage } from '../i18n/LanguageContext'
import { Icon } from '../components/Icon'
import { SessionChart } from '../components/SessionChart'
import type { SessionSummary } from '../types'
import {
  formatDistance,
  formatNumber,
  formatSessionDate,
  formatStopwatch,
  STATUS_LABEL,
} from '../utils/formatters'

export function ActivityHistoryPage({
  sessions,
  onRefresh,
}: {
  sessions: SessionSummary[]
  onRefresh: () => Promise<void>
}) {
  const { lang, t } = useLanguage()
  const [openId, setOpenId] = useState<number | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  const refresh = async () => {
    setRefreshing(true)
    try {
      await onRefresh()
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <div className="history-page">
      <section className="calculator-intro">
        <div className="calculator-intro__icon">
          <Icon name="history" size={27} />
        </div>
        <div>
          <h2>{t('Riwayat Aktivitas', 'Activity History')}</h2>
          <p>
            {t(
              'Semua sesi tersimpan di server, termasuk sesi yang dimainkan lewat game Unity.',
              'All sessions are saved on the server, including sessions played via the Unity game.',
            )}
          </p>
        </div>
      </section>

      <section className="panel history-panel" aria-labelledby="history-list-title">
        <div className="panel__header">
          <div>
            <p className="section-kicker">{t('Rekaman sesi', 'Session records')}</p>
            <h2 id="history-list-title">{t('Sesi Anda', 'Your sessions')}</h2>
          </div>
          <div className="panel__actions">
            <span className="subtle-chip">
              {sessions.length} {lang === 'id' ? 'sesi' : sessions.length === 1 ? 'session' : 'sessions'}
            </span>
            <button className="ghost-button" disabled={refreshing} onClick={refresh} type="button">
              {refreshing ? t('Memuat…', 'Loading…') : t('Muat Ulang', 'Refresh')}
            </button>
          </div>
        </div>

        {sessions.length === 0 ? (
          <div className="empty-state history-empty">
            <span className="empty-state__icon">
              <Icon name="history" size={27} />
            </span>
            <div>
              <h3>{t('Belum ada sesi selesai', 'No completed sessions')}</h3>
              <p>
                {t(
                  'Mulai dan hentikan latihan dari Dashboard untuk menambahkannya di sini.',
                  'Start and stop a workout from the Dashboard to add it here.',
                )}
              </p>
            </div>
          </div>
        ) : (
          <div className="history-list">
            <div className="history-list__header" aria-hidden="true">
              <span>{t('Waktu mulai', 'Start time')}</span>
              <span>{t('Durasi', 'Duration')}</span>
              <span>{t('Rata-rata detak', 'Avg heart rate')}</span>
              <span>{t('Estimasi kalori terbakar', 'Estimated calories burned')}</span>
            </div>
            {sessions.map((session) => {
              const open = openId === session.sessionId
              return (
                <article className="history-item" key={session.sessionId}>
                  <button
                    aria-expanded={open}
                    className="history-row history-row--button"
                    onClick={() => setOpenId(open ? null : session.sessionId)}
                    type="button"
                  >
                    <div data-label={t('Waktu mulai', 'Start time')}>
                      <span>{t('Waktu mulai', 'Start time')}</span>
                      <strong>{formatSessionDate(session.startTime)}</strong>
                    </div>
                    <div data-label={t('Durasi', 'Duration')}>
                      <span>{t('Durasi', 'Duration')}</span>
                      <strong>{formatStopwatch(session.durationSec ?? 0)}</strong>
                    </div>
                    <div data-label={t('Rata-rata detak', 'Avg heart rate')}>
                      <span>{t('Rata-rata detak', 'Avg heart rate')}</span>
                      <strong>{formatNumber(session.avgBpm, 'BPM')}</strong>
                    </div>
                    <div data-label={t('Estimasi kalori terbakar', 'Estimated calories burned')}>
                      <span>{t('Estimasi kalori terbakar', 'Estimated calories burned')}</span>
                      <strong>{formatNumber(session.caloriesKcal, 'kcal')}</strong>
                    </div>
                  </button>
                  {open && (
                    <div className="history-detail">
                      <dl className="detail-grid">
                        <div>
                          <dt>Status</dt>
                          <dd>{STATUS_LABEL[session.status] ?? session.status}</dd>
                        </div>
                        <div>
                          <dt>{t('Selesai', 'Ended')}</dt>
                          <dd>{formatSessionDate(session.endTime)}</dd>
                        </div>
                        <div>
                          <dt>{t('Jarak (estimasi)', 'Distance (est.)')}</dt>
                          <dd>{formatDistance(session.distanceM)}</dd>
                        </div>
                        <div>
                          <dt>{t('BPM maks', 'Max BPM')}</dt>
                          <dd>{formatNumber(session.maxBpm)}</dd>
                        </div>
                        <div>
                          <dt>{t('RPM rata-rata / maks', 'Avg / max RPM')}</dt>
                          <dd>
                            {formatNumber(session.avgRpm)} / {formatNumber(session.maxRpm)}
                          </dd>
                        </div>
                        <div>
                          <dt>{t('Berat profil', 'Profile weight')}</dt>
                          <dd>{formatNumber(session.weightKg, 'kg')}</dd>
                        </div>
                        <div>
                          <dt>{t('Berat sensor rata-rata / maks', 'Sensor weight avg / max')}</dt>
                          <dd>
                            {formatNumber(session.avgWeightKg, 'kg')} / {formatNumber(session.maxWeightKg, 'kg')}
                          </dd>
                        </div>
                        <div>
                          <dt>{t('Skor game', 'Game score')}</dt>
                          <dd>{formatNumber(session.totalScore)}</dd>
                        </div>
                      </dl>
                      <SessionChart sessionId={session.sessionId} />
                    </div>
                  )}
                </article>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
