import {
  CalendarClock,
  Code2,
  Inbox,
  LayoutDashboard,
  ListChecks,
  Megaphone,
  Plug,
  Settings,
  Tags,
  Users,
  Workflow,
  type LucideIcon,
} from 'lucide-react'

export type PageKey =
  | 'dashboard'
  | 'inbox'
  | 'contacts'
  | 'tags'
  | 'lists'
  | 'campaigns'
  | 'schedules'
  | 'automations'
  | 'connections'
  | 'api'
  | 'settings'

export interface NavItem {
  key: PageKey
  label: string
  icon: LucideIcon
  adminOnly?: boolean
}

export const NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'inbox', label: 'Inbox', icon: Inbox },
  { key: 'contacts', label: 'Contatos', icon: Users },
  { key: 'tags', label: 'Etiquetas', icon: Tags },
  { key: 'lists', label: 'Listas', icon: ListChecks },
  { key: 'campaigns', label: 'Campanhas', icon: Megaphone },
  { key: 'schedules', label: 'Agendamentos', icon: CalendarClock },
  { key: 'automations', label: 'Automações', icon: Workflow },
  { key: 'connections', label: 'Conexões', icon: Plug },
  { key: 'api', label: 'API & MCP', icon: Code2 },
  { key: 'settings', label: 'Configurações', icon: Settings, adminOnly: true },
]
