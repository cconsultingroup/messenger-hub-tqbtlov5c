import type { ReactNode } from 'react'
import type { Tag } from '@/lib/hub/types'

export const INPUT_CLASS =
  'w-full rounded-[10px] border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2 text-[var(--text)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]'

export const DIALOG_CLASS =
  'sm:max-w-2xl max-h-[90dvh] overflow-y-auto border-[var(--line)] bg-[var(--surface)] text-[var(--text)]'

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string
  description?: string
  actions?: ReactNode
}) {
  return (
    <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold">{title}</h1>
        {description && <p className="mt-1 text-sm text-[var(--muted)]">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  )
}

export function TagChip({ tag }: { tag: Tag }) {
  return (
    <span className="chip inline-flex items-center gap-1.5 text-xs">
      <span
        aria-hidden="true"
        className="inline-block h-2.5 w-2.5 rounded-full"
        style={{ background: tag.color }}
      />
      {tag.name}
    </span>
  )
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <div className="card pad text-center text-sm text-[var(--muted)]">{children}</div>
}

export function FormError({ message }: { message: string }) {
  if (!message) return null
  return (
    <p role="alert" className="error text-sm">
      {message}
    </p>
  )
}
