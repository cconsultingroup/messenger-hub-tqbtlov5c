import { useCallback, useEffect, useMemo, useState } from 'react'
import { formatDateBR } from '@/lib/hub/format'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { fetchAuditLog, listApiKeys, type AuditRow } from '@/services/mcpKeys'
import { EmptyState, FormError, INPUT_CLASS } from './common'

function statusPill(r: AuditRow) {
  const res = (r.resultado || '').toLowerCase()
  if (
    res.includes('erro') ||
    res.startsWith('error') ||
    res.includes('fail') ||
    res === 'exception'
  )
    return <span className="pill bad">Erro</span>
  if (res.includes('negad') || res.includes('403') || res.includes('scope'))
    return <span className="pill warn">Negado</span>
  return <span className="pill ok">OK</span>
}

export function AuditTab() {
  const [rows, setRows] = useState<AuditRow[]>([])
  const [keys, setKeys] = useState<{ prefix: string; name: string }[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [keyFilter, setKeyFilter] = useState('')
  const [toolFilter, setToolFilter] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')

  useEffect(() => {
    listApiKeys()
      .then((k) => setKeys(k.map((x) => ({ prefix: x.key_prefix, name: x.name }))))
      .catch(() => setKeys([]))
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setRows(await fetchAuditLog({ key_prefix: keyFilter, tool: toolFilter, from, to }))
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setLoading(false)
    }
  }, [keyFilter, toolFilter, from, to])

  useEffect(() => {
    load()
  }, [load])

  const tools = useMemo(() => Array.from(new Set(rows.map((r) => r.tool_name))).sort(), [rows])

  return (
    <section aria-label="Registro de uso do MCP">
      <form
        className="mb-4 flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          load()
        }}
        aria-label="Filtros do registro de uso"
      >
        <label className="grid gap-1 text-sm font-semibold">
          Chave
          <select
            className={INPUT_CLASS}
            value={keyFilter}
            onChange={(e) => setKeyFilter(e.target.value)}
          >
            <option value="">Todas</option>
            {keys.map((k) => (
              <option key={k.prefix} value={k.prefix}>
                {k.name} ({k.prefix}…)
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-semibold">
          Tool
          <select
            className={INPUT_CLASS}
            value={toolFilter}
            onChange={(e) => setToolFilter(e.target.value)}
          >
            <option value="">Todas</option>
            {tools.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-semibold">
          De
          <input
            type="date"
            className={INPUT_CLASS}
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label className="grid gap-1 text-sm font-semibold">
          Até
          <input
            type="date"
            className={INPUT_CLASS}
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </label>
        <button type="submit" className="btn ghost sm">
          Aplicar filtros
        </button>
        {(keyFilter || toolFilter || from || to) && (
          <button
            type="button"
            className="btn ghost sm"
            onClick={() => {
              setKeyFilter('')
              setToolFilter('')
              setFrom('')
              setTo('')
            }}
          >
            Limpar
          </button>
        )}
      </form>

      {error && <FormError message={error} />}

      {loading ? (
        <EmptyState>Carregando registro…</EmptyState>
      ) : rows.length === 0 ? (
        <EmptyState>
          Nenhuma chamada registrada ainda — elas aparecem aqui assim que o MCP for usado.
        </EmptyState>
      ) : (
        <div className="card overflow-x-auto">
          <table>
            <caption className="sr-only">Últimas 200 chamadas ao servidor MCP</caption>
            <thead>
              <tr>
                <th scope="col">Data/hora</th>
                <th scope="col">Chave</th>
                <th scope="col">Tool</th>
                <th scope="col">Status</th>
                <th scope="col">Duração</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const err = statusPill(r)
                const isError = err.props.className.includes('bad')
                return (
                  <tr key={r.id} className={isError ? 'bg-[var(--red-soft)]' : ''}>
                    <td>{formatDateBR(r.created)}</td>
                    <td className="mono">{r.api_key_prefix}…</td>
                    <td className="mono">{r.tool_name}</td>
                    <td>{err}</td>
                    <td>{r.duracao_ms != null ? `${r.duracao_ms} ms` : '—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="hint mt-2">Exibindo as últimas {rows.length} chamadas.</p>
    </section>
  )
}
