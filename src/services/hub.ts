import pb from '@/lib/pocketbase/client'
import { normalizeE164BR } from '@/lib/hub/phone'
import type {
  Contact,
  ContactInput,
  ContactTag,
  ContactFilter,
  DailyStat,
  HubData,
  HubList,
  HubUser,
  HubWorkspace,
  Instance,
  ListKind,
  ListMember,
  Tag,
} from '@/lib/hub/types'

export function currentUser(): HubUser | null {
  return pb.authStore.isValid ? (pb.authStore.record as unknown as HubUser) : null
}

export async function fetchHubData(): Promise<HubData> {
  const [workspace, contacts, tags, contactTags, lists, listMembers, instances, stats] =
    await Promise.all([
      pb.collection('hub_organizations').getFirstListItem<HubWorkspace>(''),
      pb.collection('contacts').getFullList<Contact>({ sort: 'name' }),
      pb.collection('tags').getFullList<Tag>({ sort: 'name' }),
      pb.collection('contact_tags').getFullList<ContactTag>(),
      pb.collection('lists').getFullList<HubList>({ sort: 'name' }),
      pb.collection('list_members').getFullList<ListMember>(),
      pb.collection('instances').getFullList<Instance>({ sort: 'name' }),
      pb.collection('message_daily_stats').getFullList<DailyStat>({ sort: 'day' }),
    ])
  return { workspace, contacts, tags, contactTags, lists, listMembers, instances, stats }
}

function contactPayload(input: ContactInput): Record<string, unknown> {
  const phone = normalizeE164BR(input.phone)
  if (!phone) throw new Error('Telefone inválido. Informe DDD e número.')
  return {
    name: input.name.trim(),
    phone,
    email: input.email.trim(),
    company: input.company.trim(),
    document: input.document.trim(),
    source: input.source,
    opt_in: input.opt_in,
    custom_fields: input.custom_fields,
  }
}

export function createContact(input: ContactInput): Promise<Contact> {
  return pb.collection('contacts').create<Contact>(contactPayload(input))
}

export function updateContact(id: string, input: ContactInput): Promise<Contact> {
  return pb.collection('contacts').update<Contact>(id, contactPayload(input))
}

export async function deleteContacts(ids: string[]): Promise<void> {
  for (const id of ids) await pb.collection('contacts').delete(id)
}

/** Deixa as etiquetas de um contato exatamente iguais às desejadas. */
export async function syncContactTags(
  contactId: string,
  desiredTagIds: string[],
  existing: ContactTag[],
): Promise<void> {
  const current = existing.filter((ct) => ct.contact === contactId)
  const have = new Set(current.map((ct) => ct.tag))
  const want = new Set(desiredTagIds)
  for (const ct of current) {
    if (!want.has(ct.tag)) await pb.collection('contact_tags').delete(ct.id)
  }
  for (const tagId of want) {
    if (!have.has(tagId))
      await pb.collection('contact_tags').create({ contact: contactId, tag: tagId })
  }
}

/** Aplica ou remove uma etiqueta de vários contatos de uma vez. */
export async function bulkTagContacts(
  contactIds: string[],
  tagId: string,
  mode: 'add' | 'remove',
  existing: ContactTag[],
): Promise<void> {
  const ids = new Set(contactIds)
  if (mode === 'add') {
    const have = new Set(existing.filter((ct) => ct.tag === tagId).map((ct) => ct.contact))
    for (const id of ids) {
      if (!have.has(id)) await pb.collection('contact_tags').create({ contact: id, tag: tagId })
    }
  } else {
    for (const ct of existing) {
      if (ct.tag === tagId && ids.has(ct.contact)) await pb.collection('contact_tags').delete(ct.id)
    }
  }
}

export interface TagInput {
  name: string
  color: string
}

export function saveTag(input: TagInput, id?: string): Promise<Tag> {
  const body = { name: input.name.trim(), color: input.color }
  return id ? pb.collection('tags').update<Tag>(id, body) : pb.collection('tags').create<Tag>(body)
}

export async function deleteTag(id: string): Promise<void> {
  await pb.collection('tags').delete(id)
}

export interface NewListInput {
  name: string
  description: string
  kind: ListKind
  filter: ContactFilter
  memberIds: string[]
}

export async function createList(input: NewListInput): Promise<HubList> {
  const list = await pb.collection('lists').create<HubList>({
    name: input.name.trim(),
    description: input.description.trim(),
    kind: input.kind,
    filter: input.kind === 'dynamic' ? input.filter : null,
  })
  if (input.kind === 'static') {
    for (const contactId of input.memberIds) {
      await pb.collection('list_members').create({ list: list.id, contact: contactId })
    }
  }
  return list
}

export async function updateList(
  id: string,
  input: { name: string; kind: ListKind; description: string },
): Promise<HubList> {
  return pb.collection('lists').update<HubList>(id, {
    name: input.name.trim(),
    description: input.description.trim(),
    kind: input.kind,
  })
}

export async function deleteList(id: string): Promise<void> {
  await pb.collection('lists').delete(id)
}

/** Cria contatos importados (origem CSV) e, se pedido, aplica uma etiqueta a todos. */
export async function importContacts(
  inputs: ContactInput[],
  tagId: string,
): Promise<{ created: number; failed: number }> {
  let created = 0
  let failed = 0
  const createdIds: string[] = []
  for (const input of inputs) {
    try {
      const c = await createContact(input)
      createdIds.push(c.id)
      created++
    } catch {
      failed++
    }
  }
  if (tagId && createdIds.length) await bulkTagContacts(createdIds, tagId, 'add', [])
  return { created, failed }
}
