import PocketBase from 'pocketbase'
import { handleAuthError } from './session'

const pb = new PocketBase(import.meta.env.VITE_POCKETBASE_URL)
pb.autoCancellation(false)

/**
 * Guarda central de sessão: todo erro 401/403 vindo do backend (rotas dos
 * hooks em /backend/v1/hub/*, CRUD direto nas coleções e authRefresh) limpa
 * o authStore. O Root em main.tsx observa o authStore e troca o app pela tela
 * de login sem recarregar a página. Todas as chamadas do SDK passam por
 * `pb.send`, inclusive as dos services do Hub.
 */
const originalSend = pb.send.bind(pb)
pb.send = function sendWithSessionGuard(path, options) {
  return originalSend(path, options).catch((error) => {
    handleAuthError(error)
    throw error
  })
} as typeof pb.send

export default pb
