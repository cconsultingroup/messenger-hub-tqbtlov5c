import { useEffect } from 'react'
import { PageHeader } from './common'

export function PlaceholderPage({ title, description }: { title: string; description: string }) {
  useEffect(() => {
    document.title = `${title} | Messenger Hub`
  }, [title])

  return (
    <>
      <PageHeader title={title} />
      <section className="card pad mx-auto max-w-xl py-12 text-center">
        <p className="text-lg font-semibold">Em breve na próxima fase</p>
        <p className="mt-2 text-sm text-[var(--muted)]">{description}</p>
      </section>
    </>
  )
}
