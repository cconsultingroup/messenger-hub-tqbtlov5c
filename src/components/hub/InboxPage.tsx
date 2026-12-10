import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  CheckCheck,
  FileText,
  ImageIcon,
  Mic,
  Send,
  StickyNote,
  UserRound,
  Video,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { PageHeader, FormError, INPUT_CLASS, EmptyState } from './common'
import { formatPhoneDisplay } from '@/lib/hub/phone'
import { formatDateBR } from '@/lib/hub/format'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import type { HubData } from '@/lib/hub/types'
import type { HubUser, Tag } from '@/lib/hub/types'
import { TagChip } from './common'
import {
  assignConversation,
  createInternalNote,
  fetchThread,
  listConversations,
  markConversationRead,
  sendInboxMessage,
  setConversationStatus,
  type ConversationRow,
  type InboxMessageRow,
  type InboxNoteRow,
} from '@/services/inbox'

type StatusFilter = 'all' | 'open' | 'pending' | 'resolved'

const STATUS_LABEL: Record<string, string> = {
  open: 'Aberta',
  pending: 'Pendente',
  resolved: 'Resolvida',
}

const STATUS_STYLE: Record<string, string> = {
  open: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200',
  pending: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200',
  resolved: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200',
}

const QUICK_REPLIES: { shortcut: string; label: string; body: string }[] = [
  {
    shortcut: '/obrigado',
    label: 'Encerramento',
    body: 'Obrigado pelo contato! Qualquer dúvida, estou à disposição. 👍',
  },
  {
    shortcut: '/pix',
    label: 'Cobrança / PIX',
    body: 'Segue o código PIX para pagamento. Validado por 24 horas.',
  },
  {
    shortcut: '/aguarde',
    label: 'Aguarde',
    body: 'Um momento, por favor — já retorno com mais informações.',
  },
  {
    shortcut: '/horario',
    label: 'Horário',
    body: 'Nosso atendimento funciona de segunda a sexta, das 8h às 18h (Recife).',
  },
]

interface ThreadMessage extends InboxMessageRow {
  _atMs: number
}

function atMsOf(m: { sent_at?: string | null; created: string }): number {
  const raw = m.sent_at || m.created
  if (!raw) return 0
  const t = new Date(raw.replace(' ', 'T')).getTime()
  return Number.isNaN(t) ? 0 : t
}

function timeBR(ms: number): string {
  if (!ms) return ''
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Recife',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ms))
}

function kindIcon(kind: string) {
  switch (kind) {
    case 'image':
      return ImageIcon
    case 'document':
      return FileText
    case 'audio':
      return Mic
    case 'video':
      return Video
    default:
      return null
  }
}

function Avatar({ name }: { name: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('')
  return (
    <span
      aria-hidden="true"
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-2)] text-xs font-semibold text-[var(--muted)]"
    >
      {initials || <UserRound className="h-4 w-4" />}
    </span>
  )
}

function MessageBubble({ m }: { m: ThreadMessage }) {
  const out = m.direction === 'out'
  const Icon = kindIcon(m.kind)
  return (
    <div className={cn('flex', out ? 'justify-end' : 'justify-start')}>
      <div
        className={cn(
          'max-w-[75%] rounded-2xl px-3.5 py-2 text-sm shadow-sm',
          out
            ? 'rounded-br-sm bg-emerald-600 text-white'
            : 'rounded-bl-sm bg-[var(--surface-2)] text-[var(--text)]',
        )}
      >
        {m.kind !== 'text' && (
          <p
            className={cn(
              'mb-1 flex items-center gap-1.5 text-xs font-medium',
              out ? 'text-emerald-50' : 'text-[var(--muted)]',
            )}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            {m.media_name || 'Anexo'}
          </p>
        )}
        {m.body && <p className="whitespace-pre-wrap break-words">{m.body}</p>}
        <p
          className={cn(
            'mt-1 flex items-center justify-end gap-1 text-[10px]',
            out ? 'text-emerald-100' : 'text-[var(--muted)]',
          )}
        >
          {m.simulated && <span title="Mensagem simulada">· simulada</span>}
          {timeBR(m._atMs)}
          {out &&
            (m.status === 'failed' ? (
              <AlertCircle className="h-3 w-3" />
            ) : (
              <CheckCheck className="h-3 w-3" aria-label="Entregue" />
            ))}
        </p>
      </div>
    </div>
  )
}

