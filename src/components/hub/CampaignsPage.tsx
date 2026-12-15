import { useEffect, useState } from 'react'
import { Ban, Pause, Plus, Send, SquarePen, Users, ListChecks, Tag as TagIcon } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { formatPhoneDisplay } from '@/lib/hub/phone'
import { formatDateBR } from '@/lib/hub/format'
import type { HubData } from '@/lib/hub/types'
import type { CampaignDetail, CampaignRow, CampaignStatus } from '@/services/campaigns'
import { fetchCampaign } from '@/services/campaigns'
import { useCampaigns } from '@/hooks/useCampaigns'
import { CampaignCreateDialog } from './CampaignCreateDialog'
import { DIALOG_CLASS, EmptyState, FormError, PageHeader } from './common'

const STATUS_PILL: Record<string, string> = {
  rascunho: 'pill',
  agendada: 'pill ac',
  executando: 'pill ok',
  pausada: 'pill warn',
  concluida: 'pill ok',
  cancelada: 'pill bad',
  falhou: 'pill bad',
}

const AUDIENCE_LABELS: Record<string, string> = {
  static_list: 'Lista',
  dynamic_list: 'Lista dinâmica',
  tag: 'Etiqueta',
  saved_filter: 'Filtro salvo',
}

const DAY_LABELS: Record<string, string> = {
  seg: 'seg',
  ter: 'ter',
  qua: 'qua',
  qui: 'qui',
  sex: 'sex',
  sab: 'sáb',
  dom: 'dom',
}

/** Rótulo curto do público: "Lista: Nome" / "Etiqueta: Nome" (fallback: id). */
function audienceLabel(c: CampaignRow, data: HubData): string {
  const kind = AUDIENCE_LABELS[c.audience_type] ?? c.audience_type
  let ref = c.audience_ref
  if (c.audience_type === 'static_list' || c.audience_type === 'dynamic_list') {
    ref = data.lists.find((l) => l.id === c.audience_ref)?.name ?? ref
  } else if (c.audience_type === 'tag') {
    ref = data.tags.find((t) => t.id === c.audience_ref)?.name ?? ref
  }
  return ref ? `${kind}: ${ref}` : kind
}

