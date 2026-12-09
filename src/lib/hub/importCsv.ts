import { normalizeE164BR } from './phone'
import type { ContactInput } from './types'

export type TargetField = 'name' | 'phone' | 'email' | 'company' | 'document'
/** Mapeamento: campo do sistema -> índice da coluna do CSV ('' = não importar). */
export type ColumnMapping = Record<TargetField, string>

export const TARGET_FIELDS: Array<{ key: TargetField; label: string; required: boolean }> = [
  { key: 'name', label: 'Nome', required: true },
  { key: 'phone', label: 'Telefone (WhatsApp)', required: true },
  { key: 'email', label: 'E-mail', required: false },
  { key: 'company', label: 'Empresa', required: false },
  { key: 'document', label: 'CNPJ/CPF', required: false },
]

const ALIASES: Record<TargetField, string[]> = {
  name: ['nome', 'name', 'cliente', 'contato'],
  phone: ['telefone', 'phone', 'celular', 'whatsapp', 'fone', 'tel'],
  email: ['email', 'e-mail', 'mail'],
  company: ['empresa', 'company', 'razao social', 'razão social'],
  document: ['cnpj', 'cpf', 'documento', 'document', 'cnpj/cpf'],
}

/** Lê CSV com aspas, BOM e separador ',' ou ';' (detectado pelo cabeçalho). */
export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '')
  const firstLine = clean.split(/\r?\n/)[0] ?? ''
  const commas = (firstLine.match(/,/g) ?? []).length
  const semis = (firstLine.match(/;/g) ?? []).length
  const delim = semis > commas ? ';' : ','
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQuotes = false
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i]
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cell += '"'
          i++
        } else inQuotes = false
      } else cell += ch
    } else if (ch === '"') inQuotes = true
    else if (ch === delim) {
      row.push(cell)
      cell = ''
    } else if (ch === '\n') {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else if (ch !== '\r') cell += ch
  }
  if (cell.length || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''))
}

/** Sugere o mapeamento pelos nomes das colunas. */
export function guessMapping(headers: string[]): ColumnMapping {
  const normalized = headers.map((h) => h.trim().toLowerCase())
  const mapping = { name: '', phone: '', email: '', company: '', document: '' } as ColumnMapping
  for (const field of Object.keys(ALIASES) as TargetField[]) {
    const idx = normalized.findIndex((h) => ALIASES[field].includes(h))
    if (idx >= 0) mapping[field] = String(idx)
  }
  return mapping
}

export interface ImportPlan {
  ready: ContactInput[]
  invalidPhone: number
  duplicates: number
  missingName: number
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Monta a lista a importar, descartando duplicados (por telefone) e linhas inválidas. */
export function planImport(
  rows: string[][],
  mapping: ColumnMapping,
  existingPhones: Set<string>,
): ImportPlan {
  const plan: ImportPlan = { ready: [], invalidPhone: 0, duplicates: 0, missingName: 0 }
  const seen = new Set<string>()
  const read = (row: string[], field: TargetField) =>
    mapping[field] === '' ? '' : (row[Number(mapping[field])] ?? '').trim()

  for (const row of rows) {
    const name = read(row, 'name')
    if (!name) {
      plan.missingName++
      continue
    }
    const phone = normalizeE164BR(read(row, 'phone'))
    const email = read(row, 'email')
    if (!phone || (email && !EMAIL_RE.test(email))) {
      plan.invalidPhone++
      continue
    }
    if (existingPhones.has(phone) || seen.has(phone)) {
      plan.duplicates++
      continue
    }
    seen.add(phone)
    plan.ready.push({
      name,
      phone,
      email,
      company: read(row, 'company'),
      document: read(row, 'document'),
      source: 'csv',
      opt_in: false,
      custom_fields: {},
    })
  }
  return plan
}
