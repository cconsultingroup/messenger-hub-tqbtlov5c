import { useEffect, useMemo, useState, type ChangeEvent } from 'react'
import { MoreHorizontal, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { formatPhoneDisplay } from '@/lib/hub/phone'
import { EMPTY_FILTER, buildTagIndex, filterContacts } from '@/lib/hub/filters'
import { formatDateBR } from '@/lib/hub/format'
import {
  SOURCE_LABELS,
  type Contact,
  type ContactFilter,
  type ContactInput,
  type ContactSource,
  type HubData,
} from '@/lib/hub/types'
import {
  bulkTagContacts,
  createContact,
  deleteContacts,
  syncContactTags,
  updateContact,
} from '@/services/hub'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { ImportCsvDialog } from './ImportCsvDialog'
import { DIALOG_CLASS, EmptyState, FormError, INPUT_CLASS, PageHeader, TagChip } from './common'

const EMPTY_INPUT: ContactInput = {
  name: '',
  phone: '',
  email: '',
  company: '',
  document: '',
  source: 'manual',
  opt_in: true,
  custom_fields: {},
}

type DialogMode = { kind: 'closed' } | { kind: 'form'; contact?: Contact } | { kind: 'csv' }

export function ContactsPage({
  data,
  reload,
  initialTag,
}: {
  data: HubData
  reload: () => void
  initialTag: string
}) {
  useEffect(() => {
    document.title = 'Contatos | Messenger Hub'
  }, [])

  const [filter, setFilter] = useState<ContactFilter>({ ...EMPTY_FILTER, tag: initialTag })
  const [dialog, setDialog] = useState<DialogMode>({ kind: 'closed' })
  const [menuFor, setMenuFor] = useState<string | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // Sincroniza quando a etiqueta chega de outra página (Etiquetas -> Contatos).
  useEffect(() => {
    setFilter((f) => ({ ...f, tag: initialTag }))
  }, [initialTag])

  const tagIndex = useMemo(() => buildTagIndex(data.contactTags), [data.contactTags])
  const visible = useMemo(
    () => filterContacts(data.contacts, filter, tagIndex),
    [data.contacts, filter, tagIndex],
  )
  const tagById = useMemo(() => new Map(data.tags.map((t) => [t.id, t])), [data.tags])
  const allVisibleSelected = visible.length > 0 && visible.every((c) => selected.has(c.id))

  function applyFilter(patch: Partial<ContactFilter>) {
    setFilter((f) => ({ ...f, ...patch }))
  }

  function toggleSelected(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleAll() {
    setSelected(allVisibleSelected ? new Set() : new Set(visible.map((c) => c.id)))
  }

  async function remove(ids: string[]) {
    setBusy(true)
    setError('')
    try {
      await deleteContacts(ids)
      setSelected(new Set())
      setMenuFor(null)
      reload()
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  async function applyBulkTag(tagId: string, mode: 'add' | 'remove') {
    if (!tagId || selected.size === 0) return
    setBusy(true)
    setError('')
    try {
      await bulkTagContacts([...selected], tagId, mode, data.contactTags)
      setSelected(new Set())
      reload()
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Contatos"
        description="Base única de contatos com WhatsApp, com etiquetas, filtros e importação em massa."
        actions={
          <>
            <button
              type="button"
              className="btn ghost sm"
              onClick={() => setDialog({ kind: 'csv' })}
            >
              <Upload size={15} aria-hidden="true" /> Importar CSV
            </button>
            <button type="button" className="btn sm" onClick={() => setDialog({ kind: 'form' })}>
              <Plus size={15} aria-hidden="true" /> Novo contato
            </button>
          </>
        }
      />

      <div className="banner">
        <div className="bi" aria-hidden="true">
          <Search size={17} />
        </div>
        <div className="min-w-0 flex-1">
          <label htmlFor="filtro-contatos" className="small font-semibold">
            Buscar e filtrar contatos
          </label>
          <div className="mt-2 grid gap-2 md:grid-cols-[1fr_auto_auto_auto]">
            <input
              id="filtro-contatos"
              type="search"
              enterKeyHint="search"
              className={INPUT_CLASS}
              placeholder="Nome, telefone, e-mail, empresa ou CNPJ/CPF…"
              value={filter.search}
              onChange={(e: ChangeEvent<HTMLInputElement>) =>
                applyFilter({ search: e.target.value })
              }
            />
            <select
              aria-label="Filtrar por etiqueta"
              className="sel"
              value={filter.tag}
              onChange={(e) => applyFilter({ tag: e.target.value })}
            >
              <option value="">Todas as etiquetas</option>
              {data.tags.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filtrar por origem"
              className="sel"
              value={filter.source}
              onChange={(e) => applyFilter({ source: e.target.value })}
            >
              <option value="">Todas as origens</option>
              {(Object.keys(SOURCE_LABELS) as ContactSource[]).map((s) => (
                <option key={s} value={s}>
                  {SOURCE_LABELS[s]}
                </option>
              ))}
            </select>
            <select
              aria-label="Filtrar por opt-in"
              className="sel"
              value={filter.optIn}
              onChange={(e) => applyFilter({ optIn: e.target.value as ContactFilter['optIn'] })}
            >
              <option value="all">Opt-in: todos</option>
              <option value="yes">Apenas aceitos</option>
              <option value="no">Apenas recusados</option>
            </select>
          </div>
        </div>
      </div>

      {error && <FormError message={error} />}

      {selected.size > 0 && (
        <div className="note mb-3 flex flex-wrap items-center gap-2">
          <span role="status" className="small">
            <strong>{selected.size}</strong> selecionado(s):
          </span>
          <select
            aria-label="Adicionar etiqueta aos selecionados"
            className="sel"
            defaultValue=""
            disabled={busy}
            onChange={(e) => applyBulkTag(e.target.value, 'add')}
          >
            <option value="" disabled>
              Adicionar etiqueta…
            </option>
            {data.tags.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Remover etiqueta dos selecionados"
            className="sel"
            defaultValue=""
            disabled={busy}
            onChange={(e) => applyBulkTag(e.target.value, 'remove')}
          >
            <option value="" disabled>
              Remover etiqueta…
            </option>
            {data.tags.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {visible.length === 0 ? (
        <EmptyState>Nenhum contato encontrado com os filtros atuais.</EmptyState>
      ) : (
        <div className="card overflow-x-auto">
          <table>
            <caption className="sr-only">Contatos do Hub</caption>
            <thead>
              <tr>
                <th scope="col">
                  <input
                    type="checkbox"
                    aria-label="Selecionar todos os contatos visíveis"
                    checked={allVisibleSelected}
                    onChange={toggleAll}
                  />
                </th>
                <th scope="col">Contato</th>
                <th scope="col">Telefone</th>
                <th scope="col">Empresa</th>
                <th scope="col">Origem</th>
                <th scope="col">Etiquetas</th>
                <th scope="col">Opt-in</th>
                <th scope="col">Criado em</th>
                <th scope="col">Ações</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((c) => (
                <tr key={c.id}>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`Selecionar ${c.name}`}
                      checked={selected.has(c.id)}
                      onChange={() => toggleSelected(c.id)}
                    />
                  </td>
                  <th scope="row">
                    <div className="font-semibold">{c.name}</div>
                    {c.email && <div className="small muted">{c.email}</div>}
                  </th>
                  <td className="mono">{formatPhoneDisplay(c.phone)}</td>
                  <td>{c.company || '—'}</td>
                  <td>{c.source ? SOURCE_LABELS[c.source] : '—'}</td>
                  <td>
                    <div className="flex max-w-52 flex-wrap gap-1">
                      {(
                        [...(tagIndex.get(c.id) ?? [])]
                          .map((id) => tagById.get(id))
                          .filter(Boolean) as NonNullable<ReturnType<typeof tagById.get>>[]
                      ).map((t) => <TagChip key={t.id} tag={t} />) || (
                        <span className="faint small">—</span>
                      )}
                    </div>
                  </td>
                  <td>
                    <span className={`pill ${c.opt_in ? 'ok' : 'warn'}`}>
                      <span className="dot" aria-hidden="true" />
                      {c.opt_in ? 'Aceito' : 'Pendente'}
                    </span>
                  </td>
                  <td>{formatDateBR(c.created)}</td>
                  <td>
                    <div className="relative inline-block">
                      <button
                        type="button"
                        className="btn ghost sm"
                        aria-label={`Ações para ${c.name}`}
                        aria-haspopup="menu"
                        aria-expanded={menuFor === c.id}
                        onClick={() => setMenuFor(menuFor === c.id ? null : c.id)}
                      >
                        <MoreHorizontal size={15} aria-hidden="true" />
                      </button>
                      {menuFor === c.id && (
                        <div
                          role="menu"
                          aria-label={`Ações para ${c.name}`}
                          className="card absolute right-0 z-10 mt-1 w-44 p-1"
                        >
                          <button
                            type="button"
                            role="menuitem"
                            className="w-full rounded-md px-3 py-2 text-left text-sm hover:bg-[var(--surface-2)]"
                            onClick={() => {
                              setMenuFor(null)
                              setDialog({ kind: 'form', contact: c })
                            }}
                          >
                            <Pencil size={13} className="mr-2 inline" aria-hidden="true" /> Editar
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            className="error w-full rounded-md px-3 py-2 text-left text-sm hover:bg-[var(--surface-2)]"
                            onClick={() => remove([c.id])}
                            disabled={busy}
                          >
                            <Trash2 size={13} className="mr-2 inline" aria-hidden="true" /> Excluir
                          </button>
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {dialog.kind === 'csv' && (
        <ImportCsvDialog
          open
          onOpenChange={(o) => !o && setDialog({ kind: 'closed' })}
          existingPhones={new Set(data.contacts.map((c) => c.phone))}
          tags={data.tags}
          onImported={reload}
        />
      )}
      {dialog.kind === 'form' && (
        <ContactFormDialog
          open
          onOpenChange={(o) => !o && setDialog({ kind: 'closed' })}
          contact={dialog.contact}
          data={data}
          onSaved={reload}
        />
      )}
    </>
  )
}

function ContactFormDialog({
  open,
  onOpenChange,
  contact,
  data,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  contact?: Contact
  data: HubData
  onSaved: () => void
}) {
  const [form, setForm] = useState<ContactInput>(
    contact
      ? {
          name: contact.name,
          phone: formatPhoneDisplay(contact.phone),
          email: contact.email,
          company: contact.company,
          document: contact.document,
          source: (contact.source || 'manual') as ContactSource,
          opt_in: contact.opt_in,
          custom_fields: contact.custom_fields ?? {},
        }
      : EMPTY_INPUT,
  )
  const [tagIds, setTagIds] = useState<string[]>(
    contact ? data.contactTags.filter((ct) => ct.contact === contact.id).map((ct) => ct.tag) : [],
  )
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  function set<K extends keyof ContactInput>(key: K, value: ContactInput[K]) {
    setForm((f) => ({ ...f, [key]: value }))
  }

  function toggleTag(id: string) {
    setTagIds((prev) => (prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id]))
  }

  async function save() {
    setBusy(true)
    setError('')
    try {
      const saved = contact ? await updateContact(contact.id, form) : await createContact(form)
      await syncContactTags(saved.id, tagIds, data.contactTags)
      onOpenChange(false)
      onSaved()
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={DIALOG_CLASS}>
        <DialogHeader>
          <DialogTitle>{contact ? 'Editar contato' : 'Novo contato'}</DialogTitle>
          <DialogDescription>
            O telefone é salvo em formato internacional (+55 DDD número) e validado pelo servidor.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (!busy) save()
          }}
        >
          <label className="grid gap-1 text-sm font-semibold">
            Nome *
            <input
              type="text"
              required
              className={INPUT_CLASS}
              value={form.name}
              autoComplete="off"
              onChange={(e) => set('name', e.target.value)}
            />
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            Telefone (WhatsApp) *
            <input
              type="tel"
              required
              className={INPUT_CLASS}
              placeholder="81 99812-3401"
              value={form.phone}
              autoComplete="off"
              onChange={(e) => set('phone', e.target.value)}
            />
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            E-mail
            <input
              type="email"
              className={INPUT_CLASS}
              value={form.email}
              autoComplete="off"
              onChange={(e) => set('email', e.target.value)}
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm font-semibold">
              Empresa
              <input
                type="text"
                className={INPUT_CLASS}
                value={form.company}
                autoComplete="off"
                onChange={(e) => set('company', e.target.value)}
              />
            </label>
            <label className="grid gap-1 text-sm font-semibold">
              CNPJ/CPF
              <input
                type="text"
                className={INPUT_CLASS}
                value={form.document}
                autoComplete="off"
                onChange={(e) => set('document', e.target.value)}
              />
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm font-semibold">
              Origem
              <select
                className={INPUT_CLASS}
                value={form.source}
                onChange={(e) => set('source', e.target.value as ContactSource)}
              >
                {(Object.keys(SOURCE_LABELS) as ContactSource[]).map((s) => (
                  <option key={s} value={s}>
                    {SOURCE_LABELS[s]}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-end gap-2 pb-2 text-sm font-semibold">
              <input
                type="checkbox"
                checked={form.opt_in}
                onChange={(e) => set('opt_in', e.target.checked)}
              />
              Aceitou receber mensagens (opt-in)
            </label>
          </div>
          <fieldset>
            <legend className="mb-1 text-sm font-semibold">Etiquetas</legend>
            <div className="flex flex-wrap gap-2">
              {data.tags.length === 0 && (
                <span className="small muted">Nenhuma etiqueta criada.</span>
              )}
              {data.tags.map((t) => (
                <label key={t.id} className="chip flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={tagIds.includes(t.id)}
                    onChange={() => toggleTag(t.id)}
                  />
                  {t.name}
                </label>
              ))}
            </div>
          </fieldset>
          <FormError message={error} />
          <DialogFooter>
            <button type="button" className="btn ghost" onClick={() => onOpenChange(false)}>
              Cancelar
            </button>
            <button type="submit" className="btn" disabled={busy}>
              {busy ? 'Salvando…' : 'Salvar'}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
