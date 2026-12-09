import { useRef, useState } from 'react'
import { useLanguage } from '../i18n/LanguageContext'
import { Icon } from '../components/Icon'
import { changePasswordApi } from '../services/userService'
import type { UserProfile } from '../types'

export function ProfilePage({
  profile,
  onSave,
  onLogout,
}: {
  profile: UserProfile
  onSave: (profile: UserProfile) => Promise<void>
  onLogout: () => void
}) {
  const { t } = useLanguage()
  const [draft, setDraft] = useState(profile)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const photoInputRef = useRef<HTMLInputElement>(null)
  const today = new Date().toISOString().slice(0, 10)

  const updateField = (field: keyof UserProfile, value: string) => {
    setDraft((current) => ({ ...current, [field]: value }))
    setError('')
    setMessage('')
  }

  const selectPhoto = (file: File | undefined) => {
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError(t('Pilih gambar JPG, PNG, atau WebP.', 'Choose a JPG, PNG, or WebP image.'))
      setMessage('')
      return
    }
    if (file.size > 1024 * 1024) {
      setError(t('Pilih gambar berukuran kurang dari 1 MB.', 'Choose an image smaller than 1 MB.'))
      setMessage('')
      return
    }

    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateField('photo', reader.result)
      }
    }
    reader.onerror = () => {
      setError(t('Gambar yang dipilih tidak dapat dibaca.', 'The selected image could not be read.'))
      setMessage('')
    }
    reader.readAsDataURL(file)
  }

  const save = async () => {
    const weight = Number(draft.weight)
    const height = Number(draft.height)

    if (!draft.weight || !Number.isFinite(weight) || weight <= 0) {
      setError(t('Berat badan harus berupa angka positif.', 'Weight must be a positive number.'))
      setMessage('')
      return
    }
    if (!draft.height || !Number.isFinite(height) || height <= 0) {
      setError(t('Tinggi badan harus berupa angka positif.', 'Height must be a positive number.'))
      setMessage('')
      return
    }
    if (draft.birthDate && draft.birthDate > today) {
      setError(t('Tanggal lahir tidak boleh di masa depan.', 'Date of birth cannot be in the future.'))
      setMessage('')
      return
    }
    if (!draft.name.trim()) {
      setError(t('Nama wajib diisi.', 'Name is required.'))
      setMessage('')
      return
    }

    setSaving(true)
    setError('')
    setMessage('')
    try {
      await onSave({ ...draft, accountType: 'USER' })
      setMessage(t('Profil berhasil disimpan ke server.', 'Profile saved to server.'))
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Gagal menyimpan profil.', 'Failed to save profile.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="profile-page">
      <section className="calculator-intro">
        <div className="calculator-intro__icon">
          <Icon name="profile" size={27} />
        </div>
        <div>
          <h2>{t('Profil Saya', 'My Profile')}</h2>
          <p>
            {t(
              'Data profil disimpan di server dan dipakai untuk menghitung kalori sesi Anda.',
              'Profile data is saved on the server and used to calculate calories for your sessions.',
            )}
          </p>
        </div>
      </section>

      <section className="panel profile-card" aria-labelledby="profile-form-title">
        <div className="panel__header">
          <div>
            <p className="section-kicker">{t('Informasi pengendara', 'Rider information')}</p>
            <h2 id="profile-form-title">{t('Detail profil', 'Profile details')}</h2>
          </div>
          <span className="mission-icon">
            <Icon name="profile" />
          </span>
        </div>

        <div className="profile-photo-editor">
          <span className="profile-photo-editor__preview">
            {draft.photo ? (
              <img alt={t('Pratinjau foto profil', 'Selected profile preview')} src={draft.photo} />
            ) : (
              <Icon name="profile" size={30} />
            )}
          </span>
          <div>
            <strong>{t('Foto profil', 'Profile photo')}</strong>
            <p>{t('JPG, PNG, atau WebP. Ukuran file maksimal 1 MB.', 'JPG, PNG, or WebP. Maximum file size 1 MB.')}</p>
            <button
              className="photo-upload-button"
              onClick={() => photoInputRef.current?.click()}
              type="button"
            >
              {t('Ubah foto profil', 'Change profile photo')}
            </button>
            <input
              accept="image/jpeg,image/png,image/webp"
              className="visually-hidden"
              id="profile-photo"
              onChange={(event) => selectPhoto(event.target.files?.[0])}
              ref={photoInputRef}
              type="file"
            />
          </div>
        </div>

        <div className="profile-form">
          <label htmlFor="profile-name">{t('Nama', 'Name')}</label>
          <input
            id="profile-name"
            onChange={(event) => updateField('name', event.target.value)}
            placeholder={t('Masukkan nama Anda', 'Enter your name')}
            type="text"
            value={draft.name}
          />

          <label htmlFor="profile-email">{t('Alamat email', 'Email address')}</label>
          <input
            aria-readonly="true"
            className="profile-readonly"
            id="profile-email"
            readOnly
            title={t('Email dipakai untuk login dan tidak bisa diubah di sini', 'Email is used for login and cannot be changed here')}
            type="email"
            value={draft.email}
          />

          <label htmlFor="profile-gender">{t('Jenis kelamin', 'Gender')}</label>
          <select
            id="profile-gender"
            onChange={(event) => updateField('gender', event.target.value)}
            value={draft.gender}
          >
            <option value="">{t('Pilih gender', 'Select gender')}</option>
            <option value="L">{t('Laki-laki', 'Male')}</option>
            <option value="P">{t('Perempuan', 'Female')}</option>
          </select>

          <label htmlFor="profile-account-type">{t('Tipe akun', 'Account type')}</label>
          <input
            aria-readonly="true"
            className="profile-readonly"
            id="profile-account-type"
            readOnly
            type="text"
            value={draft.accountType}
          />

          <label htmlFor="profile-birth-date">{t('Tanggal lahir', 'Date of Birth')}</label>
          <input
            id="profile-birth-date"
            max={today}
            onChange={(event) => updateField('birthDate', event.target.value)}
            type="date"
            value={draft.birthDate}
          />

          <div className="profile-form__row">
            <div>
              <label htmlFor="profile-weight">{t('Berat badan (kg)', 'Weight (kg)')}</label>
              <input
                id="profile-weight"
                inputMode="decimal"
                min="0.1"
                onChange={(event) => updateField('weight', event.target.value)}
                placeholder={t('Masukkan berat', 'Enter weight')}
                step="0.1"
                type="number"
                value={draft.weight}
              />
            </div>
            <div>
              <label htmlFor="profile-height">{t('Tinggi badan (cm)', 'Height (cm)')}</label>
              <input
                id="profile-height"
                inputMode="decimal"
                min="0.1"
                onChange={(event) => updateField('height', event.target.value)}
                placeholder={t('Masukkan tinggi', 'Enter height')}
                step="0.1"
                type="number"
                value={draft.height}
              />
            </div>
          </div>
        </div>

        {error && (
          <p className="profile-message profile-message--error" role="alert">
            {error}
          </p>
        )}
        {message && (
          <p className="profile-message profile-message--success" role="status">
            {message}
          </p>
        )}

        <button className="primary-button profile-save" disabled={saving} onClick={save} type="button">
          {saving ? <span className="button-spinner" /> : <Icon name="profile" size={18} />}
          <span>{saving ? t('Menyimpan…', 'Saving…') : t('Simpan Profil', 'Save Profile')}</span>
        </button>
      </section>

      <ChangePasswordCard />

      <section className="panel profile-card" aria-labelledby="logout-section-title">
        <div className="panel__header">
          <div>
            <h2 id="logout-section-title">{t('Sesi Akun', 'Account Session')}</h2>
            <p className="calorie-panel__sub">
              {t('Keluar dari akun DeliveryDash pada perangkat ini.', 'Sign out of your DeliveryDash account on this device.')}
            </p>
          </div>
          <button className="logout-button" onClick={onLogout} type="button">
            <Icon name="logout" size={18} />
            <span>{t('Keluar', 'Logout')}</span>
          </button>
        </div>
      </section>
    </div>
  )
}

