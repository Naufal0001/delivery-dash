import { estimateRideApi } from '../services/sessionService'
import { useEffect, useState } from 'react'
import { useLanguage } from '../i18n/LanguageContext'
import { Icon } from '../components/Icon'
import type { UserProfile } from '../types'
import {
  calculateAge,
  formatRideTime,
} from '../utils/formatters'

export function CalorieCalculatorPage({ profile }: { profile: UserProfile }) {
  const { lang, t } = useLanguage()
  const [calories, setCalories] = useState('')
  const [bpm, setBpm] = useState('')
  const [loading, setLoading] = useState(false)
  const [age, setAge] = useState(() => calculateAge(profile.birthDate))
  const [estimateResult, setResult] = useState<{ age: string; seconds: number } | null>(null)
  const result = estimateResult?.age === age ? estimateResult.seconds : null

  useEffect(() => {
    let timer: number
    const refreshAge = () => {
      window.clearTimeout(timer)
      setAge(calculateAge(profile.birthDate))
      const midnight = new Date()
      midnight.setHours(24, 0, 0, 0)
      timer = window.setTimeout(refreshAge, Math.max(1, midnight.getTime() - Date.now()))
    }
    refreshAge()
    document.addEventListener('visibilitychange', refreshAge)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', refreshAge)
    }
  }, [profile.birthDate])

  const [error, setError] = useState('')

  const calculate = async () => {
    if (loading) return
    const targetCalories = Number(calories)
    const pulse = Number(bpm)

    if (!calories || !Number.isFinite(targetCalories) || targetCalories <= 0) {
      setError(t('Masukkan target kalori lebih dari nol.', 'Enter a calorie target greater than zero.'))
      setResult(null)
      return
    }

    if (targetCalories > 10000) {
      setError(t('Masukkan target kalori maksimal 10.000.', 'Enter a calorie target of 10,000 or less.'))
      setResult(null)
      return
    }

    if (!Number.isInteger(pulse) || pulse < 90 || pulse > 200) {
      setError(t('Masukkan BPM bulat antara 90 dan 200.', 'Enter a whole number from 90 to 200 BPM.'))
      return
    }

    setLoading(true)
    setResult(null)
    setError('')
    try {
      const estimate = await estimateRideApi(targetCalories, pulse)
      if (estimate.method === 'NO_PROFILE') {
        setError(t('Lengkapi berat badan, tanggal lahir, dan jenis kelamin di profil.', 'Add weight, birth date, and sex to your profile.'))
      } else if (!estimate.durationSec) {
        setError(t('Keytel tidak menghasilkan estimasi positif untuk data ini.', 'Keytel returned no positive estimate for these inputs.'))
      } else {
        setResult({ age, seconds: estimate.durationSec })
      }
    } catch {
      setError(t('Estimasi gagal dimuat. Coba lagi.', 'Could not load the estimate. Try again.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="calculator-page calculator-page--single">
      <section className="calculator-profile" aria-labelledby="calculator-profile-title">
        <div>
          <p className="section-kicker">{t('Profil pengendara tersimpan', 'Saved rider profile')}</p>
          <h2 id="calculator-profile-title">{t('Data Anda', 'Your data')}</h2>
        </div>
        <div className="calculator-profile__grid">
          {[
            [t('Nama', 'Name'), profile.name || '-'],
            [t('Usia', 'Age'), age],
            [t('Berat (kg)', 'Weight (kg)'), profile.weight || '-'],
            [t('Jenis kelamin', 'Sex'), profile.gender === 'L' || profile.gender === 'M'
              ? t('Laki-laki', 'Male') : profile.gender === 'P' || profile.gender === 'F' ? t('Perempuan', 'Female') : '-'],
          ].map(([label, value]) => (
            <div key={label}>
              <span>{label}</span>
              <strong>{value}</strong>
            </div>
          ))}
        </div>
      </section>

      <div className="calculator-layout">
        <section className="panel calculator-card" aria-labelledby="calculator-form-title">
          <div className="panel__header">
            <div>
              <p className="section-kicker">{t('Target kalori', 'Target calories')}</p>
              <h2 id="calculator-form-title">{t('Atur target Anda', 'Set your goal')}</h2>
            </div>
            <span className="mission-icon">
              <Icon name="score" />
            </span>
          </div>

          <label className="calculator-label" htmlFor="calorie-target">
            {t('Kalori yang ingin dibakar', 'Calories to burn')}
          </label>
          <div className={`calculator-input-wrap ${error ? 'calculator-input-wrap--error' : ''}`}>
            <input
              aria-describedby={error ? 'calculator-error' : 'calculator-help'}
              disabled={loading}
              id="calorie-target"
              inputMode="decimal"
              max="10000"
              min="1"
              onChange={(event) => {
                setCalories(event.target.value)
                if (error) setError('')
                if (result !== null) setResult(null)
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') calculate()
              }}
              placeholder={t('misal 300', 'e.g. 300')}
              step="1"
              type="number"
              value={calories}
            />
            <span>kcal</span>
          </div>

          <label className="calculator-label calculator-label--bpm" htmlFor="average-bpm">
            {t('Perkiraan rata-rata detak jantung', 'Expected average heart rate')}
          </label>
          <div className={`calculator-input-wrap ${error ? 'calculator-input-wrap--error' : ''}`}>
            <input
              aria-describedby={error ? 'calculator-error' : 'calculator-help'}
              disabled={loading}
              id="average-bpm"
              inputMode="numeric"
              min="90"
              max="200"
              onChange={(event) => {
                setBpm(event.target.value)
                setError('')
                setResult(null)
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') calculate()
              }}
              placeholder={t('misal 140', 'e.g. 140')}
              type="number"
              value={bpm}
            />
            <span>BPM</span>
          </div>

          {error ? (
            <p className="calculator-message calculator-message--error" id="calculator-error" role="alert">
              {error}
            </p>
          ) : (
            <p className="calculator-message" id="calculator-help">
              {t('Gunakan perkiraan BPM rata-rata saat mengayuh (90–200).', 'Enter your expected average BPM while cycling (90–200).')}
            </p>
          )}

          <button className="primary-button calculator-button" disabled={loading} onClick={calculate} type="button">
            <Icon name="calculator" size={19} />
            <span>{loading ? t('Menghitung…', 'Calculating…') : t('Hitung', 'Calculate')}</span>
            <Icon name="chevron" size={17} />
          </button>
        </section>

        <section
          aria-live="polite"
          className={`calculator-result ${result !== null ? 'calculator-result--ready' : ''}`}
        >
          <p className="section-kicker">{t('Estimasi waktu bersepeda', 'Estimated ride time')}</p>
          {result !== null ? (
            <>
              <div className="calculator-result__time">
                <Icon name="time" size={24} />
                <strong>{formatRideTime(result)}</strong>
              </div>
              <p>
                {lang === 'id' ? (
                  <>
                    Estimasi untuk <strong>{Number(calories).toLocaleString("id-ID")} kcal</strong> dengan
                    detak jantung rata-rata <strong>{bpm} BPM</strong>.
                  </>
                ) : (
                  <>
                    Estimate for <strong>{Number(calories).toLocaleString("en-US")} kcal</strong> at
                    an average heart rate of <strong>{bpm} BPM</strong>.
                  </>
                )}
              </p>
            </>
          ) : (
            <>
              <div className="calculator-result__empty">
                <Icon name="time" size={27} />
                <span>{t('Estimasi Anda akan muncul di sini', 'Your estimate will appear here')}</span>
              </div>
              <p>
                {t(
                  'Masukkan target kalori dan rata-rata BPM, lalu pilih Hitung untuk melihat estimasi.',
                  'Enter a calorie target and average BPM, then select Calculate to see the estimate.',
                )}
              </p>
            </>
          )}
          <div className="calculator-assumption">
            <span className="status-dot status-dot--neutral" />
            <p>
              {t(
                'Keytel menggunakan detak jantung, berat badan, usia, dan jenis kelamin. Durasi hanya mencakup waktu aktif.',
                'Keytel uses heart rate, weight, age, and sex. The duration covers active cycling time only.',
              )}
            </p>
          </div>
        </section>
      </div>
    </div>
  )
}