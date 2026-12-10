/* Main entry point for the application - renders the root React component */
// main.css (Tailwind) precisa vir ANTES de messenger.css: o Tailwind também
// declara --accent/--muted/--radius no :root e, carregado por último,
// sobrescrevia o tema do Messenger e deixava os botões brancos no branco.
import './main.css'
import './messenger.css'
import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { currentUser } from './services/hub'
import { HubApp } from './components/hub/HubApp.tsx'
import pb from '@/lib/pocketbase/client'
import { watchSession } from '@/lib/pocketbase/session'
import type { HubUser } from '@/lib/hub/types'

function Root() {
  const [user, setUser] = useState<HubUser | null>(currentUser())
  const [ready, setReady] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [signingIn, setSigningIn] = useState(false)
  const [sessionExpired, setSessionExpired] = useState(false)

  useEffect(() => {
    pb.collection('users')
      .authRefresh()
      .then(() => setUser(currentUser()))
      .catch(() => pb.authStore.clear())
      .finally(() => setReady(true))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Sessão caiu (401/403 do backend ou logout): volta para o login sem
  // recarregar a página, com aviso de sessão expirada.
  useEffect(
    () =>
      watchSession(() => {
        setUser(null)
        setSessionExpired(true)
      }),
    [],
  )

  useEffect(() => {
    document.title = user ? 'Inbox · Messenger Hub' : 'Entrar · Messenger Hub'
  }, [user])

  if (!ready) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <p className="muted">Carregando…</p>
      </div>
    )
  }
  if (!user) {
    return (
      <main className="grid min-h-dvh place-items-center p-8">
        <form
          className="card pad w-full max-w-md"
          onSubmit={(e) => {
            e.preventDefault()
            setError('')
            setSigningIn(true)
            pb.collection('users')
              .authWithPassword(email, password)
              .then(() => {
                setUser(currentUser())
                setSessionExpired(false)
              })
              .catch(() => setError('Não foi possível entrar. Confira seu e-mail e sua senha.'))
              .finally(() => setSigningIn(false))
          }}
        >
          <h1 className="text-2xl font-semibold">Entrar no Messenger Hub</h1>
          <p className="muted mt-1">Gerencie suas contas de mensageria e acompanhe seus agentes.</p>
          {sessionExpired && (
            <p role="alert" className="error text-sm">
              Sua sessão expirou. Entre novamente para continuar.
            </p>
          )}
          <div className="form-stack mt-4">
            <label>
              E-mail
              <input
                type="email"
                className="w-full rounded-[10px] border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2 text-[var(--text)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
                value={email}
                autoComplete="email"
                required
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label>
              Senha
              <input
                type="password"
                className="w-full rounded-[10px] border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2 text-[var(--text)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
                value={password}
                autoComplete="current-password"
                required
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            {error && (
              <p role="alert" className="error text-sm">
                {error}
              </p>
            )}
            <button type="submit" className="btn" disabled={signingIn}>
              {signingIn ? 'Aguarde…' : 'Entrar'}
            </button>
          </div>
        </form>
      </main>
    )
  }
  return <HubApp user={user} onLogout={() => pb.authStore.clear()} />
}

// @skip-protected: Do not remove. Required for React rendering.
createRoot(document.getElementById('root')!).render(<Root />)
