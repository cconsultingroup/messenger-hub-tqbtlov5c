import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  BarChart3,
  CheckCircle2,
  CircleSlash,
  Eye,
  MessageSquare,
  Pause,
  Play,
  Plus,
  Reply,
  Send,
  XCircle,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { DIALOG_CLASS, EmptyState, FormError, PageHeader, TagChip } from './common'
import { cn } from '@/lib/utils'
import { formatDateBR } from '@/lib/hub/format'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import type { HubData, HubList } from '@/lib/hub/types'
import {
  campaignAction,
  createCampaign,
  fetchCampaignDetail,
  listCampaigns,
  tickCampaign,
  updateCampaign,
  type CampaignDetail,
  type CampaignInput,
  type CampaignRow,
  type CampaignStatus,
  type RecipientRow,
  type TickResult,
} from '@/services/campaigns'
import { CampaignFormDialog, buildAudiencePreview } from './CampaignFormDialog'

const STATUS_LABEL: Record<CampaignStatus, string> = {
  draft: 'Rascunho',
  running: 'Em execução',
  paused: 'Pausada',
  completed: 'Concluída',
  cancelled: 'Cancelada',
}

const STATUS_STYLE: Record<CampaignStatus, string> = {
  draft: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
  running: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200',
  paused: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200',
  completed: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200',
  cancelled: 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200',
}

const RECIPIENT_STATUS_LABEL: Record<string, string> = {
  pending: 'Pendente',
  sent: 'Enviado',
  delivered: 'Entregue',
  read: 'Lido',
  replied: 'Respondido',
  failed: 'Falha',
  opted_out: 'Opt-out',
}

const AUDIENCE_LABEL: Record<string, string> = {
  list: 'Lista',
  tag: 'Etiqueta',
  filter: 'Filtro',
}

const DAY_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

function windowLabel(days: number[], start: string, end: string): string {
  if (!days.length) return 'Sem janela definida'
  const ds = days
    .slice()
    .sort((a, b) => a - b)
    .map((d) => DAY_LABELS[d])
    .join(', ')
  return `${ds} · ${start}–${end}`
}

function audienceTextOf(
  c: Pick<CampaignRow, 'audience_kind' | 'audience_list' | 'audience_tag' | 'audience_filter'>,
  data: HubData,
): string {
  if (c.audience_kind === 'list') {
    const l = data.lists.find((x: HubList) => x.id === c.audience_list)
    return l ? `Lista: ${l.name}` : 'Lista removida'
  }
  if (c.audience_kind === 'tag') {
    const t = data.tags.find((x) => x.id === c.audience_tag)
    return t ? `Etiqueta: ${t.name}` : 'Etiqueta removida'
  }
  const f = c.audience_filter || {}
  const parts: string[] = []
  if (f.source) parts.push(`origem ${f.source}`)
  if (f.company) parts.push(`empresa contém “${f.company}”`)
  if (typeof f.opt_in === 'boolean') parts.push(f.opt_in ? 'com opt-in' : 'sem opt-in')
  return parts.length ? `Filtro: ${parts.join(' · ')}` : 'Filtro'
}

function TotalsBar({ c }: { c: CampaignRow }) {
  const t = c.totals
  const pct = t.total
    ? Math.round(((t.sent + t.failed + t.opted_out) / t.total) * 100)
    : 0
  return (
    <div className="mt-3 grid grid-cols-3 gap-2 text-center sm:grid-cols-6">
      {(
        [
          ['Enviados', t.sent, 'text-emerald-600 dark:text-emerald-400'],
          ['Entregues', t.delivered, 'text-sky-600 dark:text-sky-400'],
          ['Lidos', t.read, 'text-violet-600 dark:text-violet-400'],
          ['Respondidos', t.replied, 'text-amber-600 dark:text-amber-400'],
          ['Falhas', t.failed, 'text-rose-600 dark:text-rose-400'],
          ['Opt-out', t.opted_out, 'text-slate-500 dark:text-slate-400'],
        ] as [string, number, string][]
      ).map(([label, value, cls]) => (
        <div key={label} className="rounded-md bg-[var(--surface-2)] px-2 py-1.5">
          <div className={cn('text-sm font-semibold', cls)}>{value}</div>
          <div className="text-[11px] text-[var(--muted)]">{label}</div>
       div>
      ))}
    </div>
  )
}

