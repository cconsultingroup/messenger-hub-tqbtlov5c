import { useEffect, useMemo, useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { DIALOG_CLASS, EmptyState, FormError, INPUT_CLASS, PageHeader } from './common'
import { createList, deleteList, updateList } from '@/services/hub'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { contactsOfList, EMPTY_FILTER, buildTagIndex } from '@/lib/hub/filters'
import type { HubData, HubList, ListKind } from '@/lib/hub/types'
import { formatPhoneDisplay } from '@/lib/hub/phone'

const LIST_KIND_LABELS: Record<ListKind, string> = {
  static: 'Estática',
  dynamic: 'Dinâmica',
}

export function ListsPage({ data, reload }: { data: HubData; reload: () => void }) {
  useEffect(() => {
    document.title = 'Listas | Messenger Hub'
  }, [])

  const [editing, setEditing] = useState<HubList | null>(null)
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const tagIndex = useMemo(() => buildTagIndex(data.contactTags), [data.contactTags])
  const membersOf = useMemo(() => {
    const m = new Map<string, string[]>()
    for (const lm of data.listMembers) {
      const arr = m.get(lm.list) ?? []
      arr.push(lm.contact)
      m.set(lm.list, arr)
    }
    return m
  }, [data.listMembers])

  async function remove(list: HubList) {
    setBusy(true)
    setError('')
    try {
      await deleteList(list.id)
      setOpen(false)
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
        title="Listas"
        description="Agrupamentos de contatos para campanhas e disparos em massa."
        actions={
          <button
            type="button"
            className="btn sm"
            onClick={() => {
              setEditing(null)
              setOpen(true)
            }}
          >
            <Plus size={15} aria-hidden="true" /> Nova lista
          </button>
        }
      />

      {error && <FormError message={error} />}

      {data.lists.length === 0 ? (
        <EmptyState>Nenhuma lista ainda. Crie a primeira para agrupar contatos.</EmptyState>
      ) : (
        <ul role="list" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {data.lists.map((l) => {
            const members = contactsOfList(l, data.contacts, data.listMembers, tagIndex)
            return (
              <li key={l.id} className="card pad">
                <div className="between">
                  <div className="min-w-0">
                    <div className="font-semibold">{l.name}</div>
                    <span className="pill ac mt-1">{LIST_KIND_LABELS[l.kind] ?? l.kind}</span>
                  </div>
                  <button
                    type="button"
                    className="btn ghost sm"
                    aria-label={`Editar lista ${l.name}`}
                    onClick={() => {
                      setEditing(l)
                      setOpen(true)
                    }}
                  >
                    <Pencil size={13} aria-hidden="true" /> Editar
                  </button>
                </div>
                {l.description && <p className="hint mt-2">{l.description}</p>}
                <p className="mt-3 text-sm">
                  <strong>{members.length}</strong>{' '}
                  <span className="muted">contato(s) nesta lista</span>
                </p>
                {members.length > 0 && (
                  <ul role="list" className="mt-2 grid gap-1">
                    {members.slice(0, 4).map((c) => (
                      <li key={c.id} className="small muted">
                        {c.name} · <span className="mono">{formatPhoneDisplay(c.phone)}</span>
                      </li>
                    ))}
                    {members.length > 4 && (
                      <li className="small faint">+{members.length - 4} outro(s)…</li>
                    )}
                  </ul>
                )}
              </li>
            )
          })}
        </ul>
      )}

      <ListFormDialog
        open={open}
        onOpenChange={setOpen}
        list={editing}
        data={data}
        busy={busy}
        onRemove={remove}
        onSaved={() => {
          setOpen(false)
          reload()
        }}
      />
    </>
  )
}

function ListFormDialog({
  open,
  onOpenChange,
  list,
  data,
  busy,
  onRemove,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  list: HubList | null
  data: HubData
  busy: boolean
  onRemove: (list: HubList) => void
  onSaved: () => void
}) {
  const [name, setName] = useState(list?.name ?? '')
  const [kind, setKind] = useState<ListKind>(list?.kind ?? 'static')
  const [description, setDescription] = useState(list?.description ?? '')
  const [selectedContacts, setSelectedContacts] = useState<string[]>(
    list ? (data.listMembers.filter((m) => m.list === list.id).map((m) => m.contact) ?? []) : [],
  )
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  function toggleContact(id: string) {
    setSelectedContacts((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id],
    )
  }

  async function save() {
    setSaving(true)
    setError('')
    try {
      if (list) await updateList(list.id, { name, kind, description })
      else
        await createList({
          name,
          kind,
          description,
          filter: EMPTY_FILTER,
          memberIds: selectedContacts,
        })
      onOpenChange(false)
      onSaved()
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={DIALOG_CLASS}>
        <DialogHeader>
          <DialogTitle>{list ? 'Editar lista' : 'Nova lista'}</DialogTitle>
          <DialogDescription>
            Listas estáticas têm membros fixos; dinâmicas usam filtros salvos.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (!saving && !busy) save()
          }}
        >
          <label className="grid gap-1 text-sm font-semibold">
            Nome *
            <input
              type="text"
              required
              className={INPUT_CLASS}
              value={name}
              autoComplete="off"
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            Tipo
            <select
              className={INPUT_CLASS}
              value={kind}
              onChange={(e) => setKind(e.target.value as ListKind)}
            >
              <option value="static">Estática</option>
              <option value="dynamic">Dinâmica</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            Descrição
            <textarea
              className={INPUT_CLASS}
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
          <fieldset>
            <legend className="mb-1 text-sm font-semibold">Contatos da lista</legend>
            {data.contacts.length === 0 ? (
              <span className="small muted">Nenhum contato cadastrado ainda.</span>
            ) : (
              <ul role="list" className="grid max-h-56 gap-1 overflow-y-auto">
                {data.contacts.map((c) => (
                  <li key={c.id}>
                    <label className="chip flex w-full cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={selectedContacts.includes(c.id)}
                        onChange={() => toggleContact(c.id)}
                      />
                      <span className="truncate">{c.name}</span>
                      <span className="mono ml-auto">{formatPhoneDisplay(c.phone)}</span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </fieldset>
          <FormError message={error} />
          <DialogFooter>
            {list && (
              <button
                type="button"
                className="btn ghost error"
                disabled={busy}
                onClick={() => onRemove(list)}
              >
                <Trash2 size={13} aria-hidden="true" /> Excluir
              </button>
            )}
            <button type="button" className="btn ghost" onClick={() => onOpenChange(false)}>
              Cancelar
            </button>
            <button type="submit" className="btn" disabled={saving}>
              {saving ? 'Salvando…' : 'Salvar'}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
