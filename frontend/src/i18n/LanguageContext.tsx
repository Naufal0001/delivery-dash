import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'

export type Language = 'id' | 'en'

const STORAGE_KEY = 'delivery-dash-lang'

function getInitialLanguage(): Language {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY)
    if (saved === 'id' || saved === 'en') return saved
  } catch {
    // ignore storage errors
  }
  return 'id'
}

type LanguageContextValue = {
  lang: Language
  setLang: (next: Language) => void
  t: (idText: string, enText: string) => string
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'id',
  setLang: () => {},
  t: (idText) => idText,
})

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>(getInitialLanguage)

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  const setLang = useCallback((next: Language) => {
    setLangState(next)
    try {
      window.localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // ignore storage errors
    }
  }, [])

  const t = useCallback(
    (idText: string, enText: string) => (lang === 'id' ? idText : enText),
    [lang],
  )

  return (
    <LanguageContext.Provider value={{ lang, setLang, t }}>
      {children}
    </LanguageContext.Provider>
  )
}

export function useLanguage() {
  return useContext(LanguageContext)
}

export function translateScopeLabel(label: string | null | undefined, lang: Language): string {
  if (!label) return '-'
  if (lang === 'id') return label
  if (label === 'Semua Pengguna (Sistem)') return 'All Users (System)'
  if (label.startsWith('Pengguna: ')) return `User: ${label.slice('Pengguna: '.length)}`
  return label
}

export function translateCoverageNotice(notice: string | null | undefined, lang: Language): string {
  if (!notice) return ''
  if (lang === 'id') return notice

  const noDataMatch = notice.match(/^Belum ada data (.+?) yang tercatat pada periode (\d+) hari terakhir\.$/i)
  if (noDataMatch) {
    const rawTarget = noDataMatch[1].toLowerCase()
    const days = noDataMatch[2]
    const target =
      rawTarget.includes('semua sensor')
        ? 'sensor'
        : rawTarget.includes('bpm') || rawTarget.includes('detak')
          ? 'BPM'
          : rawTarget.includes('rpm') || rawTarget.includes('kayuhan')
            ? 'RPM'
            : rawTarget.includes('weight') || rawTarget.includes('berat')
              ? 'weight'
              : noDataMatch[1]
    return `No ${target} data recorded in the last ${days} ${days === '1' ? 'day' : 'days'}.`
  }

  const partialMatch = notice.match(/^Data di database baru tersedia sejak (.+?)\./i)
  if (partialMatch) {
    return `Database data is only available since ${partialMatch[1]}.`
  }

  return notice
}
