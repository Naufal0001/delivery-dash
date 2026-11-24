import { useRef, useState } from 'react'
import { Icon } from '../components/Icon'
import { changePasswordApi } from '../services/userService'
import type { UserProfile } from '../types'

export function ProfilePage({
  profile,
  onSave,
}: {
  profile: UserProfile
  onSave: (profile: UserProfile) => Promise<void>
}) {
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
      setError('Choose a JPG, PNG, or WebP image.')
      setMessage('')
      return
    }
    if (file.size > 1024 * 1024) {
      setError('Choose an image smaller than 1 MB.')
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
      setError('The selected image could not be read.')
      setMessage('')
    }
    reader.readAsDataURL(file)
  }

  const save = async () => {
    const weight = Number(draft.weight)
    const height = Number(draft.height)

    if (!draft.weight || !Number.isFinite(weight) || weight <= 0) {
      setError('Weight must be a positive number.')
      setMessage('')
      return
    }
    if (!draft.height || !Number.isFinite(height) || height <= 0) {
      setError('Height must be a positive number.')
      setMessage('')
      return
    }
    if (draft.birthDate && draft.birthDate > today) {
      setError('Date of birth cannot be in the future.')
      setMessage('')
      return
    }
    if (!draft.name.trim()) {
      setError('Name is required.')
      setMessage('')
      return
    }

    setSaving(true)
    setError('')
    setMessage('')
    try {
      await onSave({ ...draft, accountType: 'USER' })
      setMessage('Profile saved to server.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile.')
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
          <p className="section-kicker">Personal details</p>
          <h2>My Profile</h2>
          <p>Data profil disimpan di server dan dipakai untuk menghitung kalori sesi Anda.</p>
        </div>
      </section>

      <section className="panel profile-card" aria-labelledby="profile-form-title">
        <div className="panel__header">
          <div>
            <p className="section-kicker">Rider information</p>
            <h2 id="profile-form-title">Profile details</h2>
          </div>
          <span className="mission-icon">
            <Icon name="profile" />
          </span>
        </div>

        <div className="profile-photo-editor">
          <span className="profile-photo-editor__preview">
            {draft.photo ? (
              <img alt="Selected profile preview" src={draft.photo} />
            ) : (
              <Icon name="profile" size={30} />
            )}
          </span>
          <div>
            <strong>Profile photo</strong>
            <p>JPG, PNG, or WebP. Maximum file size 1 MB.</p>
            <button
              className="photo-upload-button"
              onClick={() => photoInputRef.current?.click()}
              type="button"
            >
              Change profile photo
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
          <label htmlFor="profile-name">Name</label>
          <input
            id="profile-name"
            onChange={(event) => updateField('name', event.target.value)}
            placeholder="Enter your name"
            type="text"
            value={draft.name}
          />

          <label htmlFor="profile-email">Email address</label>
          <input
            aria-readonly="true"
            className="profile-readonly"
            id="profile-email"
            readOnly
            title="Email dipakai untuk login dan tidak bisa diubah di sini"
            type="email"
            value={draft.email}
          />

          <label htmlFor="profile-gender">Gender</label>
          <select
            id="profile-gender"
            onChange={(event) => updateField('gender', event.target.value)}
            value={draft.gender}
          >
            <option value="">Pilih gender</option>
            <option value="L">Laki-laki</option>
            <option value="P">Perempuan</option>
          </select>

          <label htmlFor="profile-account-type">Account type</label>
          <input
            aria-readonly="true"
            className="profile-readonly"
            id="profile-account-type"
            readOnly
            type="text"
            value={draft.accountType}
          />

          <label htmlFor="profile-birth-date">Date of Birth</label>
          <input
            id="profile-birth-date"
            max={today}
            onChange={(event) => updateField('birthDate', event.target.value)}
            type="date"
            value={draft.birthDate}
          />

          <div className="profile-form__row">
            <div>
              <label htmlFor="profile-weight">Weight (kg)</label>
              <input
                id="profile-weight"
                inputMode="decimal"
                min="0.1"
                onChange={(event) => updateField('weight', event.target.value)}
                placeholder="Enter weight"
                step="0.1"
                type="number"
                value={draft.weight}
              />
            </div>
            <div>
              <label htmlFor="profile-height">Height (cm)</label>
              <input
                id="profile-height"
                inputMode="decimal"
                min="0.1"
                onChange={(event) => updateField('height', event.target.value)}
                placeholder="Enter height"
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
          <span>{saving ? 'Saving…' : 'Save Profile'}</span>
        </button>
      </section>

      <ChangePasswordCard />
    </div>
  )
}

function ChangePasswordCard() {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const submit = async () => {
    setMessage('')
    if (next.length < 6) return setError('Password baru minimal 6 karakter.')
    if (next !== confirm) return setError('Konfirmasi password tidak sama.')
    setSaving(true)
    setError('')
    try {
      await changePasswordApi(current, next)
      setMessage('Password berhasil diganti.')
      setCurrent('')
      setNext('')
      setConfirm('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengganti password.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="panel profile-card" aria-labelledby="password-title">
      <div className="panel__header">
        <div>
          <p className="section-kicker">Security</p>
          <h2 id="password-title">Change password</h2>
        </div>
      </div>
      <div className="profile-form">
        <label htmlFor="pw-current">Current password</label>
        <input
          autoComplete="current-password"
          id="pw-current"
          onChange={(e) => setCurrent(e.target.value)}
          type="password"
          value={current}
        />
        <div className="profile-form__row">
          <div>
            <label htmlFor="pw-new">New password</label>
            <input
              autoComplete="new-password"
              id="pw-new"
              onChange={(e) => setNext(e.target.value)}
              type="password"
              value={next}
            />
          </div>
          <div>
            <label htmlFor="pw-confirm">Confirm new password</label>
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
        <span>{saving ? 'Saving…' : 'Update Password'}</span>
      </button>
    </section>
  )
}