function NoteCard({ note }: { note: InboxNoteRow }) {
  return (
    <div className="flex justify-center">
      <div className="max-w-[85%] rounded-lg border border-dashed border-amber-400 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-100">
        <p className="mb-1 flex items-center gap-1.5 font-semibold">
          <StickyNote className="h-3.5 w-3.5" aria-hidden="true" />
          Nota interna · {note.author_name || 'Equipe'}
        </p>
        <p className="whitespace-pre-wrap break-words">{note.body}</p>
        <p className="mt-1 text-[10px] opacity-70">{timeBR(atMsOf(note))}</p>
      </div>
    </div>
  )
}

interface Props {
  data: HubData
  user: HubUser
}

export function InboxPage({ data, user }: Props) {
  const [conversations, setConversations] = useState<ConversationRow[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [messages, setMessages] = useState<ThreadMessage[]>([])
  const [notes, setNotes] = useState<InboxNoteRow[]>([])
  const [draft, setDraft] = useState('')
  const [noteDraft, setNoteDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [noteSending, setNoteSending] = useState(false)
  const [loadingList, setLoadingList] = useState(true)
  const [loadingThread, setLoadingThread] = useState(false)
  const [error, setError] = useState('')
  const [showNote, setShowNote] = useState(false)
  const scrollRef = useRef<HTMLDivElement | null>(null)

  const tags = data.tags || []
  const contacts = data.contacts || []

  const loadConversations = useCallback(async () => {
    setError('')
    try {
      const items = await listConversations()
      setConversations(items)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoadingList(false)
    }
  }, [])

  const selected = useMemo(
    () => conversations.find((c) => c.id === selectedId) || null,
    [conversations, selectedId],
  )

  const loadThread = useCallback(async (id: string, silent = false) => {
    if (!silent) setLoadingThread(true)
    try {
      const t = await fetchThread(id, 1, 100)
      setMessages(
        t.messages.map((m) => ({ ...m, _atMs: atMsOf(m) })).sort((a, b) => a._atMs - b._atMs),
      )
      setNotes(t.notes)
      if (t.conversation.unread > 0) await markConversationRead(id)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoadingThread(false)
    }
  }, [])

  useEffect(() => {
    loadConversations()
  }, [loadConversations])

  useEffect(() => {
    if (!selectedId && conversations.length) setSelectedId(conversations[0].id)
  }, [conversations, selectedId])

  useEffect(() => {
    if (selectedId) loadThread(selectedId)
  }, [selectedId, loadThread])

  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages])

  const filtered = useMemo(
    () =>
      statusFilter === 'all'
        ? conversations
        : conversations.filter((c) => c.status === statusFilter),
    [conversations, statusFilter],
  )

  const contactTags = useMemo(() => {
    if (!selected) return []
    return (data.contactTags || [])
      .filter((ct) => ct.contact === selected.contact_id)
      .map((ct) => tags.find((t) => t.id === ct.tag))
      .filter((t): t is Tag => Boolean(t))
  }, [selected, data.contactTags, tags])

  const contactHistory = useMemo(() => {
    if (!selected) return []
    return conversations.filter((c) => c.contact_id === selected.contact_id && c.id !== selected.id)
  }, [conversations, selected])

  async function handleSend() {
    if (!selected || !draft.trim() || sending) return
    setSending(true)
    setError('')
    try {
      await sendInboxMessage(selected.id, draft.trim())
      setDraft('')
      await loadThread(selected.id, true)
      await loadConversations()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSending(false)
    }
  }

  async function handleStatus(status: 'open' | 'pending' | 'resolved') {
    if (!selected) return
    setError('')
    try {
      await setConversationStatus(selected.id, status)
      setConversations((prev) => prev.map((c) => (c.id === selected.id ? { ...c, status } : c)))
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }

  async function handleAssign(assignee: string | null) {
    if (!selected) return
    setError('')
    try {
      await assignConversation(selected.id, assignee)
      setConversations((prev) =>
        prev.map((c) =>
          c.id === selected.id
            ? { ...c, assignee: assignee || '', assignee_name: assignee ? c.assignee_name : '' }
            : c,
        ),
      )
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }

  async function handleNote() {
    if (!selected || !noteDraft.trim() || noteSending) return
    setNoteSending(true)
    setError('')
    try {
      await createInternalNote(selected.id, noteDraft.trim())
      setNoteDraft('')
      setShowNote(false)
      await loadThread(selected.id, true)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setNoteSending(false)
    }
  }

  function applyQuickReply(qr: (typeof QUICK_REPLIES)[number]) {
    setDraft(qr.body)
  }

  const openCount = conversations.filter((c) => c.status === 'open').length

  return (
    <div className="flex h-[calc(100dvh-4rem)] flex-col">
      <PageHeader
        title="Inbox"
        description={`${conversations.length} conversas · ${openCount} abertas · fuso America/Recife`}
      />
      <FormError message={error} />
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-[300px_minmax(0,1fr)_260px]">
        {/* Lista de conversas */}
        <aside className="flex min-h-0 flex-col rounded-xl border border-[var(--line)] bg-[var(--surface)]">
          <div className="flex flex-wrap gap-1 border-b border-[var(--line)] p-2">
            {(['all', 'open', 'pending', 'resolved'] as StatusFilter[]).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setStatusFilter(f)}
                aria-pressed={statusFilter === f}
                className={cn(
                  'rounded-full px-2.5 py-1 text-xs font-medium transition-colors',
                  statusFilter === f
                    ? 'bg-[var(--accent)] text-white'
                    : 'bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--text)]',
                )}
              >
                {f === 'all' ? 'Todas' : STATUS_LABEL[f]}
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto" role="list" aria-label="Conversas">
            {loadingList && <p className="p-3 text-sm text-[var(--muted)]">Carregando…</p>}
            {!loadingList && filtered.length === 0 && (
              <p className="p-3 text-sm text-[var(--muted)]">Nenhuma conversa neste filtro.</p>
            )}
            {filtered.map((c) => (
              <button
                key={c.id}
                type="button"
                role="listitem"
                onClick={() => setSelectedId(c.id)}
                aria-current={selectedId === c.id}
                className={cn(
                  'flex w-full items-start gap-2.5 border-b border-[var(--line)] p-3 text-left transition-colors hover:bg-[var(--surface-2)]',
                  selectedId === c.id && 'bg-[var(--surface-2)]',
                )}
              >
                <Avatar name={c.contact_name} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium text-[var(--text)]">
                      {c.contact_name}
                    </span>
                    {c.unread > 0 && (
                      <span className="rounded-full bg-emerald-600 px-1.5 text-[10px] font-semibold text-white">
                        {c.unread}
                      </span>
                    )}
                  </span>
                  <span className="block truncate text-xs text-[var(--muted)]">
                    {c.last_message_preview || '—'}
                  </span>
                  <span className="mt-1 flex items-center gap-1.5">
                    <span
                      className={cn(
                        'rounded px-1.5 py-0.5 text-[10px] font-medium',
                        STATUS_STYLE[c.status] || '',
                      )}
                    >
                      {STATUS_LABEL[c.status] || c.status}
                    </span>
                    <span className="text-[10px] text-[var(--muted)]">
                      {formatDateBR(c.last_message_at)}
                    </span>
                  </span>
                </span>
              </button>
            ))}
          </div>
        </aside>

        {/* Thread */}
        <section
          className="flex min-h-0 flex-col rounded-xl border border-[var(--line)] bg-[var(--surface)]"
          aria-label="Conversa"
        >
          {!selected && (
            <div className="p-6 text-sm text-[var(--muted)]">Selecione uma conversa.</div>
          )}
          {selected && (
            <>
              <header className="flex flex-wrap items-center gap-2 border-b border-[var(--line)] p-3">
                <Avatar name={selected.contact_name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{selected.contact_name}</p>
                  <p className="text-xs text-[var(--muted)]">
                    {formatPhoneDisplay(selected.contact_phone)} ·{' '}
                    {selected.instance_name || 'sem instância'}
                  </p>
                </div>
                <div className="flex gap-1" role="group" aria-label="Mudar status">
                  {(['open', 'pending', 'resolved'] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => handleStatus(s)}
                      aria-pressed={selected.status === s}
                      className={cn(
                        'rounded-full px-2.5 py-1 text-xs font-medium',
                        selected.status === s
                          ? STATUS_STYLE[s]
                          : 'bg-[var(--surface-2)] text-[var(--muted)]',
                      )}
                    >
                      {STATUS_LABEL[s]}
                    </button>
                  ))}
                </div>
              </header>

              <div ref={scrollRef} className="min-h-0 flex-1 space-y-2 overflow-y-auto p-4">
                {loadingThread && (
                  <p className="text-center text-xs text-[var(--muted)]">Carregando…</p>
                )}
                {messages.map((m) => (
                  <MessageBubble key={m.id} m={m} />
                ))}
                {notes.map((n) => (
                  <NoteCard key={n.id} note={n} />
                ))}
                {!loadingThread && messages.length === 0 && notes.length === 0 && (
                  <p className="text-center text-xs text-[var(--muted)]">Sem mensagens ainda.</p>
                )}
              </div>

              <div className="border-t border-[var(--line)] p-3">
                <div className="mb-2 flex flex-wrap gap-1">
                  {QUICK_REPLIES.map((qr) => (
                    <button
                      key={qr.shortcut}
                      type="button"
                      onClick={() => applyQuickReply(qr)}
                      className="rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-xs text-[var(--muted)] hover:text-[var(--text)]"
                      title={qr.body}
                    >
                      {qr.shortcut}
                    </button>
                  ))}
                </div>
                <form
                  className="flex items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault()
                    handleSend()
                  }}
                >
                  <label htmlFor="inbox-draft" className="sr-only">
                    Mensagem para {selected.contact_name}
                  </label>
                  <Input
                    id="inbox-draft"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Digite a mensagem… (/ para atalhos)"
                    className={cn(INPUT_CLASS, 'flex-1')}
                    autoComplete="off"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    disabled={!draft.trim() || sending}
                    aria-label="Enviar mensagem"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span className="sr-only">Enviar mensagem</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setShowNote((v) => !v)}
                    aria-expanded={showNote}
                    aria-label="Nova nota interna"
                  >
                    <StickyNote className="h-4 w-4" aria-hidden="true" />
                    <span className="sr-only">Nova nota interna</span>
                  </Button>
                </form>
                {showNote && (
                  <form
                    className="mt-2 flex items-start gap-2"
                    onSubmit={(e) => {
                      e.preventDefault()
                      handleNote()
                    }}
                  >
                    <label htmlFor="inbox-note" className="sr-only">
                      Nova nota interna
                    </label>
                    <textarea
                      id="inbox-note"
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      rows={2}
                      maxLength={2000}
                      placeholder="Nota interna (visível só para a equipe)…"
                      className={cn(INPUT_CLASS, 'flex-1 resize-y')}
                    />
                    <Button
                      type="submit"
                      size="sm"
                      variant="secondary"
                      disabled={!noteDraft.trim() || noteSending}
                    >
                      Salvar nota
                    </Button>
                  </form>
                )}
              </div>
            </>
          )}
        </section>

        {/* Painel do contato */}
        <aside className="hidden min-h-0 flex-col overflow-y-auto rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 lg:flex">
          <h2 className="text-sm font-semibold">Contato</h2>
          {selected ? (
            <div className="mt-3 space-y-4 text-sm">
              <div>
                <p className="font-medium">{selected.contact_name}</p>
                <p className="text-xs text-[var(--muted)]">
                  {formatPhoneDisplay(selected.contact_phone)}
                </p>
                {selected.contact_email && (
                  <p className="text-xs text-[var(--muted)]">{selected.contact_email}</p>
                )}
                {selected.contact_company && (
                  <p className="text-xs text-[var(--muted)]">{selected.contact_company}</p>
                )}
              </div>
              <div>
                <p className="mb-1 text-xs font-medium text-[var(--muted)]">Etiquetas</p>
                {contactTags.length ? (
                  <div className="flex flex-wrap gap-1">
                    {contactTags.map((t) => (
                      <TagChip key={t.id} tag={t} />
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[var(--muted)]">Nenhuma etiqueta.</p>
                )}
              </div>
              <div>
                <p className="mb-1 text-xs font-medium text-[var(--muted)]">Responsável</p>
                <select
                  value={selected.assignee || ''}
                  onChange={(e) => handleAssign(e.target.value || null)}
                  className={cn(INPUT_CLASS, 'text-xs')}
                  aria-label="Atribuir atendente"
                >
                  <option value="">Sem responsável</option>
                  <option value={user?.id}>{user?.name || user?.email || 'Mim'}</option>
                </select>
              </div>
              <div>
                <p className="mb-1 text-xs font-medium text-[var(--muted)]">Outras conversas</p>
                {contactHistory.length ? (
                  <ul className="space-y-1">
                    {contactHistory.map((c) => (
                      <li key={c.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedId(c.id)}
                          className="text-xs text-[var(--accent)] hover:underline"
                        >
                          {STATUS_LABEL[c.status]} · {formatDateBR(c.last_message_at)}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-[var(--muted)]">Nenhuma outra conversa.</p>
                )}
              </div>
            </div>
          ) : (
            <p className="mt-3 text-xs text-[var(--muted)]">Selecione uma conversa.</p>
          )}
        </aside>
      </div>
    </div>
  )
}
