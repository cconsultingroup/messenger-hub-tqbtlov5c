import { useCallback, useEffect, useState } from 'react'
import { Plus, Power, QrCode, RefreshCw, Send, Signal, Wifi, WifiOff } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { useRealtime } from '@/hooks/use-realtime'
import { formatPhoneDisplay } from '@/lib/hub/phone'
import { formatDateBR } from '@/lib/hub/format'
import { PROVIDER_LABELS, type InstanceProvider, type InstanceStatus } from '@/lib/hub/types'
import {
  connectInstance,
  disconnectInstance,
  fetchInstanceEvents,
  fetchInstanceQr,
  listInstances,
  restartInstance,
  type InstanceEventRow,
  type InstanceRow,
  type QrState,
} from '@/services/instances'
import { DIALOG_CLASS, EmptyState, FormError, PageHeader } from './common'
import { NewInstanceDialog } from './ConnectionsNewDialog'
import { TestSendDialog } from './ConnectionsTestSendDialog'
import { QrCanvas } from './QrCanvas'

const STATUS_META: Record<InstanceStatus, { label: string; cls: string; icon: typeof Wifi }> = {
  connected: { label: 'Conectada', cls: 'pill ok', icon: Wifi },
  disconnected: { label: 'Desconectada', cls: 'pill bad', icon: WifiOff },
  needs_attention: { label: 'Pareando…', cls: 'pill warn', icon: RefreshCw },
}

function StatusPill({ status }: { status: InstanceStatus }) {
  const meta = STATUS_META[status] ?? STATUS_META.disconnected
  const Icon = meta.icon
  return (
    <span className={meta.cls}>
      <span className="dot" aria-hidden="true" />
      {meta.label}
    </span>
  )
}

function ProviderTag({ provider }: { provider: InstanceProvider }) {
  return (
    <span className="chip text-xs" title={PROVIDER_LABELS[provider]}>
      {provider === 'cloud_api' ? (
        <Signal aria-hidden="true" size={12} />
      ) : (
        <QrCode aria-hidden="true" size={12} />
      )}
      {provider === 'cloud_api' ? 'Cloud API' : 'Evolution API'}
    </span>
  )
}

function credentialSummary(r: InstanceRow): string {
  if (r.provider === 'cloud_api') {
    const parts = [
      r.phone_number_id_set && 'Phone Number ID',
      r.waba_id_set && 'WABA ID',
      r.cloud_token_set && 'Access Token',
      r.verify_token_set && 'Verify Token',
    ]
    return parts.filter(Boolean).join(' · ') || 'Sem credenciais'
  }
  const parts = [
    r.evolution_url && 'Base URL',
    r.evolution_instance && 'Instância',
    r.evolution_key_set && 'API Key',
  ]
  return parts.filter(Boolean).join(' · ') || 'Sem credenciais'
}

const SIM_KEY = 'mh_sim_qr'

/** Payload simulado e estável por instância: o QR real é gerado a partir dele. */
function simulatedQrPayload(instance: InstanceRow): string {
  let seed = 0
  const key = `${SIM_KEY}:${instance.id}`
  try {
    const stored = localStorage.getItem(key)
    if (stored) return stored
  } catch {
    // localStorage indisponível — segue para a geração
  }
  for (const ch of `${instance.id}:${instance.name}`) {
    seed = (seed * 31 + ch.charCodeAt(0)) >>> 0
  }
  const payload = `mh://pair/${instance.id}?sim=${seed.toString(36)}&ts=${Math.floor(Date.now() / 60000).toString(36)}`
  try {
    localStorage.setItem(key, payload)
  } catch {
    // sem persistência: só um payload por render, ainda é um QR válido
  }
  return payload
}

