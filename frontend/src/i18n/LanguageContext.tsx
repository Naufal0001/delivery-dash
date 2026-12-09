import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'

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
