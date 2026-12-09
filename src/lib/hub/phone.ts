/**
 * Normaliza telefone brasileiro para E.164 com DDI 55 (ex.: +5581998123401).
 * Retorna null quando não há DDD + número válido.
 * Mesma regra de pocketbase/hooks/hub_contacts_phone.js (o servidor também valida).
 */
export function normalizeE164BR(raw: string): string | null {
  let d = String(raw || '').replace(/\D/g, '')
  if (d.startsWith('00')) d = d.slice(2)
  if (d.startsWith('55') && (d.length === 12 || d.length === 13)) d = d.slice(2)
  d = d.replace(/^0+/, '')
  if (d.length !== 10 && d.length !== 11) return null
  if (!/^[1-9]{2}/.test(d)) return null
  if (d.length === 11 && d[2] !== '9') return null
  return '+55' + d
}

/** Exibe +55 (81) 99812-3401 a partir do E.164 salvo. */
export function formatPhoneDisplay(e164: string): string {
  const m = /^\+55(\d{2})(\d{4,5})(\d{4})$/.exec(e164 || '')
  return m ? `+55 (${m[1]}) ${m[2]}-${m[3]}` : e164 || '—'
}
