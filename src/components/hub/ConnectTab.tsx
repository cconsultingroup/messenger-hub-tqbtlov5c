import { MCP_URL, MCP_TOOLS } from '@/lib/hub/mcpTools'
import { CopyButton } from '@/lib/hub/clipboard'
import type { CreatedKey } from '@/services/mcpKeys'

function Block({ title, code }: { title: string; code: string }) {
  return (
    <div className="mb-5">
      <div className="between mb-2">
        <h3 className="text-sm font-semibold">{title}</h3>
        <CopyButton text={code} label="Copiar bloco" />
      </div>
      <pre className="kbd">{code}</pre>
    </div>
  )
}

export function ConnectTab({ freshKey }: { freshKey: CreatedKey | null }) {
  const keyPlaceholder = freshKey?.key ?? 'mh_live_SUA_CHAVE_AQUI'
  const authHeader = `Authorization: Bearer ${keyPlaceholder}`

  const claude = `Adicionar conector remoto no Claude (Configurações → Conectores → Adicionar conector personalizado):
URL: ${MCP_URL}
Cabeçalho de autenticação:
${authHeader}`

  const cursor = `{
  "mcpServers": {
    "messenger-hub": {
      "type": "http",
      "url": "${MCP_URL}",
      "headers": {
        "Authorization": "Bearer ${keyPlaceholder}"
      }
    }
  }
}`

  const curl = `curl -X POST "${MCP_URL}" \\
  -H "Content-Type: application/json" \\
  -H "Accept: application/json, text/event-stream" \\
  -H "${authHeader}" \\
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/list"
  }'`

  return (
    <section aria-label="Como conectar">
      <div className="note mb-5">
        <p className="font-semibold">URL do servidor MCP</p>
        <div className="my-2 flex flex-wrap items-center gap-2">
          <code className="mono text-[13px]">{MCP_URL}</code>
          <CopyButton text={MCP_URL} />
        </div>
        <p className="small muted">
          Todas as chamadas exigem o cabeçalho{' '}
          <code className="mono">Authorization: Bearer mh_live_…</code> de uma chave ativa. Sem
          chave válida o servidor responde 401.
        </p>
      </div>

      {freshKey && (
        <p className="small mb-4 text-[var(--accent)]">
          Os blocos abaixo já estão preenchidos com a chave recém-criada (“{freshKey.prefix}…”).
        </p>
      )}

      <Block title="(a) Claude — conector remoto" code={claude} />
      <Block title="(b) Cursor — mcp.json" code={cursor} />
      <Block title="(c) curl — exemplo de tools/list" code={curl} />

      <h3 className="mb-2 text-sm font-semibold">Tools disponíveis</h3>
      <div className="card overflow-x-auto">
        <table>
          <caption className="sr-only">Tools expostas pelo servidor MCP</caption>
          <thead>
            <tr>
              <th scope="col">Tool</th>
              <th scope="col">Descrição</th>
              <th scope="col">Escopo exigido</th>
            </tr>
          </thead>
          <tbody>
            {MCP_TOOLS.map((t) => (
              <tr key={t.name}>
                <th scope="row" className="mono whitespace-nowrap text-left">
                  {t.name}
                </th>
                <td className="small">{t.description}</td>
                <td>
                  <div className="flex flex-wrap gap-1">
                    {t.scopes.map((s) => (
                      <span key={s} className="chip mono text-xs">
                        {s}
                      </span>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
