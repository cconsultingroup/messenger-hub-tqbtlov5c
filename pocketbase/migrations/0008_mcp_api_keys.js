// Migração MCP (fase 2): chaves de API por workspace + log de auditoria das tools.
// Idempotente: cada coleção só é criada se ainda não existir.
function exists(app, name) {
  try {
    app.findCollectionByNameOrId(name)
    return true
  } catch (_) {
    return false
  }
}

migrate(
  (app) => {
    if (exists(app, 'api_keys')) return

    const orgs = app.findCollectionByNameOrId('hub_organizations')
    const users = app.findCollectionByNameOrId('users')

    app.save(
      new Collection({
        name: 'api_keys',
        type: 'base',
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          {
            name: 'workspace',
            type: 'relation',
            collectionId: orgs.id,
            required: true,
            maxSelect: 1,
            cascadeDelete: true,
          },
          { name: 'name', type: 'text', required: true, max: 120 },
          { name: 'key_prefix', type: 'text', required: true, max: 24 },
          { name: 'key_hash', type: 'text', required: true, max: 64 },
          {
            name: 'scopes',
            type: 'json',
            required: true,
            maxSize: 2000,
          },
          { name: 'created_by', type: 'relation', collectionId: users.id, maxSelect: 1 },
          { name: 'expires_at', type: 'date' },
          { name: 'revoked_at', type: 'date' },
          { name: 'last_used_at', type: 'date' },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE UNIQUE INDEX idx_api_keys_hash ON api_keys (key_hash)',
          'CREATE INDEX idx_api_keys_workspace ON api_keys (workspace, created)',
        ],
      }),
    )
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId('api_keys'))
    } catch (_) {}
  },
)

migrate(
  (app) => {
    if (exists(app, 'mcp_audit_log')) return

    const keys = app.findCollectionByNameOrId('api_keys')

    app.save(
      new Collection({
        name: 'mcp_audit_log',
        type: 'base',
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          {
            name: 'api_key_id',
            type: 'relation',
            collectionId: keys.id,
            required: true,
            maxSelect: 1,
            cascadeDelete: true,
          },
          { name: 'tool_name', type: 'text', required: true, max: 80 },
          { name: 'parametros', type: 'json', maxSize: 20000 },
          { name: 'resultado', type: 'text', max: 120 },
          { name: 'ip', type: 'text', max: 64 },
          { name: 'duracao_ms', type: 'number', min: 0 },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        ],
        indexes: [
          'CREATE INDEX idx_mcp_audit_key ON mcp_audit_log (api_key_id, created)',
          'CREATE INDEX idx_mcp_audit_tool ON mcp_audit_log (tool_name, created)',
        ],
      }),
    )
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId('mcp_audit_log'))
    } catch (_) {}
  },
)

// Semeia UMA chave de teste de leitura para o workspace do marketing
// (marca no nome; a chave completa nunca é conhecida por terceiros).
migrate(
  (app) => {
    const authKey = $os.getenv('MCP_SEED_KEY')
    if (!authKey) return // sem variável: nada é semeado

    const org = app.findFirstRecordByData('hub_organizations', 'name', 'C Consulting Group')
    const admin = app.findAuthRecordByEmail('users', 'marketing@cconsultingroup.com.br')
    if (!org || !admin) return

    const prefix = authKey.slice(0, 12)
    try {
      if (app.findFirstRecordByData('api_keys', 'key_prefix', prefix)) return
    } catch (_) {}

    const rec = new Record(app.findCollectionByNameOrId('api_keys'))
    rec.set('workspace', org.id)
    rec.set('name', 'Chave de teste (leitura) — marketing')
    rec.set('key_prefix', prefix)
    rec.set('key_hash', $security.sha256(authKey))
    rec.set('scopes', ['read:contacts', 'read:lists', 'read:messages', 'read:campaigns'])
    rec.set('created_by', admin.id)
    app.save(rec)
  },
  (app) => {},
)
