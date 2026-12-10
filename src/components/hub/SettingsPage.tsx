import { HUB_TIMEZONE } from '@/lib/hub/config'
import type { HubUser } from '@/lib/hub/types'
import { PageHeader } from './common'

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-[var(--faint)]">{label}</dt>
      <dd className="mt-0.5 text-sm">{value || '—'}</dd>
    </div>
  )
}

export function SettingsPage({ user, workspaceName }: { user: HubUser; workspaceName: string }) {
  return (
    <>
      <PageHeader title="Configurações" description="Dados da conta e do seu perfil." />
      <div className="grid gap-4 lg:grid-cols-2">
        <section aria-labelledby="conta-titulo" className="card pad">
          <h2 id="conta-titulo" className="mb-4 text-base font-semibold">
            Conta
          </h2>
          <dl className="grid gap-4 sm:grid-cols-2">
            <Item label="Nome da conta" value={workspaceName} />
            <Item label="Fuso horário" value={HUB_TIMEZONE} />
            <Item label="Idioma" value="Português (Brasil)" />
            <Item label="Formato de data" value="dd/mm/aaaa" />
          </dl>
        </section>
        <section aria-labelledby="perfil-titulo" className="card pad">
          <h2 id="perfil-titulo" className="mb-4 text-base font-semibold">
            Seu perfil
          </h2>
          <dl className="grid gap-4 sm:grid-cols-2">
            <Item label="Nome" value={user.name ?? ''} />
            <Item label="E-mail" value={user.email ?? ''} />
            <Item label="Perfil" value={user.profile || 'Sem perfil'} />
          </dl>
        </section>
      </div>
    </>
  )
}