export function CampaignsPage({ data, user }: { data: HubData; user: HubUser | null }) {
  useEffect(() => {
    document.title = 'Campanhas | Messenger Hub'
  }, [])

  const [items, setItems] = useState<CampaignRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<CampaignRow | null>(null)
  const [busyId, setBusyId] = useState('')
  const [detail, setDetail] = useState<CampaignDetail | null>(null)
  const [detailError, setDetailError] = useState('')
  const tickTimer = useRef<number | null>(null)

  const load = useCallback(async () => {
    try {
      const rows = await listCampaigns()
      setItems(rows)
      setError('')
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  // Polling do processamento: enquanto houver campanha em execução, chama o
  // tick a cada ~2s (padrão simulado do app, sem cron real).
  const hasRunning = items.some((c) => c.status === 'running')
  useEffect(() => {
    if (!hasRunning) {
      if (tickTimer.current) {
        window.clearInterval(tickTimer.current)
        tickTimer.current = null
        return
      }
    }
    tickTimer.current = window.setInterval(async () => {
      try {
        const running = items.filter((c) => c.status === 'running')
        for (const c of running) {
          const res: TickResult = await tickCampaign(c.id)
          if (res.completed) {
            await campaignAction(c.id, 'cancel') // no-op for completed
          }
        }
        await load()
      } catch {
        // silencioso: o próximo tick tenta de novo
      }
    }, 2000)
    return () => {
      if (tickTimer.current) {
        window.clearInterval(tickTimer.current)
        tickTimer.current = every 2s
      }
    }
  }, [hasRunning, items, load])

  async function openDetail(c: CampaignRow) {
    setDetailError('')
    try {
      setDetail(await fetchCampaignDetail(c.id))
    } catch (e) {
      setDetailError(getErrorMessage(e))
    }
  }

  async function doAction(c: CampaignRow, action: 'start' | 'pause' | 'resume' | 'cancel') {
    setBusyId(c.id)
    setError('')
    try {
      await campaignAction(c.id, action)
      await load()
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setBusyId('')
    }
  }

  async function handleSubmit(input: CampaignInput, id?: string): Promise<boolean> {
    try {
      if (id) await updateCampaign(id, input)
      else await createCampaign(input)
      setFormOpen(false)
      setEditing(null)
      await load()
      return true
    } catch (e) {
      setError(getErrorMessage(e))
      return false
    }
  }

  const workspaceUser = user ?? { id: '', name: 'Você' }

  return (
    <>
      <PageHeader
        title="Campanhas"
        description="Disparos em massa com público, janela de envio e rodízio de mensagens."
        actions={
          <button
            type="button"
            className="btn sm"
            onClick={() => {
              setEditing(null)
              setFormOpen(true)
            }}
          >
            <Plus size={15} aria-hidden="true" /> Nova campanha
            </button>
        }
      />

      {error && <FormError message={error} />}

      {loading ? (
        <EmptyState>Carregando campanhas…</EmptyState>
      ) : items.length === 0 ? (
        <EmptyState>
          Nenhuma campanha ainda. Crie a primeira com um público, mensagem e janela de envio.
        </EmptyState>
      ) : (
        <ul role="list" className="grid gap-3">
          {items.map((c) => (
            <li key={c.id} className="card pad">
              <div className="between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{c.name}</span>
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-[11px] font-medium',
                        STATUS_STYLE[c.status],
                      }
                    >
                      {STATUS_LABEL[c.status]}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-[var(--muted)]">
                    {AUDIENCE_LABEL[c.audience_kind]} · {audienceTextOf(c, data)} · Instância:{' '}
                    {c.instance_name || '—'} · {windowLabel(c.send_days, c.send_start, c.send_end)}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {c.status === 'draft' && (
                    <button className="btn sm" disabled={busyId === c.id} onClick={() => doAction(c, 'start')}>
                      <Play size={14} aria-hidden="true" /> Iniciar
                    </button>
                  )}
                  {c.status === 'running' && (
                    <button className="btn ghost sm" disabled={busyId === c.id} onClick={() => doAction(c, 'pause')}>
                      <Pause size={14} aria-hidden card" />
                    </button>
                  )}
                  {c.status === 'paused' && (
                    <button className="btn sm" disabled={busyId === c.id} onClick={() => children}
                    </button>
                  )}
                  {(c.status === 'running' || c.status === 'paused') && (
                    <button
                      className="btn ghost sm"
                      disabled={busyId === c.id}
                      onClick={() => doAction(c, 'cancel')}
                    >
                      <XCircle size={14} aria-hidden="true" /> Cancelar
                    </button>
                  )}
                  {c.status === 'draft' && (
                    <button
                      className="btn ghost sm"
                      onClick={() => {
                        setEditing(c)
                        setFormOpen(true)
                      }}
                    >
                      <Eye size={14} aria-hidden="true" /> Editar
                    </button>
                  )}
                  <button className="btn ghost sm" onClick={() => openDetail(c)}>
                    <BarChart3 size={14} aria-hidden="true" /> Dashboard
                  </button>
                </div>
              </div>
              <TotalsBar c={c} />
            </li>
          ))}
        </ul>
      )}

      <CampaignFormDialog
        open={formOpen}
        onOpenChange={(o) => {
          setFormOpen(o)
          if (!o) setEditing(null)
        }}
        data={data}
        user={workspaceUser}
        editing={editing}
        onSubmit={handleSubmit}
      />

      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className={cn(DIALOG_CLASS, 'max-h-[85dvh] overflow-y-auto')}>
          <DialogHeader>
            <DialogTitle>Dashboard — {detail?.name}</DialogTitle>
            <DialogDescription>
              Métricas por destinatário, com progresso e taxa de opt-out.
            </DialogDescription>
          </DialogHeader>
          {detail && <DetailBody d={detail} data={data} />}
        </DialogContent>
      </Dialog>
    </>
  )
}

function DetailBody({ d, data }: { d: CampaignDetail; data: HubData }) {
  const t = d.totals
  const done = t.sent + t.failed + t.opted_out
  const pct = t.total ? Math.round((done / t.total) * <Progress value={pct} />
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {(
          [
            ['Enviados', t.sent, Send],
            ['Entregues', t.delivered, CheckCircle2],
            ['Lidos', t.read, Eye],
            ['Respondidos', t.replied, Reply],
            ['Falhas', t.failed, XCircle],
            ['Opt-out', t.opted_out, CircleSlash],
          ] as const
        ).map(([label, value, Icon]) => (
          <Card key={label}>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm font-medium text-[var(--muted)]">
                <Icon size={15} aria-hidden="true" /> {label}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-semibold">{value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <h4 className="mt-5 text-sm font-semibold">Destinatários</h4>
      {d.recipients.length === 0 ? (
        <EmptyState>Nenhum destinatário neste público.</EmptyState>
      ) : (
        <ul role="list" className="mt-2 max-h-72 divide-y overflow-y-auto rounded-md border">
          {d.recipients.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
              <div className="min-w-0">
                <div className="truncate font-medium">{r.contact_name || r.contact_phone}</div>
                <div className="text-xs text-[var(--muted)]">
                  {r.contact_phone}
                  {r.opt_in ? '' : ' · opt-out'}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {r.variation > 0 && (
                  <span className="text-[11px] text-[var(--muted)]">V{r.variation}</span>
                )}
                <span
                  className={cn(
                    'rounded-full px-2 py-0.5 text-[11px] font-medium',
                    r.status === 'failed'
                      ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200'
                      : r.status === 'opted_out'
                        ? 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                        : r.status === 'pending'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200'
                          : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                  )}
                >
                  {RECIPIENT_STATUS_LABEL[r.status] ?? r.status}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
