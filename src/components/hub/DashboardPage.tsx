import { useEffect, useMemo, useState, type ChangeEvent } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatDayBR } from '@/lib/hub/format'
import { INSTANCE_STATUS_LABELS, type HubData } from '@/lib/hub/types'
import { INPUT_CLASS, PageHeader } from './common'

const ACCENT = '#7c5cf0'
const GREEN = '#1fa971'
const AXIS = '#8a8496'
const tooltipStyle = {
  background: 'var(--surface)',
  border: '1px solid var(--line)',
  borderRadius: 10,
  color: 'var(--text)',
}

export function DashboardPage({ data }: { data: HubData }) {
  const [days, setDays] = useState<7 | 30>(30)

  useEffect(() => {
    document.title = 'Dashboard | Messenger Hub'
  }, [])

  const period = useMemo(
    () => [...data.stats].sort((a, b) => a.day.localeCompare(b.day)).slice(-days),
    [data.stats, days],
  )
  const sent = period.reduce((s, d) => s + d.sent, 0)
  const received = period.reduce((s, d) => s + d.received, 0)
  const replied = period.reduce((s, d) => s + d.replied, 0)
  const rate = received > 0 ? Math.round((replied / received) * 100) : 0
  const healthy = data.instances.filter((i) => i.status === 'connected').length

  const lineData = period.map((d) => ({
    dia: formatDayBR(d.day),
    Enviadas: d.sent,
    Recebidas: d.received,
  }))
  const tagData = data.tags.map((t) => ({
    etiqueta: t.name,
    contatos: data.contactTags.filter((ct) => ct.tag === t.id).length,
  }))

  const kpis = [
    {
      label: `Mensagens enviadas (${days} dias)`,
      value: sent.toLocaleString('pt-BR'),
      hint: 'Soma diária no período',
    },
    {
      label: `Mensagens recebidas (${days} dias)`,
      value: received.toLocaleString('pt-BR'),
      hint: 'Soma diária no período',
    },
    {
      label: 'Taxa de resposta',
      value: `${rate}%`,
      hint: `${replied.toLocaleString('pt-BR')} respostas sobre ${received.toLocaleString('pt-BR')} recebidas`,
    },
    {
      label: 'Campanhas ativas',
      value: '0',
      hint: 'Campanhas chegam na próxima fase',
    },
    {
      label: 'Conversas abertas',
      value: '0',
      hint: 'A Inbox chega na próxima fase',
    },
    {
      label: 'Saúde das instâncias',
      value: `${healthy} de ${data.instances.length}`,
      hint: data.instances.map((i) => `${i.name}: ${INSTANCE_STATUS_LABELS[i.status]}`).join(' · '),
    },
  ]

  function onPeriod(e: ChangeEvent<HTMLSelectElement>) {
    setDays(e.target.value === '7' ? 7 : 30)
  }

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Visão geral das mensagens e da operação do Hub."
        actions={
          <label className="flex items-center gap-2 text-sm">
            Período
            <select className={`${INPUT_CLASS} w-auto`} value={days} onChange={onPeriod}>
              <option value="7">Últimos 7 dias</option>
              <option value="30">Últimos 30 dias</option>
            </select>
          </label>
        }
      />

      <section aria-label="Indicadores" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {kpis.map((k) => (
          <article key={k.label} className="card pad">
            <p className="text-sm text-[var(--muted)]">{k.label}</p>
            <p className="mt-1 text-2xl font-semibold">{k.value}</p>
            <p className="mt-1 text-xs text-[var(--faint)]">{k.hint}</p>
          </article>
        ))}
      </section>

      <section aria-label="Gráficos" className="mt-4 grid gap-4 xl:grid-cols-2">
        <article className="card pad min-w-0">
          <h2 className="mb-3 text-base font-semibold">Mensagens por dia</h2>
          <div
            role="img"
            aria-label={`Linha com mensagens enviadas e recebidas nos últimos ${days} dias`}
          >
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={lineData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#8a849633" />
                <XAxis dataKey="dia" stroke={AXIS} fontSize={12} />
                <YAxis stroke={AXIS} fontSize={12} width={40} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="Enviadas"
                  stroke={ACCENT}
                  dot={false}
                  strokeWidth={2}
                />
                <Line
                  type="monotone"
                  dataKey="Recebidas"
                  stroke={GREEN}
                  dot={false}
                  strokeWidth={2}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className="card pad min-w-0">
          <h2 className="mb-3 text-base font-semibold">Contatos por etiqueta</h2>
          <div role="img" aria-label="Barras com a quantidade de contatos em cada etiqueta">
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={tagData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#8a849633" />
                <XAxis dataKey="etiqueta" stroke={AXIS} fontSize={12} />
                <YAxis stroke={AXIS} fontSize={12} width={40} allowDecimals={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="contatos" name="Contatos" fill={ACCENT} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>
      </section>
    </>
  )
}