function ChangePasswordCard() {
  const { t } = useLanguage()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const submit = async () => {
    setMessage('')
    if (next.length < 6) return setError(t('Password baru minimal 6 karakter.', 'New password must be at least 6 characters.'))
    if (next !== confirm) return setError(t('Konfirmasi password tidak sama.', 'Password confirmation does not match.'))
    setSaving(true)
    setError('')
    try {
      await changePasswordApi(current, next)
      setMessage(t('Password berhasil diganti.', 'Password updated successfully.'))
      setCurrent('')
      setNext('')
      setConfirm('')
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Gagal mengganti password.', 'Failed to update password.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="panel profile-card" aria-labelledby="password-title">
      <div className="panel__header">
        <div>
          <p className="section-kicker">{t('Keamanan', 'Security')}</p>
          <h2 id="password-title">{t('Ubah kata sandi', 'Change password')}</h2>
        </div>
      </div>
      <div className="profile-form">
        <label htmlFor="pw-current">{t('Kata sandi saat ini', 'Current password')}</label>
        <input
          autoComplete="current-password"
          id="pw-current"
          onChange={(e) => setCurrent(e.target.value)}
          type="password"
          value={current}
        />
        <div className="profile-form__row">
          <div>
            <label htmlFor="pw-new">{t('Kata sandi baru', 'New password')}</label>
            <input
              autoComplete="new-password"
              id="pw-new"
              onChange={(e) => setNext(e.target.value)}
              type="password"
              value={next}
            />
          </div>
          <div>
            <label htmlFor="pw-confirm">{t('Konfirmasi kata sandi baru', 'Confirm new password')}</label>
            <input
              autoComplete="new-password"
              id="pw-confirm"
              onChange={(e) => setConfirm(e.target.value)}
              type="password"
              value={confirm}
            />
          </div>
        </div>
      </div>
      {error && (
        <p className="profile-message profile-message--error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="profile-message profile-message--success" role="status">
          {message}
        </p>
      )}
      <button
        className="primary-button profile-save"
        disabled={saving || !current || !next}
        onClick={submit}
        type="button"
      >
        <span>{saving ? t('Menyimpan…', 'Saving…') : t('Perbarui Kata Sandi', 'Update Password')}</span>
      </button>
    </section>
  )
}