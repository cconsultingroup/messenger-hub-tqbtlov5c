import { useCallback, useEffect, useState } from 'react'
import { isAuthError } from '@/lib/pocketbase/session'
import {
  type CampaignRow,
  type CreateCampaignInput,
  type CreateCampaignResult,
  cancelCampaign,
  createCampaign,
  listCampaigns,
  pauseCampaign,
  resumeCampaign,
} from '@/services/campaigns'

const LOAD_ERROR = 'Não foi possível carregar as campanhas. Tente novamente.'

/**
 * Carrega as campanhas do workspace e expõe as mutações (criar, pausar,
 * retomar, cancelar) com estados de loading/erro. Padrão use-hub-data: um
 * reload para depois de cada alteração e o 401/403 tratado pela guarda
 * central de sessão (aqui só sinalizamos para não mostrar "tente novamente").
 *
 * Nenhuma página usa este hook ainda — a UI de Campanhas é a fase 4.
 */
export function useCampaigns() {
  const [campaigns, setCampaigns] = useState<CampaignRow[]>([])
  const [loading, setLoading] = useState(true)
  const [acting, setActing] = useState(false)
  const [error, setError] = useState('')
  const [authError, setAuthError] = useState(false)

  const reload = useCallback(async () => {
    setLoading(true)
    try {
      setCampaigns(await listCampaigns())
      setError('')
      setAuthError(false)
    } catch (e) {
      if (isAuthError(e)) {
        // A guarda central já limpou o authStore; o Root troca o app pela
        // tela de login — aqui só sinalizamos.
        setAuthError(true)
        setError('Sua sessão expirou. Entre novamente para continuar.')
      } else {
        setAuthError(false)
        setError(LOAD_ERROR)
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    reload()
  }, [reload])

  /** Executa uma mutação e recarrega a lista no sucesso. */
  const mutate = useCallback(
    async (fn: () => Promise<unknown>): Promise<boolean> => {
      setActing(true)
      try {
        await fn()
        await reload()
        return true
      } catch (e) {
        if (isAuthError(e)) {
          setAuthError(true)
          setError('Sua sessão expirou. Entre novamente para continuar.')
        } else {
          setError('Não foi possível concluir a operação. Tente novamente.')
        }
        return false
      } finally {
        setActing(false)
      }
    },
    [reload],
  )

  const create = useCallback(
    (input: CreateCampaignInput): Promise<CreateCampaignResult | null> =>
      (async () => {
        setActing(true)
        try {
          const result = await createCampaign(input)
          await reload()
          return result
        } catch (e) {
          if (isAuthError(e)) {
            setAuthError(true)
            setError('Sua sessão expirou. Entre novamente para continuar.')
          } else {
            setError('Não foi possível criar a campanha. Verifique os dados e tente novamente.')
          }
          return null
        } finally {
          setActing(false)
        }
      })(),
    [reload],
  )

  const pause = useCallback((id: string) => mutate(() => pauseCampaign(id)), [mutate])
  const resume = useCallback((id: string) => mutate(() => resumeCampaign(id)), [mutate])
  const cancel = useCallback((id: string) => mutate(() => cancelCampaign(id)), [mutate])

  return { campaigns, loading, acting, error, authError, reload, create, pause, resume, cancel }
}
