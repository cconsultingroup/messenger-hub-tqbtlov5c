// Log de auditoria das tools MCP (idempotente).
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
