import { useLanguage } from '../i18n/LanguageContext'
import type { SessionSummary } from '../types'
import { formatNumber, formatSessionDate, formatStopwatch } from '../utils/formatters'
import { Icon } from './Icon'

export function RecentActivity({ session }: { session: SessionSummary | null }) {
  const { t } = useLanguage()

  const fields = session
    ? [
        [t('Waktu mulai', 'Start time'), formatSessionDate(session.startTime)],
        [t('Durasi', 'Duration'), formatStopwatch(session.durationSec ?? 0)],
        [t('Rata-rata detak jantung', 'Average heart rate'), formatNumber(session.avgBpm, 'BPM')],
        [t('Rata-rata berat', 'Average weight'), formatNumber(session.avgWeightKg ?? session.weightKg, 'kg')],
        [t('Estimasi kalori terbakar', 'Estimated calories burned'), formatNumber(session.caloriesKcal, 'kcal')],
      ]
    : [
        [t('Waktu mulai', 'Start time'), '--'],
        [t('Durasi', 'Duration'), '--'],
        [t('Rata-rata detak jantung', 'Average heart rate'), '--'],
        [t('Rata-rata berat', 'Average weight'), '--'],
        [t('Estimasi kalori terbakar', 'Estimated calories burned'), '--'],
      ]

  return (
    <section className="panel recent-activity" aria-labelledby="recent-title">
      <div className="panel__header">
        <div>
          <h2 id="recent-title">{t('Aktivitas Terkini', 'Recent Activity')}</h2>
        </div>
        <span className="subtle-chip">{t('Sesi terakhir', 'Latest session')}</span>
      </div>
      {!session && (
        <div className="empty-state">
          <span className="empty-state__icon">
            <Icon name="calendar" size={27} />
          </span>
          <div>
            <h3>{t('Belum ada aktivitas bersepeda', 'No cycling activity yet')}</h3>
            <p>{t('Selesaikan sesi pertama Anda untuk melihat progres di sini.', 'Complete your first session to see your progress here.')}</p>
          </div>
        </div>
      )}
      <div className="activity-fields" aria-label={t('Detail sesi', 'Session fields')}>
        {fields.map(([label, value]) => (
          <div className="activity-field" key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
    </section>
  )
}
