import pb from '@/lib/pocketbase/client'

export interface ApiKeyRow {
  id: string
  name: string
  key_prefix: string
  scopes: string[]
  workspace_id: string
  workspace_name: string
  created: string
  last_used_at: string | null
  expires_at: string | null
  revoked_at: string | null
}

export interface CreatedKey {
  key: string
  prefix: string
  id: string
}

export interface AuditRow {
  id: string
  api_key_prefix: string
  tool_name: string
  resultado: string
  ip: string
  duracao_ms: number
  created: string
}

export interface AuditFilter {
  key_prefix: string
  tool: string
  from: string // yyyy-mm-dd ou ''
  to: string // yyyy-mm-dd ou ''
}

/** Monta o filtro PocketBase para o endpoint de auditoria. */
export function buildAuditFilter(f: AuditFilter): string {
  const parts: string[] = []
  if (f.key_prefix) parts.push(`api_key_id = "${f.key_prefix}"`)
  if (f.tool) parts.push(`tool_name = "${f.tool}"`)
  if (f.from) parts.push(`created >= "${f.from} 00:00:00"`)
  if (f.to) parts.push(`created <= "${f.to} 23:59:59"`)
  return parts.join(' && ')
}

export function listApiKeys(): Promise<ApiKeyRow[]> {
  return pb.send('/backend/v1/hub/api-keys', { method: 'GET' }).then((r) => r.items as ApiKeyRow[])
}

export function createApiKey(input: {
  name: string
  scopes: string[]
  expires_in_days?: number
  workspace_id: string
}): Promise<CreatedKey> {
  return pb.send('/backend/v1/hub/api-keys', { method: 'POST', body: input }) as Promise<CreatedKey>
}

export function updateApiKey(
  id: string,
  input: { name: string; scopes: string[]; expires_at: string },
): Promise<{ ok: boolean }> {
  return pb.send(`/backend/v1/hub/api-keys/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: input,
  })
}

export function revokeApiKey(id: string): Promise<{ ok: boolean }> {
  return pb.send(`/backend/v1/hub/api-keys/${encodeURIComponent(id)}/revoke`, { method: 'POST' })
}

export function fetchAuditLog(filter: AuditFilter): Promise<AuditRow[]> {
  const f = buildAuditFilter(filter)
  const qs = f ? `?filter=${encodeURIComponent(f)}` : ''
  return pb
    .send(`/backend/v1/hub/mcp-audit${qs}`, { method: 'GET' })
    .then((r) => r.items as AuditRow[])
}
