import { useState } from 'react'

/** Copia texto para a área de transferência e devolve true se conseguiu. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Fallback (permissões negadas / http não seguro): seleção manual.
    try {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      const ok = document.execCommand('copy')
      document.body.removeChild(ta)
      return ok
    } catch {
      return false
    }
  }
}

/** Botão "Copiar" com feedback temporário ("Copiado!"). */
export function CopyButton({ text, label = 'Copiar' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false)
  return (
    <button
      type="button"
      className="btn ghost sm"
      onClick={async () => {
        const ok = await copyText(text)
        if (ok) {
          setDone(true)
          window.setTimeout(() => setDone(false), 1800)
        }
      }}
    >
      {done ? 'Copiado!' : label}
    </button>
  )
}
