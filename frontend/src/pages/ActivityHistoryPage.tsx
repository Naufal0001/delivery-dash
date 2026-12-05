import { useState } from 'react'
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
          <p className="section-kicker">Completed workouts</p>
          <h2>Activity History</h2>
          <p>Semua sesi tersimpan di server, termasuk sesi yang dimainkan lewat game Unity.</p>
        </div>
      </section>

      <section className="panel history-panel" aria-labelledby="history-list-title">
        <div className="panel__header">
          <div>
            <p className="section-kicker">Session records</p>
            <h2 id="history-list-title">Your sessions</h2>
          </div>
          <div className="panel__actions">
            <span className="subtle-chip">
              {sessions.length} {sessions.length === 1 ? 'session' : 'sessions'}
            </span>
            <button className="ghost-button" disabled={refreshing} onClick={refresh} type="button">
              {refreshing ? 'Memuat…' : 'Refresh'}
            </button>
          </div>
        </div>

        {sessions.length === 0 ? (
          <div className="empty-state history-empty">
            <span className="empty-state__icon">
              <Icon name="history" size={27} />
            </span>
            <div>
              <h3>No completed sessions</h3>
              <p>Start and stop a workout from the Dashboard to add it here.</p>
            </div>
          </div>
        ) : (
          <div className="history-list">
            <div className="history-list__header" aria-hidden="true">
              <span>Start time</span>
              <span>Duration</span>
              <span>Avg heart rate</span>
              <span>Estimated calories burned</span>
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
                    <div data-label="Start time">
                      <span>Start time</span>
                      <strong>{formatSessionDate(session.startTime)}</strong>
                    </div>
                    <div data-label="Duration">
                      <span>Duration</span>
                      <strong>{formatStopwatch(session.durationSec ?? 0)}</strong>
                    </div>
                    <div data-label="Avg heart rate">
                      <span>Avg heart rate</span>
                      <strong>{formatNumber(session.avgBpm, 'BPM')}</strong>
                    </div>
                    <div data-label="Estimated calories burned">
                      <span>Estimated calories burned</span>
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
                          <dt>Selesai</dt>
                          <dd>{formatSessionDate(session.endTime)}</dd>
                        </div>
                        <div>
                          <dt>Jarak (estimasi)</dt>
                          <dd>{formatDistance(session.distanceM)}</dd>
                        </div>
                        <div>
                          <dt>BPM maks</dt>
                          <dd>{formatNumber(session.maxBpm)}</dd>
                        </div>
                        <div>
                          <dt>RPM rata-rata / maks</dt>
                          <dd>
                            {formatNumber(session.avgRpm)} / {formatNumber(session.maxRpm)}
                          </dd>
                        </div>
                        <div>
                          <dt>Weight profil</dt>
                          <dd>{formatNumber(session.weightKg, 'kg')}</dd>
                        </div>
                        <div>
                          <dt>Weight sensor rata-rata / maks</dt>
                          <dd>
                            {formatNumber(session.avgWeightKg, 'kg')} / {formatNumber(session.maxWeightKg, 'kg')}
                          </dd>
                        </div>
                        <div>
                          <dt>Skor game</dt>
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
