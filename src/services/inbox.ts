import pb from '@/lib/pocketbase/client'

/** Conversa como o hook hub_inbox.js devolve (dados do contato já expandidos). */
export interface ConversationRow {
  id: string
  status: 'open' | 'pending' | 'resolved' | string
  contact_id: string
  contact_name: string
  contact_phone: string
  contact_email: string
  contact_company: string
  contact_opt_in: boolean
  instance_name: string
  assignee: string
  assignee_name: string
  last_message_preview: string
  last_message_at: string | null
  last_message_from_customer: boolean
  unread: number
  created: string
}

export interface InboxMessageRow {
  id: string
  direction: 'in' | 'out' | string
  kind: 'text' | 'image' | 'document' | 'audio' | 'video' | string
  body: string
  media_url: string
  media_name: string
  status: string
  simulated: boolean
  author_id: string
  sent_at: string | null
  created: string
}

export interface InboxNoteRow {
  id: string
  body: string
  author_id: string
  author_name: string
  created: string
}

export interface ThreadResult {
  conversation: ConversationRow
  messages: InboxMessageRow[]
  notes: InboxNoteRow[]
}

const BASE = '/backend/v1/hub/inbox'

/** Lista de conversas do workspace, mais recentes primeiro. */
export async function listConversations(): Promise<ConversationRow[]> {
  const r = await pb.send(`${BASE}/conversations`, { method: 'GET' })
  return (r as { items: ConversationRow[] }).items
}

/** Thread: mensagens mais recentes primeiro (limit/offset), inclui notas internas. */
export async function fetchThread(
  conversationId: string,
  page = 1,
  perPage = 50,
): Promise<ThreadResult> {
  const offset = (page - 1) * perPage
  const q = new URLSearchParams({ limit: String(perPage), offset: String(offset) })
  return pb.send(
    `${BASE}/conversations/${encodeURIComponent(conversationId)}/thread?${q.toString()}`,
    { method: 'GET' },
  ) as Promise<ThreadResult>
}

/** Envia mensagem de texto (simulada) na conversa; o hook atualiza a prévia. */
export async function sendInboxMessage(conversationId: string, body: string): Promise<void> {
  await pb.send(`${BASE}/conversations/${encodeURIComponent(conversationId)}/messages`, {
    method: 'POST',
    body: { body },
  })
}

/** Muda o status da conversa (open/pending/resolved). */
export async function setConversationStatus(
  conversationId: string,
  status: 'open' | 'pending' | 'resolved',
): Promise<void> {
  await pb.send(`${BASE}/conversations/${encodeURIComponent(conversationId)}/status`, {
    method: 'POST',
    body: { status },
  })
}

/** Cria nota interna (não aparece como mensagem do chat). */
export async function createInternalNote(conversationId: string, body: string): Promise<void> {
  await pb.send(`${BASE}/conversations/${encodeURIComponent(conversationId)}/notes`, {
    method: 'POST',
    body: { body },
  })
}

/** Atribui (ou limpa, com null) o atendente responsável pela conversa. */
export async function assignConversation(
  conversationId: string,
  assignee: string | null,
): Promise<void> {
  await pb.send(`${BASE}/conversations/${encodeURIComponent(conversationId)}/assign`, {
    method: 'POST',
    body: { assignee },
  })
}

/** Marca a conversa como lida (zera não lidas). */
export async function markConversationRead(conversationId: string): Promise<void> {
  await pb.send(`${BASE}/conversations/${encodeURIComponent(conversationId)}/read`, {
    method: 'POST',
  })
}
