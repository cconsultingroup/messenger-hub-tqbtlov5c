import { useEffect, useState } from 'react'

export type HubTheme = 'light' | 'dark'

const STORAGE_KEY = 'hub-theme'

function initialTheme(): HubTheme {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'dark' || saved === 'light') return saved
  } catch {
    // Armazenamento indisponível: cai na preferência do sistema.
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

/** Modo claro/escuro: grava data-theme (usado por messenger.css) e color-scheme. */
export function useHubTheme() {
  const [theme, setTheme] = useState<HubTheme>(initialTheme)

  useEffect(() => {
    const el = document.documentElement
    el.dataset.theme = theme
    el.style.colorScheme = theme
    try {
      localStorage.setItem(STORAGE_KEY, theme)
    } catch {
      // Sem persistência: o tema vale só para esta sessão.
    }
  }, [theme])

  return { theme, toggle: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')) }
}
