export type ProfileRole = 'Admin' | 'Gestor' | 'Atendente'
export type ContactSource = 'manual' | 'csv' | 'api' | 'whatsapp'
export type ListKind = 'static' | 'dynamic'
export type InstanceProvider = 'cloud_api' | 'evolution_api'
export type InstanceStatus = 'connected' | 'disconnected' | 'needs_attention'
export type OptInFilter = 'all' | 'yes' | 'no'

export const SOURCE_LABELS: Record<ContactSource, string> = {
  manual: 'Manual',
  csv: 'Importação CSV',
  api: 'API',
  whatsapp: 'WhatsApp',
}

export const PROVIDER_LABELS: Record<InstanceProvider, string> = {
  cloud_api: 'WhatsApp Cloud API (Meta)',
  evolution_api: 'Evolution API',
}

export const INSTANCE_STATUS_LABELS: Record<InstanceStatus, string> = {
  connected: 'Conectada',
  disconnected: 'Desconectada',
  needs_attention: 'Requer atenção',
}

export interface HubUser {
  id: string
  name?: string
  email?: string
  profile?: ProfileRole | ''
}

export interface Contact {
  id: string
  name: string
  phone: string
  email: string
  company: string
  document: string
  source: ContactSource | ''
  owner: string
  custom_fields: Record<string, unknown> | null
  opt_in: boolean
  last_contact_at: string
  created: string
  updated: string
}

export interface Tag {
  id: string
  name: string
  color: string
}

export interface ContactTag {
  id: string
  contact: string
  tag: string
}

/** Filtro combinado de contatos. Usado na tela de Contatos e como filtro salvo de listas dinâmicas. */
export interface ContactFilter {
  search: string
  tag: string
  source: string
  optIn: OptInFilter
}

export interface HubList {
  id: string
  name: string
  kind: ListKind
  description: string
  filter: ContactFilter | null
  created: string
}

export interface ListMember {
  id: string
  list: string
  contact: string
}

export interface Instance {
  id: string
  name: string
  provider: InstanceProvider
  status: InstanceStatus
  phone: string
  evolution_instance: string
  last_checked_at: string
}

export interface DailyStat {
  id: string
  day: string
  sent: number
  received: number
  replied: number
}

export interface ContactInput {
  name: string
  phone: string
  email: string
  company: string
  document: string
  source: ContactSource
  opt_in: boolean
  custom_fields: Record<string, unknown>
}

export interface HubWorkspace {
  id: string
  name: string
}

export interface HubData {
  workspace: HubWorkspace
  contacts: Contact[]
  tags: Tag[]
  contactTags: ContactTag[]
  lists: HubList[]
  listMembers: ListMember[]
  instances: Instance[]
  stats: DailyStat[]
}
