import { useEffect, useMemo, useState } from 'react'
import { Pencil, Plus, Tag as TagIcon } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { DIALOG_CLASS, EmptyState, FormError, INPUT_CLASS, PageHeader } from './common'
import { deleteTag, saveTag } from '@/services/hub'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import type { HubData, Tag } from '@/lib/hub/types'

const COLORS = ['#7c5cf0', '#1fa971', '#e0567b', '#e0a23c', '#3c9be0', '#8a8496']

export function TagsPage({
  data,
  reload,
  onViewContacts,
}: {
  data: HubData
  reload: () => void
  onViewContacts: (tagId: string) => void
}) {
  useEffect(() => {
    document.title = 'Etiquetas | Messenger Hub'
  }, [])

  const [editing, setEditing] = useState<Tag | null>(null)
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')

  const countByTag = useMemo(() => {
    const m = new Map<string, number>()
    for (const ct of data.contactTags) m.set(ct.tag, (m.get(ct.tag) ?? 0) + 1)
    return m
  }, [data.contactTags])

  async function remove(tag: Tag) {
    setError('')
    try {
      await deleteTag(tag.id)
      setOpen(false)
      reload()
    } catch (e) {
      setError(getErrorMessage(e))
    }
  }

  return (
    <>
      <PageHeader
        title="Etiquetas"
        description="Organize contatos por perfil, cliente ou estágio do atendimento."
        actions={
          <button
            type="button"
            className="btn sm"
            onClick={() => {
              setEditing(null)
              setOpen(true)
            }}
          >
            <Plus size={15} aria-hidden="true" /> Nova etiqueta
          </button>
        }
      />

      {error && <FormError message={error} />}

      {data.tags.length === 0 ? (
        <EmptyState>Nenhuma etiqueta ainda. Crie a primeira para organizar os contatos.</EmptyState>
      ) : (
        <ul role="list" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {data.tags.map((t) => (
            <li key={t.id} className="card pad">
              <div className="between">
                <div className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="inline-block h-3.5 w-3.5 rounded-full"
                    style={{ background: t.color }}
                  />
                  <span className="font-semibold">{t.name}</span>
                </div>
                <button
                  type="button"
                  className="btn ghost sm"
                  aria-label={`Editar etiqueta ${t.name}`}
                  onClick={() => {
                    setEditing(t)
                    setOpen(true)
                  }}
                >
                  <Pencil size={13} aria-hidden="true" /> Editar
                </button>
              </div>
              <p className="mt-2 text-sm">
                <strong>{countByTag.get(t.id) ?? 0}</strong>{' '}
                <span className="muted">contato(s) com esta etiqueta</span>
              </p>
              <button
                type="button"
                className="btn ghost sm mt-3"
                onClick={() => onViewContacts(t.id)}
              >
                Ver contatos
              </button>
            </li>
          ))}
        </ul>
      )}

      <TagFormDialog
        open={open}
        onOpenChange={setOpen}
        tag={editing}
        busy={false}
        onRemove={remove}
        onSaved={() => {
          setOpen(false)
          reload()
        }}
      />
    </>
  )
}

function TagFormDialog({
  open,
  onOpenChange,
  tag,
  busy,
  onRemove,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  tag: Tag | null
  busy: boolean
  onRemove: (tag: Tag) => void
  onSaved: () => void
}) {
  const [name, setName] = useState(tag?.name ?? '')
  const [color, setColor] = useState(tag?.color ?? COLORS[0])
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function save() {
    setSaving(true)
    setError('')
    try {
      await saveTag({ name, color }, tag?.id ? tag.id : undefined)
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
          <DialogTitle>{tag ? 'Editar etiqueta' : 'Nova etiqueta'}</DialogTitle>
          <DialogDescription>
            Use cores para diferenciar grupos — por exemplo, clientes em{' '}
            <TagIcon size={12} className="inline" /> atendimento versus prospect.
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
          <fieldset>
            <legend className="mb-1 text-sm font-semibold">Cor</legend>
            <div className="flex flex-wrap gap-2">
              {COLORS.map((c) => (
                <label key={c} className="chip flex cursor-pointer items-center gap-1.5">
                  <input
                    type="radio"
                    name="tag-color"
                    checked={color === c}
                    onChange={() => setColor(c)}
                  />
                  <span
                    aria-hidden="true"
                    className="inline-block h-3 w-3 rounded-full"
                    style={{ background: c }}
                  />
                </label>
              ))}
            </div>
          </fieldset>
          <FormError message={error} />
          <DialogFooter>
            {tag && (
              <button
                type="button"
                className="btn ghost error"
                disabled={busy}
                onClick={() => onRemove(tag)}
              >
                Excluir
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
