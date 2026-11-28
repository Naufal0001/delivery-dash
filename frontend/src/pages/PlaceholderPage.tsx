import { Icon } from '../components/Icon'

export function PlaceholderPage({
  page,
  onBack,
}: {
  page: string
  onBack: () => void
}) {
  return (
    <div className="placeholder-page">
      <span className="placeholder-page__icon">
        <Icon name="dashboard" size={30} />
      </span>
      <p className="section-kicker">Prototype destination</p>
      <h2>{page}</h2>
      <p>Halaman ini belum diaktifkan. Silakan kembali ke IoT Control Room.</p>
      <button className="secondary-button" onClick={onBack} type="button">
        Back to Control Room
      </button>
    </div>
  )
}
