import { useEffect, useState, type FormEvent } from 'react'
import './messenger.css'
import { auth } from './services/messenger'

type User = { email?: string; id: string }

export default function App() {
  const [ready, setReady] = useState(false)
  const [user, setUser] = useState<User | null>(auth.current())
  const [email, setEmail] = useState('marketing@cconsultingroup.com.br')
  const [password, setPassword] = useState('12345678')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    auth
      .refresh()
      .then(() => setUser(auth.current()))
      .catch(() => setUser(null))
      .finally(() => setReady(true))
  }, [])
  async function handleLogin(e: FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await auth.login(email, password)
      setUser(auth.current())
      setPassword('')
    } catch {
      setError('Não foi possível entrar. Confira seu e-mail e sua senha.')
    } finally {
      setLoading(false)
    }
  }
  function logout() {
    auth.logout()
    setUser(null)
    setEmail('marketing@cconsultingroup.com.br')
    setPassword('12345678')
  }
  if (!ready)
    return (
      <div className="auth-wrap">
        <div className="muted">Carregando…</div>
      </div>
    )
  if (!user)
    return (
      <div className="auth-wrap">
        <div className="auth-brand">
          <span className="logo">◎</span> Messenger Hub
        </div>
        <div className="card pad auth-card">
          <h1>Entrar</h1>
          <p className="muted">Acesse o Messenger Hub com seu e-mail e senha cadastrados.</p>
          <form onSubmit={handleLogin} className="form-stack">
            <label>
              E-mail
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
              />
            </label>
            <label>
              Senha
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                minLength={8}
                required
              />
            </label>
            {error && (
              <div className="error" role="alert">
                {error}
              </div>
            )}
            <button className="btn" disabled={loading}>
              {loading ? 'Aguarde…' : 'Acessar'}
            </button>
          </form>
        </div>
      </div>
    )
  return (
    <div className="auth-wrap">
      <div className="auth-brand">
        <span className="logo">◎</span> Messenger Hub
      </div>
      <div className="card pad auth-card">
        <h1>Bem-vindo</h1>
        <p className="muted">Você está autenticado no Messenger Hub.</p>
        <div className="card pad" style={{ marginBottom: 16 }}>
          <div className="between small" style={{ padding: '9px 0' }}>
            <span className="muted">E-mail logado</span>
            <span>{user.email}</span>
          </div>
          <div
            className="between small"
            style={{ padding: '9px 0', borderTop: '1px solid var(--line)' }}
          >
            <span className="muted">ID da conta</span>
            <span>{user.id}</span>
          </div>
        </div>
        <button className="btn" onClick={logout}>
          Sair
        </button>
      </div>
    </div>
  )
}