function QrDialog({
  instance,
  onClose,
  onConnected,
}: {
  instance: InstanceRow
  onClose: () => void
  onConnected: () => void
}) {
  const [qr, setQr] = useState<QrState | null>(null)
  const [error, setError] = useState('')
  const [closing, setClosing] = useState(false)

  const poll = useCallback(async () => {
    try {
      const state = await fetchInstanceQr(instance.id)
      setQr(state)
      if (state.state === 'connected') {
        onConnected()
        setClosing(true)
      }
    } catch (e) {
      setError(getErrorMessage(e))
    }
  }, [instance.id, onConnected])

  useEffect(() => {
    poll()
    const t = setInterval(poll, 3000)
    return () => clearInterval(t)
  }, [poll])

  return (
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o) onClose()
      }}
    >
      <DialogContent className="sm:max-w-md border-[var(--line)] bg-[var(--surface)] text-[var(--text)]">
        <DialogHeader>
          <DialogTitle>Conectar — {instance.name}</DialogTitle>
          <DialogDescription>
            Abra o WhatsApp no celular, toque em “Aparelhos conectados” e leia o QR Code. A tela
            atualiza sozinha (a cada 3 s) quando a conexão é estabelecida.
          </DialogDescription>
        </DialogHeader>
        <div className="grid place-items-center gap-3 py-2">
          {qr?.state === 'connected' ? (
            <p role="status" className="pill ok">
              <span className="dot" aria-hidden="true" /> Conectada!
            </p>
          ) : qr?.qr ? (
            <QrCanvas payload={qr.qr} />
          ) : qr ? (
            <QrCanvas payload={simulatedQrPayload(instance)} />
          ) : (
            <p role="status" className="small muted">
              Gerando QR Code…
            </p>
          )}
          {qr?.simulated && qr.state !== 'connected' && (
            <p className="note small">
              Simulação: sem servidor Evolution configurado, o ciclo QR → conectado é simulado pelo
              servidor (~9 s).
            </p>
          )}
          <FormError message={error} />
        </div>
        <DialogFooter>
          <button
            type="button"
            className="btn ghost"
            disabled={closing}
            onClick={() => {
              setClosing(true)
              onClose()
            }}
          >
            Fechar
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function EventLog({ instanceId }: { instanceId: string }) {
  const [events, setEvents] = useState<InstanceEventRow[]>([])
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    if (!open) return
    try {
      setEvents(await fetchInstanceEvents(instanceId))
    } catch (e) {
      setError(getErrorMessage(e))
    }
  }, [instanceId, open])

  useEffect(() => {
    if (open) load()
  }, [open, load])

  return (
    <div className="mt-2">
      <button
        type="button"
        className="btn ghost sm"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        {open ? 'Ocultar eventos' : 'Ver eventos'}
      </button>
      {open && (
        <ul className="mt-2 grid gap-1 text-sm" aria-label="Log de eventos da instância">
          {error && <li className="error">{error}</li>}
          {!error && events.length === 0 && (
            <li className="faint">Nenhum evento registrado ainda.</li>
          )}
          {events.map((ev) => (
            <li key={ev.id} className="flex flex-wrap items-baseline gap-2">
              <span className="faint mono small">{formatDateBR(ev.created)}</span>
              <span
                className={
                  ev.kind === 'error'
                    ? 'error font-semibold'
                    : ev.kind === 'connected'
                      ? 'font-semibold text-[var(--accent)]'
                      : ''
                }
              >
                {ev.message}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function ConnectionsPage({ workspaceId }: { workspaceId: string }) {
  useEffect(() => {
    document.title = 'Conexões | Messenger Hub'
  }, [])

  const [instances, setInstances] = useState<InstanceRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [qrFor, setQrFor] = useState<InstanceRow | null>(null)
  const [disconnectFor, setDisconnectFor] = useState<InstanceRow | null>(null)
  const [restartFor, setRestartFor] = useState<InstanceRow | null>(null)
  const [testFor, setTestFor] = useState<InstanceRow | null>(null)
  const [showNew, setShowNew] = useState(false)
  const [busyId, setBusyId] = useState('')

  const load = useCallback(async () => {
    try {
      setError('')
      setInstances(await listInstances())
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  // Health check leve: a cada 30 s e quando a aba volta ao foco.
  useEffect(() => {
    let alive = true
    const tick = async () => {
      try {
        const fresh = await listInstances()
        if (alive) setInstances(fresh)
      } catch {
        // silencioso: o health check não deve interromper quem está usando a página
      }
    }
    const t = setInterval(tick, 30000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      alive = false
      clearInterval(t)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  // Realtime: um update/delete em "instances" (ex.: pelo MCP) atualiza a lista.
  useRealtime('instances', () => {
    load()
  })

  async function doDisconnect() {
    if (!disconnectFor) return
    setBusyId(disconnectFor.id)
    try {
      await disconnectInstance(disconnectFor.id)
      setDisconnectFor(null)
      await load()
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setBusyId('')
    }
  }

  async function doRestart() {
    if (!restartFor) return
    setBusyId(restartFor.id)
    try {
      await restartInstance(restartFor.id)
      setRestartFor(null)
      await load()
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setBusyId('')
    }
  }

  async function doConnect(inst: InstanceRow) {
    setBusyId(inst.id)
    setError('')
    try {
      const res = await connectInstance(inst.id)
      if (res.qr_pending) {
        setQrFor(inst)
      }
      await load()
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setBusyId('')
    }
  }

  return (
    <>
      <PageHeader
        title="Conexões"
        description="Instâncias WhatsApp (Cloud API e Evolution API), status e log de eventos."
        actions={
          <button type="button" className="btn" onClick={() => setShowNew(true)}>
            <Plus size={15} aria-hidden="true" /> Nova instância
          </button>
        }
      />

      <FormError message={error} />

      {loading ? (
        <EmptyState>Carregando instâncias…</EmptyState>
      ) : instances.length === 0 ? (
        <EmptyState>
          Nenhuma instância ainda. Clique em “Nova instância” para conectar seu primeiro número.
        </EmptyState>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {instances.map((inst) => (
            <section key={inst.id} className="card pad" aria-label={`Instância ${inst.name}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-semibold">{inst.name}</h2>
                  <p className="small muted">
                    {formatPhoneDisplay(inst.phone) || 'Sem número'} ·{' '}
                    {inst.last_checked_at
                      ? `verificada ${formatDateBR(inst.last_checked_at)}`
                      : 'nunca verificada'}
                  </p>
                </div>
                <StatusPill status={inst.status} />
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <ProviderTag provider={inst.provider} />
                <span className="chip text-xs" title="Credenciais salvas (mascaradas)">
                  {credentialSummary(inst)}
                </span>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {inst.provider === 'evolution_api' && inst.status !== 'connected' ? (
                  <button
                    type="button"
                    className="btn sm"
                    disabled={busyId === inst.id}
                    onClick={() => doConnect(inst)}
                  >
                    <QrCode size={14} aria-hidden="true" /> Conectar
                  </button>
                ) : inst.status !== 'connected' ? (
                  <button
                    type="button"
                    className="btn sm"
                    disabled={busyId === inst.id}
                    onClick={() => doConnect(inst)}
                  >
                    <Power size={14} aria-hidden="true" /> Conectar
                  </button>
                ) : null}
                {inst.status === 'connected' && (
                  <button
                    type="button"
                    className="btn ghost sm"
                    disabled={busyId === inst.id}
                    onClick={() => setDisconnectFor(inst)}
                  >
                    <WifiOff size={14} aria-hidden="true" /> Desconectar
                  </button>
                )}
                <button
                  type="button"
                  className="btn ghost sm"
                  disabled={busyId === inst.id}
                  onClick={() => setRestartFor(inst)}
                >
                  <RefreshCw size={14} aria-hidden="true" /> Reiniciar
                </button>
                <button type="button" className="btn ghost sm" onClick={() => setTestFor(inst)}>
                  <Send size={14} aria-hidden="true" /> Testar envio
                </button>
              </div>

              <EventLog instanceId={inst.id} />
            </section>
          ))}
        </div>
      )}

      {qrFor && (
        <QrDialog instance={qrFor} onClose={() => setQrFor(null)} onConnected={() => load()} />
      )}

      <Dialog
        open={Boolean(disconnectFor)}
        onOpenChange={(o) => {
          if (!o) setDisconnectFor(null)
        }}
      >
        <DialogContent className="sm:max-w-md border-[var(--line)] bg-[var(--surface)] text-[var(--text)]">
          <DialogHeader>
            <DialogTitle>Desconectar {disconnectFor?.name}?</DialogTitle>
            <DialogDescription>
              A instância deixará de enviar e receber mensagens até ser reconectada.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <button type="button" className="btn ghost" onClick={() => setDisconnectFor(null)}>
              Cancelar
            </button>
            <button
              type="button"
              className="btn error"
              disabled={busyId === disconnectFor?.id}
              onClick={doDisconnect}
            >
              {busyId === disconnectFor?.id ? 'Desconectando…' : 'Desconectar'}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(restartFor)}
        onOpenChange={(o) => {
          if (!o) setRestartFor(null)
        }}
      >
        <DialogContent className="sm:max-w-md border-[var(--line)] bg-[var(--surface)] text-[var(--text)]">
          <DialogHeader>
            <DialogTitle>Reiniciar {restartFor?.name}?</DialogTitle>
            <DialogDescription>
              A sessão é recarregada. Se estava conectada, volta a operar; se não, fica aguardando
              leitura do QR.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <button type="button" className="btn ghost" onClick={() => setRestartFor(null)}>
              Cancelar
            </button>
            <button
              type="button"
              className="btn"
              disabled={busyId === restartFor?.id}
              onClick={doRestart}
            >
              {busyId === restartFor?.id ? 'Reiniciando…' : 'Reiniciar'}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {testFor && <TestSendDialog instance={testFor} onClose={() => setTestFor(null)} />}

      {showNew && (
        <NewInstanceDialog
          workspaceId={workspaceId}
          onClose={() => setShowNew(false)}
          onCreated={() => {
            setShowNew(false)
            load()
          }}
        />
      )}
    </>
  )
}
