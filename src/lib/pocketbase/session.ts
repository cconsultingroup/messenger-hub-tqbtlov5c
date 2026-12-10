import pb from '@/lib/pocketbase/client'
import type { ClientResponseError } from 'pocketbase'

let redirecting = false

/** Verdadeiro para erros de autenticação/permissão (401/403). */
export function isAuthError(error: unknown): boolean {
  const status =
    error && typeof error === 'object' && 'status' in error
      ? (error as { status?: unknown }).status
      : undefined
  return status === 401 || status === 403
}

/**
 * Ponto central de tratamento de sessão.
 *
 * Qualquer resposta 401/403 do backend significa que o token atual não vale
 * mais (expirado ou sem permissão): limpamos a sessão e mostramos a tela de
 * login. Todos os serviços (hub, inbox, conexões, MCP, campanhas) passam por
 * `pb.send`, então essa guarda vale para o app inteiro sem repetição por página.
 *
 * O Root (main.tsx) observa o authStore e troca o conteúdo pela tela de login
 * assim que a sessão é limpa — sem recarregar a página.
 */
export function handleAuthError(error: unknown): void {
  if (isAuthError(error) && pb.authStore.isValid) {
    pb.authStore.clear()
  }
}

/**
 * Reage a mudanças do authStore: quando a sessão é limpa com um usuário antes
 * presente (logout forçado por 401/403), navega para a tela de login uma única
 * vez, sem recarregar a página. Retorna a função para parar de observar.
 */
export function watchSession(onSessionLost: () => void): () => void {
  let hadUser = pb.authStore.isValid
  return pb.authStore.onChange(() => {
    const hasUser = pb.authStore.isValid
    if (hadUser && !hasUser) {
      hadUser = false
      if (!redirecting) {
        redirecting = true
        try {
          onSessionLost()
        } finally {
          redirecting = false
        }
      }
    } else if (hasUser) {
      hadUser = true
      redirecting = false
    }
  })
}

export type { ClientResponseError }
