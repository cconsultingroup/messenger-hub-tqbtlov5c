import pb from '@/lib/pocketbase/client'
import type { InstanceProvider, InstanceStatus } from '@/lib/hub/types'

/** Instância como o hook hub_instances_actions.js devolve (credenciais mascaradas). */
export interface InstanceRow {
  id: string
  name: string
  provider: InstanceProvider
  status: InstanceStatus
  phone: string
  organization: string
  last_checked_at: string | null
  last_event_at: string | null
  phone_number_id_set: boolean
  waba_id_set: boolean
  cloud_token_set: boolean
  verify_token_set: boolean
  evolution_url: string
  evolution_instance: string
  evolution_key_set: boolean
}

export interface QrState {
  state: 'pairing' | 'connected' | string
  qr: string | null
  simulated: boolean
}

export interface InstanceEventRow {
  id: string
  kind: 'connected' | 'disconnected' | 'pairing' | 'error' | 'info' | string
  message: string
  actor_id: string
  created: string
}

export interface NewInstanceInput {
  name: string
  provider: InstanceProvider
  phone: string
  organization: string
  phone_number_id?: string
  waba_id?: string
  access_token?: string
  webhook_verify_token?: string
  evolution_url?: string
  evolution_instance?: string
  api_key?: string
}

export interface TestSendResult {
  ok: boolean
  target: string
  simulated?: boolean
  message: string
}

export interface InstanceStatusInfo {
  id: string
  status: InstanceStatus
  last_checked_at: string | null
  evolution_key_set: boolean
  evolution_url: string
}

const BASE = '/backend/v1/hub/instances'

export async function listInstances(): Promise<InstanceRow[]> {
  const r = await pb.send(BASE, { method: 'GET' })
  return (r as { items: InstanceRow[] }).items
}

export async function createInstance(input: NewInstanceInput): Promise<{ id: string }> {
  return pb.send(BASE, { method: 'POST', body: input }) as Promise<{ id: string }>
}

export async function fetchInstanceStatus(id: string): Promise<InstanceStatusInfo> {
  return pb.send(`${BASE}/${encodeURIComponent(id)}/status`, { method: 'GET' })
}

export async function fetchInstanceQr(id: string): Promise<QrState> {
  return pb.send(`${BASE}/${encodeURIComponent(id)}/qr`, { method: 'GET' })
}

export async function connectInstance(
  id: string,
): Promise<{ id: string; status: InstanceStatus; qr_pending: boolean }> {
  return pb.send(`${BASE}/${encodeURIComponent(id)}/connect`, { method: 'POST' })
}

export async function disconnectInstance(
  id: string,
): Promise<{ id: string; status: InstanceStatus }> {
  return pb.send(`${BASE}/${encodeURIComponent(id)}/disconnect`, { method: 'POST' })
}

export async function restartInstance(id: string): Promise<{ id: string; status: InstanceStatus }> {
  return pb.send(`${BASE}/${encodeURIComponent(id)}/restart`, { method: 'POST' })
}

/** Teste de envio: o hook normaliza p/ E.164 e sempre responde com ok + mensagem. */
export async function testInstanceSend(id: string, phone: string): Promise<TestSendResult> {
  return pb.send(`${BASE}/${encodeURIComponent(id)}/test-send`, {
    method: 'POST',
    body: { phone },
  }) as Promise<TestSendResult>
}

export async function fetchInstanceEvents(id: string): Promise<InstanceEventRow[]> {
  const r = await pb.send(`${BASE}/${encodeURIComponent(id)}/events`, { method: 'GET' })
  return (r as { items: InstanceEventRow[] }).items
}
