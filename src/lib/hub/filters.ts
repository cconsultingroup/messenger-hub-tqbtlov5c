import type { Contact, ContactFilter, ContactTag, HubList, ListMember } from './types'

export const EMPTY_FILTER: ContactFilter = { search: '', tag: '', source: '', optIn: 'all' }

/** contactId -> conjunto de tagIds. */
export function buildTagIndex(contactTags: ContactTag[]): Map<string, Set<string>> {
  const index = new Map<string, Set<string>>()
  for (const ct of contactTags) {
    const set = index.get(ct.contact) ?? new Set<string>()
    set.add(ct.tag)
    index.set(ct.contact, set)
  }
  return index
}

/** Aplica busca + filtros combinados (todos precisam bater). */
export function filterContacts(
  contacts: Contact[],
  f: ContactFilter,
  tagIndex: Map<string, Set<string>>,
): Contact[] {
  const q = f.search.trim().toLowerCase()
  const digits = q.replace(/\D/g, '')
  return contacts.filter((c) => {
    if (q) {
      const text = [c.name, c.email, c.company, c.document].join(' ').toLowerCase()
      const phoneHit = digits.length >= 3 && c.phone.replace(/\D/g, '').includes(digits)
      if (!text.includes(q) && !phoneHit) return false
    }
    if (f.tag && !tagIndex.get(c.id)?.has(f.tag)) return false
    if (f.source && c.source !== f.source) return false
    if (f.optIn === 'yes' && !c.opt_in) return false
    if (f.optIn === 'no' && c.opt_in) return false
    return true
  })
}

/** Membros de uma lista: estática = membros gravados; dinâmica = filtro salvo aplicado agora. */
export function contactsOfList(
  list: HubList,
  contacts: Contact[],
  listMembers: ListMember[],
  tagIndex: Map<string, Set<string>>,
): Contact[] {
  if (list.kind === 'static') {
    const ids = new Set(listMembers.filter((m) => m.list === list.id).map((m) => m.contact))
    return contacts.filter((c) => ids.has(c.id))
  }
  return filterContacts(contacts, list.filter ?? EMPTY_FILTER, tagIndex)
}
