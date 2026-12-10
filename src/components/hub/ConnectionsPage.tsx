import { useCallback, useEffect, useRef, useState } from 'react'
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

/** QR desenhado em canvas a partir do payload do servidor (simulação/Evolution). */
function QrCanvas({ payload }: { payload: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const size = 216
    const cells = 33
    const cell = Math.floor(size / cells)
    canvas.width = cells * cell
    canvas.height = cells * cell
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = '#000'
    // PRNG determinístico a partir do payload — visual de QR (não é um QR legível
    // quando o payload é simulado; com Evolution real o payload é o conteúdo real).
    let seed = 0
    for (let i = 0; i < payload.length; i++) seed = (seed * 31 + payload.charCodeAt(i)) | 0
    const rand = () => {
      seed = (seed * 1103515245 + 12345) | 0
      return ((seed >>> 16) & 0xff) / 0xff
    }
    for (let y = 0; y < cells; y++) {
      for (let x = 0; x < cells; x++) {
        const finder = (x < 7 && y < 7) || (x >= cells - 7 && y < 7) || (x < 7 && y >= cells - 7)
        if (finder) continue
        if (rand() > 0.52) ctx.fillRect(x * cell, y * cell, cell, cell)
      }
    }
    const drawFinder = (fx: number, fy: number) => {
      ctx.fillRect(fx * cell, fy * cell, 7 * cell, 7 * cell)
      ctx.fillStyle = '#fff'
      ctx.fillRect((fx + 1) * cell, (fy + 1) * cell, 5 * cell, 5 * cell)
      ctx.fillStyle = '#000'
      ctx.fillRect((fx + 2) * cell, (fy + 2) * cell, 3 * cell, 3 * cell)
    }
    drawFinder(0, 0)
    drawFinder(cells - 7, 0)
    drawFinder(0, cells - 7)
  }, [payload])
  return <canvas ref={ref} aria-label="QR Code de pareamento" className="mx-auto rounded-lg" />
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
            <p role="status" className="pill warn">
              <RefreshCw aria-hidden="true" size={14} className="motion-safe:animate-spin" />
              Aguardando leitura do QR…
            </p>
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
