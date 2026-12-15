import { useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { SCOPE_GROUPS } from '@/lib/hub/mcpTools'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { updateApiKey, type ApiKeyRow } from '@/services/mcpKeys'
import { DIALOG_CLASS, FormError, INPUT_CLASS } from './common'

/** Converte "2026-07-01 23:59:59.000Z" (ou ISO) em "2026-07-01" para input[type=date]. */
function toDateInput(expiresAt: string | null): string {
  return expiresAt ? expiresAt.slice(0, 10) : ''
}

export function ApiKeyEditDialog({
  row,
  onClose,
  onSaved,
}: {
  row: ApiKeyRow
  onClose: () => void
  onSaved: () => void
}) {
  const [name, setName] = useState(row.name)
  const [scopes, setScopes] = useState<string[]>(row.scopes)
  const [expiresAt, setExpiresAt] = useState(toDateInput(row.expires_at))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function toggleScope(id: string) {
    setScopes((prev) => (prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]))
  }

  async function submit() {
    setBusy(true)
    setError('')
    try {
      await updateApiKey(row.id, {
        name: name.trim(),
        scopes,
        expires_at: expiresAt,
      })
      onSaved()
    } catch (e) {
      setError(getErrorMessage(e))
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className={DIALOG_CLASS}>
        <DialogHeader>
          <DialogTitle>Editar chave de API</DialogTitle>
          <DialogDescription>
            O valor da chave ({row.key_prefix}…) nunca muda — aqui você ajusta apenas nome, escopos
            e validade.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (!busy) submit()
          }}
        >
          <label className="grid gap-1 text-sm font-semibold">
            Nome da chave *
            <input
              type="text"
              required
              maxLength={120}
              className={INPUT_CLASS}
              placeholder="Ex.: Integração CRM"
              value={name}
              autoComplete="off"
              onChange={(e) => setName(e.target.value)}
            />
          </label>

          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Escopos *</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {SCOPE_GROUPS.map((g) => (
                <div key={g.module} className="rounded-[10px] border border-[var(--line)] p-3">
                  <div className="small font-semibold">{g.module}</div>
                  <div className="mt-2 grid gap-1.5">
                    {g.scopes.map((s) => (
                      <label key={s.id} className="flex cursor-pointer items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={scopes.includes(s.id)}
                          onChange={() => toggleScope(s.id)}
                        />
                        <span>
                          {s.label} <span className="mono faint small">({s.id})</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </fieldset>

          <label className="grid gap-1 text-sm font-semibold sm:max-w-56">
            Validade
            <input
              type="date"
              className={INPUT_CLASS}
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
            />
            <span className="small faint font-normal">
              Opcional — deixe em branco para a chave não vencer.
            </span>
          </label>

          <FormError message={error} />
          <DialogFooter>
            <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>
              Cancelar
            </button>
            <button type="submit" className="btn" disabled={busy || scopes.length === 0}>
              {busy ? 'Salvando…' : 'Salvar alterações'}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
