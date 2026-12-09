import { LogOut, Moon, Sun } from 'lucide-react'
import { cn } from '@/lib/utils'
import { HUB_ACCOUNT_NAME } from '@/lib/hub/config'
import type { HubUser } from '@/lib/hub/types'
import type { HubTheme } from '@/hooks/use-hub-theme'
import type { NavItem, PageKey } from './nav'

interface SidebarProps {
  items: NavItem[]
  page: PageKey
  onNavigate: (key: PageKey) => void
  user: HubUser
  theme: HubTheme
  onToggleTheme: () => void
  onLogout: () => void
}

const FOCUS = 'focus-visible:outline-2 focus-visible:outline-[var(--accent)]'

export function Sidebar({
  items,
  page,
  onNavigate,
  user,
  theme,
  onToggleTheme,
  onLogout,
}: SidebarProps) {
  const dark = theme === 'dark'
  return (
    <aside className="flex flex-col gap-4 border-b border-[var(--line)] bg-[var(--surface)] p-3 md:sticky md:top-0 md:h-dvh md:w-60 md:shrink-0 md:border-b-0 md:border-r md:p-4">
      <div className="flex items-center gap-2 px-2">
        <span
          aria-hidden="true"
          className="grid h-8 w-8 place-items-center rounded-lg bg-[var(--accent)] text-white"
        >
          ◎
        </span>
        <span className="leading-tight font-semibold">
          Hub de Comunicação
          <span className="block text-xs font-normal text-[var(--muted)]">{HUB_ACCOUNT_NAME}</span>
        </span>
      </div>

      <nav aria-label="Menu principal" className="min-w-0">
        <ul className="flex gap-1 overflow-x-auto md:flex-col md:overflow-visible">
          {items.map((item) => {
            const active = item.key === page
            const Icon = item.icon
            return (
              <li key={item.key} className="shrink-0">
                <button
                  type="button"
                  onClick={() => onNavigate(item.key)}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex w-full items-center gap-2.5 whitespace-nowrap rounded-[10px] px-3 py-2 text-left text-sm transition-colors',
                    FOCUS,
                    active
                      ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent)]'
                      : 'text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]',
                  )}
                >
                  <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                  {item.label}
                </button>
              </li>
            )
          })}
        </ul>
      </nav>

      <div className="mt-auto flex flex-col gap-2 border-t border-[var(--line)] pt-3">
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={dark ? 'Ativar modo claro' : 'Ativar modo escuro'}
          className={cn(
            'flex items-center gap-2.5 rounded-[10px] px-3 py-2 text-sm text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]',
            FOCUS,
          )}
        >
          {dark ? (
            <Sun aria-hidden="true" className="h-4 w-4" />
          ) : (
            <Moon aria-hidden="true" className="h-4 w-4" />
          )}
          {dark ? 'Modo claro' : 'Modo escuro'}
        </button>
        <div className="px-3 text-xs">
          <div className="truncate font-medium">{user.name || user.email}</div>
          <div className="truncate text-[var(--muted)]">{user.profile || 'Sem perfil'}</div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className={cn(
            'flex items-center gap-2.5 rounded-[10px] px-3 py-2 text-sm text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]',
            FOCUS,
          )}
        >
          <LogOut aria-hidden="true" className="h-4 w-4" />
          Sair
        </button>
      </div>
    </aside>
  )
}
