import { useCallback, useEffect, useState } from 'react'
import { fetchHubData } from '@/services/hub'
import { isAuthError } from '@/lib/pocketbase/session'
import type { HubData } from '@/lib/hub/types'

/** Carrega todos os dados do Hub e expõe um reload para depois de cada alteração. */
export function useHubData() {
  const [data, setData] = useState<HubData | null>(null)
  const [error, setError] = useState('')
  const [authError, setAuthError] = useState(false)
  const [loading, setLoading] = useState(true)

  const reload = useCallback(async () => {
    setLoading(true)
    try {
      setData(await fetchHubData())
      setError('')
      setAuthError(false)
    } catch (e) {
      if (isAuthError(e)) {
        // A sessão foi invalidada (401/403): a guarda central já limpou o
        // authStore e o Root troca o app pela tela de login — aqui só
        // sinalizamos para não exibir "tente novamente".
        setAuthError(true)
        setError('Sua sessão expirou. Entre novamente para continuar.')
      } else {
        setAuthError(false)
        setError('Não foi possível carregar os dados. Tente novamente.')
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    reload()
  }, [reload])

  return { data, error, authError, loading, reload }
}
