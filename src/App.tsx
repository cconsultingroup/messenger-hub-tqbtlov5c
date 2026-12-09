import { useEffect, useState, type FormEvent } from 'react'
import {
  auth,
  getOrganizations,
  createOrganization,
  getAccounts,
  getAudit,
  addMember,
} from './services/messenger'

type User = { email?: string; id: string }
type Org = { id: string; name: string; role: string }
type Account = { id: string; name: string; channel: string; status: string }
type AuditEvent = {
  id?: string
  action: string
  result: string
  actor: string
  created: string
  reason?: string
}

const NAV: Array<[string, string, string]> = [
  ['dash', '▦', 'Dashboard'],
  ['accounts', '▭', 'Contas'],
  ['chat', '◍', 'Chat'],
  ['contacts', '⚇', 'Contatos'],
  ['camp', '⤤', 'Campanhas'],
  ['mcp', '✦', 'MCP'],
  ['api', '<>', 'API'],
  ['settings', '⚙', 'Configurações'],
]

export default function App() {
  const [ready, setReady] = useState(false)
  const [user, setUser] = useState<User | null>(auth.current())
  const [page, setPage] = useState('dash')
  const [orgs, setOrgs] = useState<Org[]>([])
  const [orgId, setOrgId] = useState('')
  const [accounts, setAccounts] = useState<Account[]>([])
  const [audit, setAudit] = useState<AuditEvent[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [signup, setSignup] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [orgName, setOrgName] = useState('')
  const [memberId, setMemberId] = useState('')
  const [role, setRole] = useState('operator')
  const [showConnect, setShowConnect] = useState(false)

  const currentOrg = orgs.find((o) => o.id === orgId)

  useEffect(() => {
    auth
      .refresh()
      .then(() => setUser(auth.current()))
      .catch(() => setUser(null))
      .finally(() => setReady(true))
  }, [])

  async function loadOrgs() {
    const items = await getOrganizations()
    setOrgs(items)
    setOrgId((prev) => (items.some((o) => o.id === prev) ? prev : items[0]?.id || ''))
  }

  useEffect(() => {
    if (!user) {
      setOrgs([])
      setOrgId('')
      setAccounts([])
      setAudit([])
      return
    }
    loadOrgs().catch(() => setError('Não foi possível carregar as organizações. Tente novamente.'))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user])

  async function loadOrgData(id: string) {
    const accs = await getAccounts(id)
    setAccounts(accs)
    const found = orgs.find((o) => o.id === id)?.role
    setAudit(found === 'owner' || found === 'admin' ? await getAudit(id) : [])
  }

  useEffect(() => {
    if (!orgId) {
      setAccounts([])
      setAudit([])
      return
    }
    setLoading(true)
    loadOrgData(orgId)
      .catch(() => setError('Não foi possível carregar os dados. Tente novamente.'))
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId])

  async function handleAuth(e: FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      if (signup) await auth.signup(email, password)
      else await auth.login(email, password)
      setUser(auth.current())
      setPassword('')
    } catch {
      setError(
        signup
          ? 'Não foi possível criar a conta. Confira os dados e use uma senha de pelo menos 8 caracteres.'
          : 'Não foi possível entrar. Confira seu e-mail e sua senha.',
      )
    } finally {
      setLoading(false)
    }
  }

  async function handleCreateOrg(e: FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      await createOrganization(orgName)
      setOrgName('')
      await loadOrgs()
    } catch {
      setError('Não foi possível criar a organização.')
    } finally {
      setLoading(false)
    }
  }

  async function handleGrant(e: FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')
    setNotice('')
    try {
      await addMember(orgId, memberId, role)
      setMemberId('')
      setNotice('Acesso atualizado.')
      await loadOrgData(orgId)
    } catch {
      setError('Não foi possível conceder acesso. Confira o ID da conta e suas permissões.')
    } finally {
      setLoading(false)
    }
  }

  function logout() {
    auth.logout()
    setUser(null)
    setPage('dash')
  }

  function toggleTheme() {
    const el = document.documentElement
    el.dataset.theme = el.dataset.theme === 'dark' ? 'light' : 'dark'
  }

  if (!ready) {
    return (
      <div className="auth-wrap">
        <div className="muted">Carregando…</div>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="auth-wrap">
        <div className="auth-brand">
          <span className="logo">◎</span> Messenger Hub
        </div>
        <div className="card pad auth-card">
          <h1>{signup ? 'Criar sua conta' : 'Entrar'}</h1>
          <p className="muted">
            Gerencie suas contas de mensageria e acompanhe a atividade dos seus agentes.
          </p>
          <form onSubmit={handleAuth} className="form-stack">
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
                autoComplete={signup ? 'new-password' : 'current-password'}
                minLength={8}
                required
              />
            </label>
            {error && (
              <div className="error" role="alert">
                {error}
              </div>
            )}
            <button type="submit" className="btn" disabled={loading}>
              {loading ? 'Aguarde…' : signup ? 'Criar conta' : 'Entrar'}
            </button>
          </form>
          <div className="small muted" style={{ marginTop: 16 }}>
            {signup ? 'Já tem conta?' : 'Ainda não tem conta?'}{' '}
            <button
              type="button"
              className="linkbtn"
              onClick={() => {
                setSignup(!signup)
                setError('')
              }}
            >
              {signup ? 'Entrar' : 'Criar conta'}
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (!orgId) {
    return (
      <div className="auth-wrap">
        <div className="auth-brand">
          <span className="logo">◎</span> Messenger Hub
        </div>
        <div className="card pad auth-card">
          <h1>Sua organização</h1>
          <p className="muted">
            Crie sua organização para separar contas e permissões. Você será o proprietário.
          </p>
          <form onSubmit={handleCreateOrg} className="form-stack">
            <label>
              Nome da organização
              <input
                value={orgName}
                maxLength={120}
                onChange={(e) => setOrgName(e.target.value)}
                required
              />
            </label>
            {error && (
              <div className="error" role="alert">
                {error}
              </div>
            )}
            <button type="submit" className="btn" disabled={loading}>
              {loading ? 'Aguarde…' : 'Criar organização'}
            </button>
          </form>
          <button type="button" className="linkbtn" onClick={logout} style={{ marginTop: 16 }}>
            Sair
          </button>
        </div>
      </div>
    )
  }

  const isAdmin = currentOrg?.role === 'owner' || currentOrg?.role === 'admin'

  return (
    <div className="app">
      <aside className="side">
        <div className="brand">
          <span className="logo">◎</span> Messenger Hub
        </div>
        <nav className="nav">
          {NAV.map(([key, icon, label]) => (
            <button
              key={key}
              className={page === key ? 'on' : ''}
              onClick={() => {
                setPage(key)
                setError('')
                setNotice('')
                window.scrollTo(0, 0)
              }}
            >
              <span className="ic">{icon}</span>
              {label}
            </button>
          ))}
        </nav>
        <div className="side-foot">
          <button onClick={logout}>
            <span className="ic">⇤</span>Sair
          </button>
        </div>
      </aside>

      <main className="main">
        <div className="topbar">
          <div className="row">
            <span className="badge-demo">C Consulting Group · ambiente de pré-visualização</span>
          </div>
          <div className="row">
            <select
              className="sel"
              aria-label="Organização"
              value={orgId}
              onChange={(e) => setOrgId(e.target.value)}
            >
              {orgs.map((o) => (
                <option value={o.id} key={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
            <button className="iconbtn" onClick={toggleTheme} title="Alternar tema">
              ☾
            </button>
          </div>
        </div>

        <div className="wrap">
          {error && (
            <div className="note error" role="alert" style={{ marginBottom: 16 }}>
              {error}
            </div>
          )}
          {notice && (
            <div className="note" role="status" style={{ marginBottom: 16 }}>
              {notice}
            </div>
          )}

          {page === 'dash' && (
            <>
              <div className="banner">
                <div className="bi">✦</div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 650 }}>
                    {accounts.length === 0
                      ? 'Nenhuma conta conectada ainda.'
                      : 'Suas contas de mensageria'}
                  </div>
                  <div className="small muted">
                    A conexão por QR ainda não está disponível: o serviço de WhatsApp precisa ser
                    provisionado.
                  </div>
                </div>
                <button className="btn" onClick={() => setPage('accounts')}>
                  Ver contas →
                </button>
              </div>

              <div className="ph between">
                <div>
                  <h1>Dashboard</h1>
                  <p>O que seus agentes, sua API e suas contas andaram fazendo.</p>
                </div>
              </div>

              <div className="grid g3" style={{ marginBottom: 16 }}>
                {[
                  ['Atividade MCP', 'Ainda não implementada.'],
                  ['Atividade da API', 'Ainda não implementada.'],
                  ['Mensagens enviadas', 'Nenhum serviço de envio configurado.'],
                ].map(([title, hint]) => (
                  <div className="card pad" key={title}>
                    <div className="between">
                      <div style={{ fontWeight: 600 }}>{title}</div>
                      <div className="kpi">—</div>
                    </div>
                    <div className="hint">{hint}</div>
                    <div className="chart" aria-label="Sem dados">
                      <div className="bar" style={{ height: 3, opacity: 0.18 }} />
                    </div>
                    <div className="small faint">Sem dados reais disponíveis</div>
                  </div>
                ))}
              </div>

              <div className="grid g3" style={{ marginBottom: 16 }}>
                <div className="card pad">
                  <div className="hint">Contas conectadas</div>
                  <div className="kpi">
                    {accounts.filter((a) => a.status === 'connected').length}
                  </div>
                  <div className="small muted">
                    {loading ? 'Atualizando…' : 'Informação da organização atual'}
                  </div>
                </div>
                <div className="card pad">
                  <div className="hint">Créditos do mês</div>
                  <div className="kpi">—</div>
                  <div className="small muted">Cobrança não configurada</div>
                </div>
                <div className="card pad">
                  <div className="hint">Aguardando confirmação</div>
                  <div className="kpi">—</div>
                  <div className="small muted">Campanhas ainda não implementadas</div>
                </div>
              </div>

              <div className="card">
                <div className="pad between" style={{ borderBottom: '1px solid var(--line)' }}>
                  <div>
                    <div style={{ fontWeight: 650 }}>Atividade</div>
                    <div className="hint">Ações registradas nesta organização.</div>
                  </div>
                </div>
                <div className="pad">
                  {audit.length === 0 ? (
                    <div className="empty">Nenhuma atividade registrada.</div>
                  ) : (
                    <table>
                      <thead>
                        <tr>
                          <th>O que fez</th>
                          <th>Quem</th>
                          <th>Quando</th>
                          <th>Resultado</th>
                        </tr>
                      </thead>
                      <tbody>
                        {audit.map((ev, i) => (
                          <tr key={ev.id || i}>
                            <td>{ev.action}</td>
                            <td>{ev.actor}</td>
                            <td>{ev.created}</td>
                            <td>
                              {ev.result}
                              {ev.reason && ` · ${ev.reason}`}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </>
          )}

          {page === 'accounts' && (
            <>
              <div className="ph between">
                <div>
                  <h1>Contas</h1>
                  <p>As contas de mensageria que seus agentes podem usar.</p>
                </div>
                <button className="btn" onClick={() => setShowConnect(true)}>
                  + Conectar uma conta
                </button>
              </div>

              <div className="grid g2" style={{ marginBottom: 22 }}>
                {accounts.map((a) => (
                  <div className="card pad" key={a.id}>
                    <div className="between">
                      <div className="row">
                        <span className="ch wa">✆</span>
                        <div>
                          <div style={{ fontWeight: 650 }}>{a.name}</div>
                          <div className="small muted">{a.channel}</div>
                        </div>
                      </div>
                      <span className="pill warn">{a.status}</span>
                    </div>
                  </div>
                ))}
                <div
                  className="card pad"
                  style={{ borderStyle: 'dashed', background: 'transparent', boxShadow: 'none' }}
                >
                  <div style={{ fontWeight: 650, marginBottom: 4 }}>Conectar outro canal</div>
                  <div className="small muted" style={{ marginBottom: 14 }}>
                    Ainda não há serviço de conexão configurado.
                  </div>
                  <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                    <button className="btn ghost sm" onClick={() => setShowConnect(true)}>
                      <span className="ch wa">✆</span> WhatsApp
                    </button>
                    <button className="btn ghost sm" disabled>
                      ➤ Telegram
                    </button>
                    <button className="btn ghost sm" disabled>
                      m Messenger
                    </button>
                    <button className="btn ghost sm" disabled>
                      in LinkedIn
                    </button>
                  </div>
                </div>
              </div>

              {showConnect && (
                <div className="card" style={{ maxWidth: 520 }}>
                  <div className="pad" style={{ borderBottom: '1px solid var(--line)' }}>
                    <div className="row">
                      <span className="ch wa">✆</span>
                      <div style={{ fontWeight: 650 }}>Conectar WhatsApp</div>
                    </div>
                  </div>
                  <div className="pad" style={{ textAlign: 'center' }}>
                    <div style={{ fontWeight: 600, marginBottom: 4 }}>QR code indisponível</div>
                    <div className="small muted">
                      A conexão real depende de um serviço contínuo que ainda não está configurado.
                      Nenhum número foi conectado.
                    </div>
                    <div className="note" style={{ marginTop: 16, textAlign: 'left' }}>
                      A integração proposta usa WhatsApp Web não oficial e pode causar restrição do
                      número. O risco não é eliminado pelo ritmo de envio. Conecte apenas números
                      que você está autorizada a usar.
                    </div>
                    <button
                      className="btn ghost sm"
                      style={{ marginTop: 16 }}
                      onClick={() => setShowConnect(false)}
                    >
                      Fechar
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {['chat', 'contacts', 'camp', 'mcp', 'api'].includes(page) && (
            <>
              <div className="ph">
                <h1>{NAV.find((n) => n[0] === page)?.[2]}</h1>
                <p>
                  {page === 'chat'
                    ? 'Sua caixa de entrada unificada, em todas as contas.'
                    : page === 'contacts'
                      ? 'Todos que você pode alcançar, em todas as suas contas.'
                      : page === 'camp'
                        ? 'Em todas as suas contas.'
                        : page === 'mcp'
                          ? 'Conectar um agente de IA.'
                          : 'Use o Messenger Hub a partir do seu código.'}
                </p>
              </div>
              <div className="card empty">
                {page === 'chat'
                  ? 'Nenhuma conta conectada ainda. A conexão de WhatsApp ainda não está disponível.'
                  : page === 'contacts'
                    ? 'Nenhum contato disponível.'
                    : page === 'camp'
                      ? 'Campanhas ainda não estão disponíveis.'
                      : page === 'mcp'
                        ? 'Servidor MCP ainda não está disponível.'
                        : 'API de mensageria ainda não está disponível.'}
              </div>
            </>
          )}

          {page === 'settings' && (
            <>
              <div className="ph">
                <h1>Configurações</h1>
                <p>Sua conta e as permissões da organização.</p>
              </div>
              <div className="tabs">
                <button className="on">Perfil</button>
              </div>
              <div className="grid g2">
                <div className="card pad">
                  <div className="row" style={{ marginBottom: 16 }}>
                    <span className="av" style={{ background: 'var(--accent)' }}>
                      {(user.email || 'U').slice(0, 2).toUpperCase()}
                    </span>
                    <div>
                      <div style={{ fontWeight: 650 }}>{user.email}</div>
                      <div className="small muted">{currentOrg?.name}</div>
                    </div>
                  </div>
                  <div
                    className="between small"
                    style={{ padding: '9px 0', borderTop: '1px solid var(--line)' }}
                  >
                    <span className="muted">ID da sua conta</span>
                    <span>{user.id}</span>
                  </div>
                  <div
                    className="between small"
                    style={{ padding: '9px 0', borderTop: '1px solid var(--line)' }}
                  >
                    <span className="muted">Permissão</span>
                    <span>{currentOrg?.role}</span>
                  </div>
                  <div
                    className="between small"
                    style={{ padding: '9px 0', borderTop: '1px solid var(--line)' }}
                  >
                    <span className="muted">Contas conectadas</span>
                    <span>{accounts.filter((a) => a.status === 'connected').length}</span>
                  </div>
                </div>

                {isAdmin && (
                  <div className="card pad">
                    <div style={{ fontWeight: 650, marginBottom: 10 }}>Acesso da equipe</div>
                    <div className="small muted">
                      A pessoa precisa ter criado uma conta nesta plataforma e informar o ID dela. A
                      concessão será registrada na auditoria.
                    </div>
                    <form onSubmit={handleGrant} className="form-stack" style={{ marginTop: 14 }}>
                      <label>
                        ID da conta da pessoa
                        <input
                          type="text"
                          value={memberId}
                          onChange={(e) => setMemberId(e.target.value)}
                          required
                        />
                      </label>
                      <label>
                        Permissão
                        <select
                          className="sel"
                          value={role}
                          onChange={(e) => setRole(e.target.value)}
                        >
                          <option value="operator">Operador</option>
                          <option value="viewer">Somente leitura</option>
                          {currentOrg?.role === 'owner' && (
                            <option value="admin">Administrador</option>
                          )}
                        </select>
                      </label>
                      <button type="submit" className="btn sm" disabled={loading}>
                        Conceder acesso
                      </button>
                    </form>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  )
}
