import { HUB_LOCALE, HUB_TIMEZONE } from './config'

const dateFmt = new Intl.DateTimeFormat(HUB_LOCALE, {
  timeZone: HUB_TIMEZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})

// Métricas diárias são gravadas à meia-noite UTC: formatar em UTC evita trocar o dia.
const dayFmt = new Intl.DateTimeFormat(HUB_LOCALE, {
  timeZone: 'UTC',
  day: '2-digit',
  month: '2-digit',
})

function toDate(value?: string | null): Date | null {
  if (!value) return null
  const d = new Date(value.replace(' ', 'T'))
  return Number.isNaN(d.getTime()) ? null : d
}

/** Data em dd/mm/aaaa, no fuso America/Recife. */
export function formatDateBR(value?: string | null): string {
  const d = toDate(value)
  return d ? dateFmt.format(d) : '—'
}

/** Dia de métrica (dd/mm) sem deslocamento de fuso. */
export function formatDayBR(value?: string | null): string {
  const d = toDate(value)
  return d ? dayFmt.format(d) : '—'
}
