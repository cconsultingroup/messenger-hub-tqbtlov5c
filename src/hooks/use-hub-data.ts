import { useCallback, useEffect, useState } from 'react'
import { fetchHubData } from '@/services/hub'
import type { HubData } from '@/lib/hub/types'

/** Carrega todos os dados do Hub e expõe um reload para depois de cada alteração. */
export function useHubData() {
  const [data, setData] = useState<HubData | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  const reload = useCallback(async () => {
    setLoading(true)
    try {
      setData(await fetchHubData())
      setError('')
    } catch {
      setError('Não foi possível carregar os dados. Tente novamente.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    reload()
  }, [reload])

  return { data, error, loading, reload }
}
