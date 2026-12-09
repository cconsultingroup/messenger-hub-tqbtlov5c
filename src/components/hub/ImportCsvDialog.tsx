import { useId, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { FileUp, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  parseCsv,
  guessMapping,
  planImport,
  TARGET_FIELDS,
  type ColumnMapping,
} from '@/lib/hub/importCsv'
import { importContacts } from '@/services/hub'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { toast } from '@/hooks/use-toast'
import type { Tag } from '@/lib/hub/types'
import { DIALOG_CLASS, INPUT_CLASS, FormError } from './common'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  existingPhones: Set<string>
  tags: Tag[]
  onImported: () => void
}

export function ImportCsvDialog({ open, onOpenChange, existingPhones, tags, onImported }: Props) {
  const [fileName, setFileName] = useState('')
  const [rows, setRows] = useState<string[][]>([])
  const [mapping, setMapping] = useState<ColumnMapping | null>(null)
  const [tagId, setTagId] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const fileInputId = useId()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const headers = rows[0] ?? []
  const body = useMemo(() => rows.slice(1), [rows])

  const plan = useMemo(() => {
    if (!mapping || body.length === 0) return null
    return planImport(body, mapping, existingPhones)
  }, [mapping, body, existingPhones])

  function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setError('')
    file
      .text()
      .then((text) => {
        const parsed = parseCsv(text)
        if (parsed.length < 2) {
          throw new Error('O CSV precisa de um cabeçalho e pelo menos uma linha de dados.')
        }
        setFileName(file.name)
        setRows(parsed)
        setMapping(guessMapping(parsed[0]))
      })
      .catch((err: unknown) => {
        setFileName('')
        setRows([])
        setMapping(null)
        setError(err instanceof Error ? err.message : 'Não foi possível ler o arquivo.')
      })
  }

  function setColumn(field: keyof ColumnMapping, value: string) {
    setMapping((m) => (m ? { ...m, [field]: value } : m))
  }

  async function onImport() {
    if (!plan || plan.ready.length === 0 || busy) return
    setBusy(true)
    setError('')
    try {
      const { created, failed } = await importContacts(plan.ready, tagId)
      toast({
        title: 'Importação concluída',
        description: `${created} contato(s) criado(s)${failed ? `, ${failed} falharam` : ''}.`,
      })
      onOpenChange(false)
      onImported()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  function reset() {
    setFileName('')
    setRows([])
    setMapping(null)
    setTagId('')
    setError('')
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const readyCount = plan?.ready.length ?? 0

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) reset()
        onOpenChange(o)
      }}
    >
      <DialogContent className={DIALOG_CLASS}>
        <DialogHeader>
          <DialogTitle>Importar contatos de CSV</DialogTitle>
          <DialogDescription>
            Envie um arquivo .csv com colunas de nome e telefone. O sistema sugere o mapeamento pelo
            cabeçalho e ignora telefones duplicados.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <div className="grid gap-1.5">
            <label htmlFor={fileInputId} className="text-sm font-semibold">
              Arquivo CSV
            </label>
            <input
              id={fileInputId}
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={onFile}
              className="text-sm file:mr-3 file:rounded-[10px] file:border-0 file:bg-[var(--surface-2)] file:px-3 file:py-2 file:text-sm"
            />
            {fileName && <p className="text-xs text-[var(--muted)]">{fileName}</p>}
          </div>

          {mapping && (
            <fieldset className="grid gap-3">
              <legend className="mb-1 text-sm font-semibold">Mapeamento de colunas</legend>
              {TARGET_FIELDS.map((f) => (
                <div key={f.key} className="grid gap-1 sm:grid-cols-[10rem_1fr] sm:items-center">
                  <label htmlFor={`csv-${f.key}`} className="text-sm">
                    {f.label}
                    {f.required && <span aria-hidden="true"> *</span>}
                  </label>
                  <select
                    id={`csv-${f.key}`}
                    className={INPUT_CLASS}
                    value={mapping[f.key]}
                    onChange={(e) => setColumn(f.key, e.target.value)}
                  >
                    <option value="">Não importar</option>
                    {headers.map((h, i) => (
                      <option key={`${i}-${h}`} value={String(i)}>
                        {h || `Coluna ${i + 1}`}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </fieldset>
          )}

          {plan && (
            <div className="note">
              <p>
                <strong>{readyCount}</strong> contato(s) prontos para importar.
              </p>
              <p className="mt-1">
                {plan.duplicates} duplicado(s) · {plan.invalidPhone} telefone(s) inválido(s) ·{' '}
                {plan.missingName} sem nome
              </p>
            </div>
          )}

          <div className="grid gap-1.5">
            <label htmlFor="csv-tag" className="text-sm font-semibold">
              Aplicar etiqueta (opcional)
            </label>
            <select
              id="csv-tag"
              className={INPUT_CLASS}
              value={tagId}
              onChange={(e) => setTagId(e.target.value)}
            >
              <option value="">Nenhuma</option>
              {tags.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          <FormError message={error} />
        </div>

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={onImport}
            aria-disabled={busy || readyCount === 0}
            className="inline-flex items-center gap-2"
          >
            {busy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Importando…
              </>
            ) : (
              <>
                <FileUp className="h-4 w-4" aria-hidden="true" />
                Importar {readyCount > 0 ? `${readyCount} contato(s)` : ''}
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
