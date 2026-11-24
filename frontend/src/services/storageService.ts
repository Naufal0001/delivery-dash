/**
 * Penyimpanan lokal browser. Data utama (profil, riwayat sesi) sekarang di server;
 * yang tersisa di sini hanya foto profil (belum ada penyimpanan file di backend).
 */
const photoKey = (email: string) => `deliverydash.photo.${email}`

/** Kunci lama yang sudah tidak dipakai: dibersihkan agar tidak membingungkan. */
const LEGACY_KEYS = (email: string) => [
  `deliverydash.profile.${email}`,
  `deliverydash.sessions.${email}`,
  'deliverydash.session',
]

export function loadPhoto(email: string): string {
  try {
    const legacy = localStorage.getItem(`deliverydash.profile.${email}`)
    const migrated = legacy ? (JSON.parse(legacy).photo as string | undefined) : undefined
    const photo = localStorage.getItem(photoKey(email)) ?? migrated ?? ''
    if (migrated && !localStorage.getItem(photoKey(email))) savePhoto(email, migrated)
    LEGACY_KEYS(email).forEach((key) => localStorage.removeItem(key))
    return photo
  } catch {
    return ''
  }
}

export function savePhoto(email: string, photo: string): void {
  try {
    if (photo) localStorage.setItem(photoKey(email), photo)
    else localStorage.removeItem(photoKey(email))
  } catch {
    // Kuota localStorage penuh: foto tidak tersimpan, tidak fatal
  }
}
