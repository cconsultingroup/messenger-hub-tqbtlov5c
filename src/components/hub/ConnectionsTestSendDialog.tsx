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
import { formatPhoneDisplay } from '@/lib/hub/phone'
import { testInstanceSend, type InstanceRow, type TestSendResult } from '@/services/instances'
import { FormError } from './common'

/** Modal "Testar envio": pede destino, normaliza p/ E.164 e mostra o resultado. */
export function TestSendDialog({
  instance,
  onClose,
}: {
  instance: InstanceRow
  onClose: () => void
}) {
  const [phone, setPhone] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<TestSendResult | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    setResult(null)
    try {
      const r = await testInstanceSend(instance.id, phone)
      setResult(r)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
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
      <DialogContent className="sm:max-w-md border-[var(--line)] bg-[var(--surface)] text-[var(--text)]">
        <DialogHeader>
          <DialogTitle>Testar envio — {instance.name}</DialogTitle>
          <DialogDescription>
            Envia uma mensagem de verificação para o número informado (o DDI 55 é opcional).
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-3">
          <div className="grid gap-1.5">
            <label htmlFor="test-phone" className="label">
              Número de destino
            </label>
            <input
              id="test-phone"
              className="input"
              type="tel"
              inputMode="tel"
              autoComplete="off"
              placeholder="(11) 99999-8888 ou +55 11 99999-8888"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
            />
          </div>
          <FormError message={error} />
          {result && (
            <div role="status" className={result.ok ? 'pill ok' : 'pill warn'}>
              <span className="dot" aria-hidden="true" />
              {result.ok
                ? `Teste enviado para ${formatPhoneDisplay(result.target) || result.target}.`
                : result.message}
            </div>
          )}
          <DialogFooter>
            <button type="button" className="btn ghost" onClick={onClose}>
              Fechar
            </button>
            <button type="submit" className="btn" disabled={busy}>
              {busy ? 'Enviando…' : 'Enviar teste'}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