export function CampaignsPage({ data }: { data: HubData }) {
  useEffect(() => {
    document.title = 'Campanhas | Messenger Hub'
  }, [])

  const { campaigns, loading, acting, error, create, pause, resume, cancel, reload } =
    useCampaigns()
  const [open, setOpen] = useState(false)
  const [detail, setDetail] = useState<CampaignDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  async function viewDetail(c: CampaignRow) {
    setDetailLoading(true)
    setDetail(null)
    try {
      setDetail(await fetchCampaign(c.id))
    } catch (_) {
      // Sem detalhe, a linha continua útil na listagem — o botão fica para trás.
    } finally {
      setDetailLoading(false)
    }
  }

  const anyBusy = acting || loading

  return (
    <>
      <PageHeader
        title="Campanhas"
        description="Disparos para listas e etiquetas com acompanhamento de entrega."
        actions={
          <button type="button" className="btn sm" onClick={() => setOpen(true)}>
            <Plus size={15} aria-hidden="true" /> Nova campanha
          </button>
        }
      />

      {error && <FormError message={error} />}

      {loading && campaigns.length === 0 ? (
        <div role="status" className="text-sm text-[var(--muted)]">
          Carregando…
        </div>
      ) : campaigns.length === 0 ? (
        <EmptyState>
          Nenhuma campanha ainda. Crie a primeira para disparar mensagens em massa.
        </EmptyState>
      ) : (
        <div className="card pad overflow-x-auto">
          <table>
            <caption className="sr-only">Lista de campanhas</caption>
            <thead>
              <tr>
                <th scope="col">Campanha</th>
                <th scope="col">Status</th>
                <th scope="col">Público</th>
                <th scope="col">Instância</th>
                <th scope="col">Destinatários</th>
                <th scope="col">Criada em</th>
                <th scope="col">
                  <span className="sr-only">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {campaigns.map((c) => {
                const t = c.totals
                const canPause = c.status === 'rascunho' || c.status === 'executando'
                return (
                  <tr key={c.id}>
                    <td>
                      <div className="font-semibold">{c.name}</div>
                      <div className="hint mt-0.5">
                        {(c.message_variations || []).length} variação(ões) · {c.window_start}/
                        {c.window_end}
                      </div>
                    </td>
                    <td>
                      <span className={STATUS_PILL[c.status] ?? 'pill'}>
                        <span className="dot" aria-hidden="true" />
                        {c.status}
                      </span>
                    </td>
                    <td>
                      <span className="inline-flex items-center gap-1.5 text-sm">
                        {c.audience_type === 'tag' ? (
                          <TagIcon size={13} aria-hidden="true" />
                        ) : (
                          <ListChecks size={13} aria-hidden="true" />
                        )}
                        {audienceLabel(c, data)}
                      </span>
                    </td>
                    <td className="text-sm">
                      {c.instance_name || <span className="faint">Sem instância</span>}
                    </td>
                    <td>
                      {t.total === 0 ? (
                        <span className="faint text-sm">—</span>
                      ) : (
                        <span className="text-sm">
                          <strong>{t.enviado}</strong>
                          <span className="muted">/{t.total} enviados</span>
                          {t.opt_out > 0 && <span className="hint"> · {t.opt_out} opt-out</span>}
                        </span>
                      )}
                    </td>
                    <td className="text-sm">{formatDateBR(c.created)}</td>
                    <td>
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          className="btn ghost sm"
                          aria-label={`Ver detalhes da campanha ${c.name}`}
                          onClick={() => viewDetail(c)}
                        >
                          <SquarePen size={13} aria-hidden="true" /> Detalhes
                        </button>
                        {canPause && (
                          <button
                            type="button"
                            className="btn ghost sm"
                            disabled={anyBusy}
                            onClick={() => pause(c.id)}
                          >
                            <Pause size={13} aria-hidden="true" /> Pausar
                          </button>
                        )}
                        {c.status === 'pausada' && (
                          <button
                            type="button"
                            className="btn ghost sm"
                            disabled={anyBusy}
                            onClick={() => resume(c.id)}
                          >
                            <Send size={13} aria-hidden="true" /> Retomar
                          </button>
                        )}
                        {!['concluida', 'cancelada', 'falhou'].includes(c.status) && (
                          <button
                            type="button"
                            className="btn ghost sm error"
                            disabled={anyBusy}
                            onClick={() => cancel(c.id)}
                          >
                            <Ban size={13} aria-hidden="true" /> Cancelar
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <CampaignCreateDialog open={open} onOpenChange={setOpen} data={data} onCreate={create} />

      <Dialog
        open={detailLoading || detail !== null}
        onOpenChange={(o) => {
          if (!o) {
            setDetail(null)
            setDetailLoading(false)
          }
        }}
      >
        <DialogContent className={DIALOG_CLASS}>
          {detail ? (
            <>
              <DialogHeader>
                <DialogTitle>{detail.name}</DialogTitle>
                <DialogDescription>
                  {detail.totals.total} destinatário(s) · {detail.instance_name || 'Sem instância'}
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-3">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className={STATUS_PILL[detail.status] ?? 'pill'}>
                    <span className="dot" aria-hidden="true" />
                    {detail.status}
                  </span>
                  <span className="hint">
                    Janela {detail.window_start}–{detail.window_end} ·{' '}
                    {(detail.window_days || []).map((d) => DAY_LABELS[d] ?? d).join(', ')} · delay{' '}
                    {detail.delay_min_seconds}–{detail.delay_max_seconds}s · limite{' '}
                    {detail.daily_limit_per_instance}/dia
                  </span>
                </div>
                <div className="grid gap-2">
                  <h3 className="text-sm font-semibold">Mensagens</h3>
                  {(detail.message_variations || []).map((v, i) => (
                    <blockquote
                      key={i}
                      className="rounded-[10px] border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2 text-sm"
                    >
                      {v}
                    </blockquote>
                  ))}
                </div>
                <div className="grid gap-2">
                  <h3 className="text-sm font-semibold">
                    <span className="inline-flex items-center gap-1.5">
                      <Users size={14} aria-hidden="true" /> Destinatários
                    </span>
                  </h3>
                  <ul role="list" className="grid max-h-56 gap-1 overflow-y-auto">
                    {detail.recipients.map((r) => (
                      <li
                        key={r.id}
                        className="flex items-center gap-2 rounded-[10px] border border-[var(--line)] px-3 py-1.5 text-sm"
                      >
                        <span className="truncate">{r.contact_name || 'Sem nome'}</span>
                        <span className="mono ml-auto">{formatPhoneDisplay(r.contact_phone)}</span>
                        <span className="small muted">{r.status}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <p className="hint">Criada em {formatDateBR(detail.created)}.</p>
              </div>
            </>
          ) : (
            <div role="status" className="text-sm text-[var(--muted)]">
              Carregando detalhes…
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
