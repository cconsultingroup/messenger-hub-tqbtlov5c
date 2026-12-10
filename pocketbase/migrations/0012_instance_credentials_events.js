// Conexões: campos de credenciais nas instâncias (nunca retornados pela API) e
// log de eventos por instância. Idempotente: cada passo só roda se ainda não existir.
// O status "pareando" (pareando/pairing) fica no log de eventos e na resposta do hook;
// a coleção "instances" mantém os três status já publicados (connected/disconnected/needs_attention).
function findOne(app, collection, field, value) {
  try {
    return app.findFirstRecordByData(collection, field, value)
  } catch (_) {
    return null
  }
}

migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('instances')

    if (!col.fields.getByName('phone_number_id'))
      col.fields.add(new TextField({ name: 'phone_number_id' }))
    if (!col.fields.getByName('waba_id')) col.fields.add(new TextField({ name: 'waba_id' }))
    if (!col.fields.getByName('evolution_url'))
      col.fields.add(new TextField({ name: 'evolution_url' }))
    if (!col.fields.getByName('evolution_instance'))
      col.fields.add(new TextField({ name: 'evolution_instance' }))

    // Credenciais sensíveis: marcadas hidden — só o servidor lê/escreve;
    // um campo hidden é omitido nas respostas de registros via API REST.
    if (!col.fields.getByName('cloud_access_token_hash'))
      col.fields.add(new TextField({ name: 'cloud_access_token_hash', hidden: true }))
    if (!col.fields.getByName('cloud_verify_token_hash'))
      col.fields.add(new TextField({ name: 'cloud_verify_token_hash', hidden: true }))
    if (!col.fields.getByName('evolution_api_key_hash'))
      col.fields.add(new TextField({ name: 'evolution_api_key_hash', hidden: true }))
    if (!col.fields.getByName('last_event_at'))
      col.fields.add(new DateField({ name: 'last_event_at' }))

    // Log de eventos por instância (conectado, desconectado, pareando, erro…).
    let evCol = null
    try {
      evCol = app.findCollectionByNameOrId('instance_events')
    } catch (_) {}
    if (!evCol) {
      const orgId = app.findCollectionByNameOrId('hub_organizations').id
      const instId = col.id
      evCol = new Collection({
        name: 'instance_events',
        type: 'base',
        listRule: "@request.auth.id != ''",
        viewRule: "@request.auth.id != ''",
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          {
            name: 'instance',
            type: 'relation',
            required: true,
            collectionId: instId,
            maxSelect: 1,
            cascadeDelete: true,
          },
          {
            name: 'organization',
            type: 'relation',
            required: true,
            collectionId: orgId,
            maxSelect: 1,
          },
          {
            name: 'kind',
            type: 'select',
            required: true,
            values: ['connected', 'disconnected', 'pairing', 'error', 'info'],
            maxSelect: 1,
          },
          { name: 'message', type: 'text', required: true },
          { name: 'actor_id', type: 'text', required: false },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE INDEX idx_instance_events_instance ON instance_events (instance, created)',
        ],
      })
      app.save(evCol)
    }
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('instance_events')
      app.delete(col)
    } catch (_) {}
    // Campos adicionados nas instâncias são mantidos — são inofensivos e recriá-los
    // quebraria cópias do projeto que já os tiveram populados.
  },
)
