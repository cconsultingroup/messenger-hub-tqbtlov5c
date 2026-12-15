import { useCallback, useEffect, useState } from 'react'
import { Pencil, Plus } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { formatDateBR } from '@/lib/hub/format'
import { SCOPE_GROUPS, scopeLabel } from '@/lib/hub/mcpTools'
import { CopyButton } from '@/lib/hub/clipboard'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import {
  createApiKey,
  listApiKeys,
  revokeApiKey,
  type ApiKeyRow,
  type CreatedKey,
} from '@/services/mcpKeys'
import { ApiKeyEditDialog } from './ApiKeyEditDialog'
import { DIALOG_CLASS, EmptyState, FormError, INPUT_CLASS } from './common'

function StatusPill({ row }: { row: ApiKeyRow }) {
  if (row.revoked_at) return <span className="pill bad">Revogada</span>
  if (row.expires_at && new Date(row.expires_at).getTime() < Date.now())
    return <span className="pill warn">Expirada</span>
  return (
    <span className="pill ok">
      <span className="dot" aria-hidden="true" />
      Ativa
    </span>
  )
}

function NewKeyDialog({
  workspaceId,
  onClose,
  onCreated,
}: {
  workspaceId: string
  onClose: () => void
  onCreated: (created: CreatedKey) => void
}) {
  const [name, setName] = useState('')
  const [scopes, setScopes] = useState<string[]>([])
  const [expiresInDays, setExpiresInDays] = useState('0')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function toggleScope(id: string) {
    setScopes((prev) => (prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]))
  }

  async function submit() {
    setBusy(true)
    setError('')
    try {
      const created = await createApiKey({
        name: name.trim(),
        scopes,
        expires_in_days: Number(expiresInDays) || 0,
        workspace_id: workspaceId,
      })
      onCreated(created)
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={DIALOG_CLASS}>
        <DialogHeader>
          <DialogTitle>Gerar nova chave de API</DialogTitle>
          <DialogDescription>
            A chave completa é exibida uma única vez, logo após a criação — guarde-a em local
            seguro.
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
            Validade (dias)
            <select
              className={INPUT_CLASS}
              value={expiresInDays}
              onChange={(e) => setExpiresInDays(e.target.value)}
            >
              <option value="0">Sem vencimento</option>
              <option value="30">30 dias</option>
              <option value="90">90 dias</option>
              <option value="180">180 dias</option>
              <option value="365">365 dias</option>
            </select>
          </label>

          <FormError message={error} />
          <DialogFooter>
            <button type="button" className="btn ghost" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="btn" disabled={busy || scopes.length === 0}>
              {busy ? 'Gerando…' : 'Gerar chave'}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function ApiKeysTab({
  workspaceId,
  onCreated,
}: {
  workspaceId: string
  onCreated: (created: CreatedKey) => void
}) {
  const [keys, setKeys] = useState<ApiKeyRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showNew, setShowNew] = useState(false)
  const [revoking, setRevoking] = useState<ApiKeyRow | null>(null)
  const [editing, setEditing] = useState<ApiKeyRow | null>(null)
  const [busy, setBusy] = useState(false)
  /** Chave recém-criada, exibida em texto puro uma única vez. */
  const [freshKey, setFreshKey] = useState<CreatedKey | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setKeys(await listApiKeys())
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function confirmRevoke() {
    if (!revoking) return
    setBusy(true)
    setError('')
    try {
      await revokeApiKey(revoking.id)
      setRevoking(null)
      await load()
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-label="Chaves de API">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="small muted">
          Chaves que autenticam chamadas ao servidor MCP (Bearer mh_live_…). A chave completa é
          mostrada apenas no momento da criação.
        </p>
        <button type="button" className="btn sm" onClick={() => setShowNew(true)}>
          <Plus size={15} aria-hidden="true" /> Gerar nova chave
        </button>
      </div>

      {freshKey && (
        <div className="note mb-4" role="alert">
          <p className="font-semibold">Chave criada! Copie-a agora:</p>
          <div className="my-2 flex flex-wrap items-center gap-2">
            <code className="kbd flex-1 whitespace-normal break-all">{freshKey.key}</code>
            <CopyButton text={freshKey.key} />
          </div>
          <p className="error font-semibold">
            ⚠ Esta chave não será mostrada novamente. Se perdê-la, será preciso revogá-la e gerar
            outra.
          </p>
          <button
            type="button"
            className="btn ghost sm mt-2"
            onClick={() => setFreshKey(null)}
            aria-label="Dispensar aviso da chave criada"
          >
            Já guardei a chave
          </button>
        </div>
      )}

      {error && <FormError message={error} />}

      {loading ? (
        <EmptyState>Carregando chaves…</EmptyState>
      ) : keys.length === 0 ? (
        <EmptyState>
          Nenhuma chave de API ainda. Clique em “Gerar nova chave” para criar a primeira.
        </EmptyState>
      ) : (
        <div className="card overflow-x-auto">
          <table>
            <caption className="sr-only">Chaves de API do workspace</caption>
            <thead>
              <tr>
                <th scope="col">Nome</th>
                <th scope="col">Prefixo</th>
                <th scope="col">Escopos</th>
                <th scope="col">Criada em</th>
                <th scope="col">Último uso</th>
                <th scope="col">Status</th>
                <th scope="col">Ações</th>
              </tr>
            </thead>
            <tbody>
              {keys.map((k) => {
                const revoked = Boolean(k.revoked_at)
                return (
                  <tr key={k.id}>
                    <th
                      scope="row"
                      className={revoked ? 'line-through opacity-60' : 'font-semibold'}
                    >
                      {k.name}
                    </th>
                    <td className={`mono ${revoked ? 'line-through opacity-60' : ''}`}>
                      {k.key_prefix}…
                    </td>
                    <td>
                      <div className="flex max-w-72 flex-wrap gap-1">
                        {k.scopes.map((s) => (
                          <span key={s} className="chip mono text-xs">
                            {s}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td>{formatDateBR(k.created)}</td>
                    <td>{k.last_used_at ? formatDateBR(k.last_used_at) : '—'}</td>
                    <td>
                      <StatusPill row={k} />
                    </td>
                    <td>
                      {revoked ? (
                        <span className="faint small">—</span>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            className="btn ghost sm"
                            onClick={() => setEditing(k)}
                          >
                            <Pencil size={14} aria-hidden="true" /> Editar
                          </button>
                          <button
                            type="button"
                            className="btn ghost sm error"
                            onClick={() => setRevoking(k)}
                          >
                            Revogar
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {showNew && (
        <NewKeyDialog
          workspaceId={workspaceId}
          onClose={() => setShowNew(false)}
          onCreated={(c) => {
            setShowNew(false)
            setFreshKey(c)
            onCreated(c)
            load()
          }}
        />
      )}

      {editing && (
        <ApiKeyEditDialog
          row={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            load()
          }}
        />
      )}

      <Dialog
        open={Boolean(revoking)}
        onOpenChange={(o) => {
          if (!o) setRevoking(null)
        }}
      >
        <DialogContent className="sm:max-w-md border-[var(--line)] bg-[var(--surface)] text-[var(--text)]">
          <DialogHeader>
            <DialogTitle>Revogar chave</DialogTitle>
            <DialogDescription>
              A chave “{revoking?.name}” ({revoking?.key_prefix}…) deixará de funcionar
              imediatamente em todas as integrações que a usam. Esta ação não pode ser desfeita.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <button type="button" className="btn ghost" onClick={() => setRevoking(null)}>
              Cancelar
            </button>
            <button type="button" className="btn error" disabled={busy} onClick={confirmRevoke}>
              {busy ? 'Revogando…' : 'Revogar'}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}
