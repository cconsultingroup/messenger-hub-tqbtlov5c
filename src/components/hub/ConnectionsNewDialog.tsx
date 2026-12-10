import { useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { PROVIDER_LABELS, type InstanceProvider } from '@/lib/hub/types'
import { createInstance } from '@/services/instances'

const INPUT_CLASS =
  'h-9 w-full rounded-md border border-[var(--line)] bg-[var(--surface-2)] px-3 text-sm text-[var(--text)] placeholder:text-[var(--muted)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]'

/** Modal "Nova instância": escolha de provedor + campos específicos de cada um. */
export function NewInstanceDialog({
  workspaceId,
  onClose,
  onCreated,
}: {
  workspaceId: string
  onClose: () => void
  onCreated: () => void
}) {
  const [provider, setProvider] = useState<InstanceProvider>('cloud_api')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [cloudFields, setCloudFields] = useState({
    phone_number_id: '',
    waba_id: '',
    access_token: '',
    webhook_verify_token: '',
  })
  const [evoFields, setEvoFields] = useState({
    evolution_url: '',
    evolution_instance: '',
    api_key: '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await createInstance({
        organization: workspaceId,
        name,
        phone,
        provider,
        ...(provider === 'cloud_api' ? cloudFields : evoFields),
      })
      onCreated()
    } catch (err) {
      setError(getErrorMessage(err))
      setBusy(false)
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o) onClose()
      }}
    >
      <DialogContent className="max-h-[85dvh] overflow-y-auto border-[var(--line)] bg-[var(--surface)] text-[var(--text)] sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Nova instância</DialogTitle>
          <DialogDescription>
            Escolha o provedor e preencha as credenciais. Elas ficam mascaradas depois de salvas.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-3">
          <fieldset className="grid gap-1.5">
            <legend className="label">Provedor</legend>
            <div className="flex gap-2">
              {(['cloud_api', 'evolution_api'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setProvider(p)}
                  aria-pressed={provider === p}
                  className={provider === p ? 'btn sm ring-2 ring-[var(--accent)]' : 'btn ghost sm'}
                >
                  {PROVIDER_LABELS[p]}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-1.5">
            <label htmlFor="ni-name" className="label">
              Nome da instância
            </label>
            <input
              id="ni-name"
              className={INPUT_CLASS}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Atendimento Comercial"
              required
              maxLength={120}
              autoComplete="off"
            />
          </div>

          <div className="grid gap-1.5">
            <label htmlFor="ni-phone" className="label">
              Número do WhatsApp (opcional)
            </label>
            <input
              id="ni-phone"
              className={INPUT_CLASS}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="(11) 99999-8888"
              type="tel"
              inputMode="tel"
              autoComplete="off"
            />
          </div>

          {provider === 'cloud_api' ? (
            <div className="grid gap-3 rounded-lg border border-[var(--line)] p-3">
              <div className="grid gap-1.5">
                <label htmlFor="ni-pnid" className="label">
                  Phone Number ID
                </label>
                <input
                  id="ni-pnid"
                  className={INPUT_CLASS}
                  autoComplete="off"
                  value={cloudFields.phone_number_id}
                  onChange={(e) =>
                    setCloudFields({ ...cloudFields, phone_number_id: e.target.value })
                  }
                  required
                />
              </div>
              <div className="grid gap-1.5">
                <label htmlFor="ni-waba" className="label">
                  WABA ID
                </label>
                <input
                  id="ni-waba"
                  className={INPUT_CLASS}
                  autoComplete="off"
                  value={cloudFields.waba_id}
                  onChange={(e) => setCloudFields({ ...cloudFields, waba_id: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5">
                <label htmlFor="ni-token" className="label">
                  Access Token
                </label>
                <input
                  id="ni-token"
                  className={INPUT_CLASS}
                  type="password"
                  autoComplete="new-password"
                  value={cloudFields.access_token}
                  onChange={(e) => setCloudFields({ ...cloudFields, access_token: e.target.value })}
                  required
                />
              </div>
              <div className="grid gap-1.5">
                <label htmlFor="ni-verify" className="label">
                  Webhook Verify Token
                </label>
                <input
                  id="ni-verify"
                  className={INPUT_CLASS}
                  type="password"
                  autoComplete="new-password"
                  value={cloudFields.webhook_verify_token}
                  onChange={(e) =>
                    setCloudFields({ ...cloudFields, webhook_verify_token: e.target.value })
                  }
                />
              </div>
            </div>
          ) : (
            <div className="grid gap-3 rounded-lg border border-[var(--line)] p-3">
              <div className="grid gap-1.5">
                <label htmlFor="ni-evo-url" className="label">
                  Base URL
                </label>
                <input
                  id="ni-evo-url"
                  className={INPUT_CLASS}
                  type="url"
                  placeholder="https://evo.exemplo.com.br"
                  autoComplete="off"
                  value={evoFields.evolution_url}
                  onChange={(e) => setEvoFields({ ...evoFields, evolution_url: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5">
                <label htmlFor="ni-evo-inst" className="label">
                  Nome da instância na Evolution
                </label>
                <input
                  id="ni-evo-inst"
                  className={INPUT_CLASS}
                  autoComplete="off"
                  value={evoFields.evolution_instance}
                  onChange={(e) =>
                    setEvoFields({ ...evoFields, evolution_instance: e.target.value })
                  }
                />
              </div>
              <div className="grid gap-1.5">
                <label htmlFor="ni-evo-key" className="label">
                  API Key
                </label>
                <input
                  id="ni-evo-key"
                  className={INPUT_CLASS}
                  type="password"
                  autoComplete="new-password"
                  value={evoFields.api_key}
                  onChange={(e) => setEvoFields({ ...evoFields, api_key: e.target.value })}
                />
              </div>
            </div>
          )}

          {error && (
            <p className="small error" role="alert">
              {error}
            </p>
          )}

          <DialogFooter>
            <button type="button" className="btn ghost" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="btn" disabled={busy}>
              {busy ? 'Criando…' : 'Criar instância'}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
