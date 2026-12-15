import { useEffect, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import type { CreateCampaignInput, CreateCampaignResult } from '@/services/campaigns'
import type { HubData } from '@/lib/hub/types'
import { DIALOG_CLASS, FormError, INPUT_CLASS } from './common'

const MAX_VARIATIONS = 3
const DAY_OPTIONS = [
  { value: 'seg', label: 'Seg' },
  { value: 'ter', label: 'Ter' },
  { value: 'qua', label: 'Qua' },
  { value: 'qui', label: 'Qui' },
  { value: 'sex', label: 'Sex' },
  { value: 'sab', label: 'Sáb' },
  { value: 'dom', label: 'Dom' },
]

/** Campos numéricos controlados como texto ("" = usar o padrão do hook). */
const DEFAULT_DELAY_MIN = '20'
const DEFAULT_DELAY_MAX = '90'
const DEFAULT_LIMIT = '200'

export function CampaignCreateDialog({
  open,
  onOpenChange,
  data,
  onCreate,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  data: HubData
  onCreate: (input: CreateCampaignInput) => Promise<CreateCampaignResult | null>
}) {
  const [name, setName] = useState('')
  const [instance, setInstance] = useState('')
  const [audienceType, setAudienceType] = useState<'static_list' | 'tag'>('static_list')
  const [audienceRef, setAudienceRef] = useState('')
  const [variations, setVariations] = useState<string[]>([''])
  const [windowDays, setWindowDays] = useState<string[]>(['seg', 'ter', 'qua', 'qui', 'sex'])
  const [windowStart, setWindowStart] = useState('08:00')
  const [windowEnd, setWindowEnd] = useState('18:00')
  const [delayMin, setDelayMin] = useState(DEFAULT_DELAY_MIN)
  const [delayMax, setDelayMax] = useState(DEFAULT_DELAY_MAX)
  const [dailyLimit, setDailyLimit] = useState(DEFAULT_LIMIT)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  // Reabrir o diálogo começa um formulário novo.
  useEffect(() => {
    if (open) {
      setName('')
      setInstance('')
      setAudienceType('static_list')
      setAudienceRef('')
      setVariations([''])
      setWindowDays(['seg', 'ter', 'qua', 'qui', 'sex'])
      setWindowStart('08:00')
      setWindowEnd('18:00')
      setDelayMin(DEFAULT_DELAY_MIN)
      setDelayMax(DEFAULT_DELAY_MAX)
      setDailyLimit(DEFAULT_LIMIT)
      setError('')
    }
  }, [open])

  const audienceOptions =
    audienceType === 'static_list' ? data.lists.filter((l) => l.kind === 'static') : data.tags

  function addVariation() {
    setVariations((prev) => (prev.length >= MAX_VARIATIONS ? prev : [...prev, '']))
  }

  function removeVariation(index: number) {
    setVariations((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== index)))
  }

  function toggleDay(day: string) {
    setWindowDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]))
  }

  function validate(): string {
    if (!name.trim()) return 'Informe o nome da campanha.'
    if (audienceOptions.length === 0) {
      return audienceType === 'static_list'
        ? 'Nenhuma lista estática cadastrada — crie uma em Listas.'
        : 'Nenhuma etiqueta cadastrada — crie uma em Etiquetas.'
    }
    if (!audienceRef) return 'Selecione o público da campanha.'
    const filled = variations.map((v) => v.trim()).filter(Boolean)
    if (filled.length === 0) return 'Escreva ao menos uma variação de mensagem.'
    return ''
  }

  async function save() {
    const problem = validate()
    if (problem) {
      setError(problem)
      return
    }
    setSaving(true)
    setError('')
    const filled = variations.map((v) => v.trim()).filter(Boolean)
    const num = (s: string, fallback?: number) => {
      const n = Number(s)
      return s.trim() !== '' && Number.isFinite(n) ? Math.floor(n) : fallback
    }
    const input: CreateCampaignInput = {
      name: name.trim(),
      instance: instance || undefined,
      audience_type: audienceType,
      audience_ref: audienceRef,
      message_variations: filled,
      window_days: windowDays,
      window_start: windowStart,
      window_end: windowEnd,
      delay_min_seconds: num(delayMin),
      delay_max_seconds: num(delayMax),
      daily_limit_per_instance: num(dailyLimit),
    }
    const result = await onCreate(input)
    setSaving(false)
    if (result) {
      onOpenChange(false)
    } else {
      // O hook guarda a mensagem de erro geral; aqui reforçamos o contexto.
      setError('Não foi possível criar a campanha. Verifique os dados e tente novamente.')
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={DIALOG_CLASS}>
        <DialogHeader>
          <DialogTitle>Nova campanha</DialogTitle>
          <DialogDescription>
            O disparo respeita a janela de envio, os atrasos entre mensagens e o limite diário por
            instância. Contatos com opt-in desativado entram como opt-out.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (!saving) save()
          }}
        >
          <label className="grid gap-1 text-sm font-semibold">
            Nome *
            <input
              type="text"
              required
              maxLength={160}
              className={INPUT_CLASS}
              value={name}
              autoComplete="off"
              onChange={(e) => setName(e.target.value)}
            />
          </label>

          <label className="grid gap-1 text-sm font-semibold">
            Instância de envio
            <select
              className={INPUT_CLASS}
              value={instance}
              onChange={(e) => setInstance(e.target.value)}
            >
              <option value="">Sem instância (vincular depois)</option>
              {data.instances.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </select>
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm font-semibold">
              Público *
              <select
                className={INPUT_CLASS}
                value={audienceType}
                onChange={(e) => {
                  setAudienceType(e.target.value as 'static_list' | 'tag')
                  setAudienceRef('')
                }}
              >
                <option value="static_list">Lista estática</option>
                <option value="tag">Etiqueta</option>
              </select>
            </label>
            <label className="grid gap-1 text-sm font-semibold">
              {audienceType === 'static_list' ? 'Lista *' : 'Etiqueta *'}
              <select
                className={INPUT_CLASS}
                value={audienceRef}
                onChange={(e) => setAudienceRef(e.target.value)}
              >
                <option value="">Selecione…</option>
                {audienceOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <fieldset>
            <legend className="mb-1 text-sm font-semibold">
              Variações de mensagem (até {MAX_VARIATIONS}, enviadas em rotação)
            </legend>
            <div className="grid gap-2">
              {variations.map((v, i) => (
                <div key={i} className="flex items-start gap-2">
                  <textarea
                    className={INPUT_CLASS}
                    rows={2}
                    maxLength={1024}
                    aria-label={`Variação de mensagem ${i + 1}`}
                    placeholder={
                      i === 0
                        ? 'Ex.: Olá! Passando para lembrar que sua fatura vence em breve…'
                        : `Variação ${i + 1} (alternativa anti-bloqueio)`
                    }
                    value={v}
                    onChange={(e) =>
                      setVariations((prev) => prev.map((p, j) => (j === i ? e.target.value : p)))
                    }
                  />
                  {variations.length > 1 && (
                    <button
                      type="button"
                      className="btn ghost sm"
                      aria-label={`Remover variação ${i + 1}`}
                      onClick={() => removeVariation(i)}
                    >
                      <Trash2 size={13} aria-hidden="true" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            {variations.length < MAX_VARIATIONS && (
              <button type="button" className="btn ghost sm mt-2" onClick={addVariation}>
                <Plus size={13} aria-hidden="true" /> Adicionar variação
              </button>
            )}
          </fieldset>

          <fieldset>
            <legend className="mb-1 text-sm font-semibold">Dias de envio</legend>
            <div className="flex flex-wrap gap-1.5">
              {DAY_OPTIONS.map((d) => (
                <label key={d.value} className="chip flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={windowDays.includes(d.value)}
                    onChange={() => toggleDay(d.value)}
                  />
                  {d.label}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm font-semibold">
              Horário inicial
              <input
                type="time"
                className={INPUT_CLASS}
                value={windowStart}
                onChange={(e) => setWindowStart(e.target.value)}
              />
            </label>
            <label className="grid gap-1 text-sm font-semibold">
              Horário final
              <input
                type="time"
                className={INPUT_CLASS}
                value={windowEnd}
                onChange={(e) => setWindowEnd(e.target.value)}
              />
            </label>
            <label className="grid gap-1 text-sm font-semibold">
              Delay mínimo entre mensagens (s)
              <input
                type="number"
                min={0}
                max={3600}
                inputMode="numeric"
                className={INPUT_CLASS}
                value={delayMin}
                onChange={(e) => setDelayMin(e.target.value)}
              />
            </label>
            <label className="grid gap-1 text-sm font-semibold">
              Delay máximo entre mensagens (s)
              <input
                type="number"
                min={0}
                max={3600}
                inputMode="numeric"
                className={INPUT_CLASS}
                value={delayMax}
                onChange={(e) => setDelayMax(e.target.value)}
              />
            </label>
            <label className="grid gap-1 text-sm font-semibold">
              Limite diário por instância
              <input
                type="number"
                min={1}
                max={100000}
                inputMode="numeric"
                className={INPUT_CLASS}
                value={dailyLimit}
                onChange={(e) => setDailyLimit(e.target.value)}
              />
            </label>
          </div>

          <FormError message={error} />
          <DialogFooter>
            <button type="button" className="btn ghost" onClick={() => onOpenChange(false)}>
              Cancelar
            </button>
            <button type="submit" className="btn" disabled={saving}>
              {saving ? 'Criando…' : 'Criar campanha'}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
