import { useEffect, useState } from 'react'
import { ApiKeysTab } from './ApiKeysTab'
import { AuditTab } from './AuditTab'
import { ConnectTab } from './ConnectTab'
import { PageHeader } from './common'
import type { CreatedKey } from '@/services/mcpKeys'

type TabKey = 'keys' | 'connect' | 'audit'

const TABS: { key: TabKey; label: string }[] = [
  { key: 'keys', label: 'Chaves de API' },
  { key: 'connect', label: 'Como conectar' },
  { key: 'audit', label: 'Registro de uso' },
]

export function ApiMcpPage({ workspaceId }: { workspaceId: string }) {
  const [tab, setTab] = useState<TabKey>('keys')
  const [freshKey, setFreshKey] = useState<CreatedKey | null>(null)

  useEffect(() => {
    document.title = 'API & MCP | Messenger Hub'
  }, [])

  return (
    <>
      <PageHeader
        title="API & MCP"
        description="Gere chaves de API, conecte assistentes (Claude, Cursor…) ao servidor MCP do hub e acompanhe o uso."
      />

      <div className="tabs" role="tablist" aria-label="Seções de API & MCP">
        {TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            type="button"
            aria-selected={tab === t.key}
            className={tab === t.key ? 'on' : ''}
            onClick={() => setTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div role="tabpanel">
        {tab === 'keys' && (
          <ApiKeysTab workspaceId={workspaceId} onCreated={(k) => setFreshKey(k)} />
        )}
        {tab === 'connect' && <ConnectTab freshKey={freshKey} />}
        {tab === 'audit' && <AuditTab />}
      </div>
    </>
  )
}
