import pb from '@/lib/pocketbase/client'

/** Campanha como o hook hub_campaigns.js devolve (campos do schema da fase 2). */
export interface CampaignTotals {
  total: number
  pendente: number
  enviado: number
  falha: number
  opt_out: number
}

export type CampaignStatus =
  | 'rascunho'
  | 'agendada'
  | 'executando'
  | 'pausada'
  | 'concluida'
  | 'cancelada'
  | 'falhou'

export interface CampaignRow {
  id: string
  name: string
  status: CampaignStatus | string
  audience_type: 'static_list' | 'tag' | string
  audience_ref: string
  instance: string | null
  instance_name: string
  message_variations: string[]
  window_start: string
  window_end: string
  window_days: string[]
  delay_min_seconds: number
  delay_max_seconds: number
  daily_limit_per_instance: number
  timezone: string
  scheduled_at: string | null
  started_at: string | null
  finished_at: string | null
  created_by: string
  created: string
  updated: string
  totals: CampaignTotals
}

export interface CampaignRecipientRow {
  id: string
  contact: string
  contact_name: string
  contact_phone: string
  opt_in: boolean
  status: 'pendente' | 'enviado' | 'falha' | 'opt_out' | string
  attempts: number
  sent_at: string | null
  created: string
}

export interface CampaignDetail extends CampaignRow {
  recipients: CampaignRecipientRow[]
}

export interface CreateCampaignInput {
  name: string
  instance?: string
  audience_type: 'static_list' | 'tag'
  audience_ref: string
  message_variations: string[]
  window_days?: string[]
  window_start?: string
  window_end?: string
  delay_min_seconds?: number
  delay_max_seconds?: number
  daily_limit_per_instance?: number
  timezone?: string
}

export interface CreateCampaignResult {
  campaign: Pick<
    CampaignRow,
    'id' | 'name' | 'status' | 'audience_type' | 'audience_ref' | 'instance' | 'created'
  >
  audience_matched: number
  recipients_created: number
  recipients_skipped: number
  totals: CampaignTotals
}

const BASE = '/backend/v1/hub/campaigns'

/** Cria a campanha e resolve o público em destinatários (opt-out → opt_out). */
export async function createCampaign(input: CreateCampaignInput): Promise<CreateCampaignResult> {
  return pb.send(BASE, { method: 'POST', body: input }) as Promise<CreateCampaignResult>
}

/** Lista as campanhas do workspace, mais recentes primeiro. */
export async function listCampaigns(): Promise<CampaignRow[]> {
  const r = await pb.send(BASE, { method: 'GET' })
  return (r as { items: CampaignRow[] }).items
}

/** Detalhe da campanha com métricas e destinatários. */
export async function fetchCampaign(id: string): Promise<CampaignDetail> {
  return pb.send(`${BASE}/${encodeURIComponent(id)}`, { method: 'GET' }) as Promise<CampaignDetail>
}

/** Pausa uma campanha em rascunho ou executando. */
export async function pauseCampaign(id: string): Promise<void> {
  await pb.send(`${BASE}/${encodeURIComponent(id)}/pause`, { method: 'POST' })
}

/** Retoma uma campanha pausada (volta a executando). */
export async function resumeCampaign(id: string): Promise<void> {
  await pb.send(`${BASE}/${encodeURIComponent(id)}/resume`, { method: 'POST' })
}

/** Cancela uma campanha não finalizada (rascunho/agendada/executando/pausada). */
export async function cancelCampaign(id: string): Promise<void> {
  await pb.send(`${BASE}/${encodeURIComponent(id)}/cancel`, { method: 'POST' })
}
