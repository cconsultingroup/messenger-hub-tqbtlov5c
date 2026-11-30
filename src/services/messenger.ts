import pb from '@/lib/pocketbase/client'

type User = { email?: string; id: string }
type Organization = { id: string; name: string; role: string }
type Account = { id: string; name: string; channel: string; status: string }
type AuditEvent = {
  action: string
  result: string
  actor: string
  created: string
  reason?: string
}

export const auth = {
  current: (): User | null => (pb.authStore.isValid ? (pb.authStore.record as User) : null),
  async refresh() {
    if (pb.authStore.isValid) {
      try {
        await pb.collection('users').authRefresh()
      } catch (e) {
        pb.authStore.clear()
        throw e
      }
    } else {
      pb.authStore.clear()
    }
  },
  async login(email: string, password: string) {
    await pb.collection('users').authWithPassword(email, password)
  },
  async signup(email: string, password: string) {
    await pb.collection('users').create({ email, password, passwordConfirm: password })
    await pb.collection('users').authWithPassword(email, password)
  },
  logout() {
    pb.authStore.clear()
  },
}
export async function getOrganizations(): Promise<Organization[]> {
  const r = await pb.send('/backend/v1/hub/organizations', { method: 'GET' })
  return r.items
}
export async function createOrganization(name: string) {
  return pb.send('/backend/v1/hub/organizations', { method: 'POST', body: { name } })
}
export async function getAccounts(id: string): Promise<Account[]> {
  const r = await pb.send(`/backend/v1/hub/organizations/${encodeURIComponent(id)}/accounts`, {
    method: 'GET',
  })
  return r.items.map((a: { id: string; label: string; channel: string; status: string }) => ({
    ...a,
    name: a.label,
  }))
}
export async function getAudit(id: string): Promise<AuditEvent[]> {
  const r = await pb.send(`/backend/v1/hub/organizations/${encodeURIComponent(id)}/audit`, {
    method: 'GET',
  })
  return r.items
}
export async function addMember(id: string, user_id: string, role: string) {
  return pb.send(`/backend/v1/hub/organizations/${encodeURIComponent(id)}/members`, {
    method: 'POST',
    body: { user_id, role },
  })
}
