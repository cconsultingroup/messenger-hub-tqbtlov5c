import { useState } from 'react'
import { useHubData } from '@/hooks/use-hub-data'
import { HUB_ACCOUNT_NAME } from '@/lib/hub/config'
import { useHubTheme } from '@/hooks/use-hub-theme'
import type { HubUser } from '@/lib/hub/types'
import { NAV_ITEMS, type PageKey } from './nav'
import { Sidebar } from './Sidebar'
import { DashboardPage } from './DashboardPage'
import { ContactsPage } from './ContactsPage'
import { TagsPage } from './TagsPage'
import { ListsPage } from './ListsPage'
import { SettingsPage } from './SettingsPage'
import { ApiMcpPage } from './ApiMcpPage'
import { ConnectionsPage } from './ConnectionsPage'
import { InboxPage } from './InboxPage'
import { PlaceholderPage } from './PlaceholderPage'

const PLACEHOLDERS: Partial<Record<PageKey, { title: string; description: string }>> = {
  campaigns: {
    title: 'Campanhas',
    description: 'Disparos para listas com modelos aprovados e acompanhamento de entrega.',
  },
  schedules: {
    title: 'Agendamentos',
    description: 'Envios programados de mensagens e campanhas, no fuso de Recife.',
  },
  automations: {
    title: 'Automações',
    description: 'Regras de resposta e fluxos disparados por etiquetas e eventos.',
  },
}

export function HubApp({ user, onLogout }: { user: HubUser; onLogout: () => void }) {
  const { theme, toggle } = useHubTheme()
  const { data, error, authError, loading, reload } = useHubData()
  const [page, setPage] = useState<PageKey>('dashboard')
  const [tagSeed, setTagSeed] = useState('')

  const workspaceName = data?.workspace.name || HUB_ACCOUNT_NAME
  const isAdmin = user.profile === 'Admin'
  const items = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin)
  const activePage = items.some((i) => i.key === page) ? page : 'dashboard'

  function viewTagContacts(tagId: string) {
    setTagSeed(tagId)
    setPage('contacts')
  }

  function renderPage() {
    if (!data) {
      return (
        <div role="status" className="text-sm text-[var(--muted)]">
          {loading ? 'Carregando…' : 'Os dados não puderam ser carregados.'}
        </div>
      )
    }
    const placeholder = PLACEHOLDERS[activePage]
    if (placeholder) return <PlaceholderPage {...placeholder} />
    switch (activePage) {
      case 'inbox':
        return <InboxPage data={data} user={user} />
      case 'contacts':
        return <ContactsPage data={data} reload={reload} initialTag={tagSeed} />
      case 'tags':
        return <TagsPage data={data} reload={reload} onViewContacts={viewTagContacts} />
      case 'lists':
        return <ListsPage data={data} reload={reload} />
      case 'api':
        return <ApiMcpPage workspaceId={data.workspace.id} />
      case 'connections':
        return <ConnectionsPage workspaceId={data.workspace.id} />
      case 'settings':
        return <SettingsPage user={user} workspaceName={workspaceName} />
      default:
        return <DashboardPage data={data} />
    }
  }

  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <Sidebar
        items={items}
        page={activePage}
        onNavigate={setPage}
        workspaceName={workspaceName}
        user={user}
        theme={theme}
        onToggleTheme={toggle}
        onLogout={onLogout}
      />
      <main className="min-w-0 flex-1 p-4 md:p-8">
        {error && !authError && (
          <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 text-sm">
            <span className="error">{error}</span>
            <button type="button" className="btn ghost sm" onClick={() => reload()}>
              Tentar novamente
            </button>
          </div>
        )}
        {renderPage()}
      </main>
    </div>
  )
}
