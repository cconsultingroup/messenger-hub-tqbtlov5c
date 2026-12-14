// Campanhas (fase 2): banco de campanhas, destinatários e log de envios.
// Só schema — nenhuma regra de envio aqui (fica nos hooks/services das fases 3-4).
// Idempotente: cada coleção só é criada se ainda não existir.
// Anti-duplicado: índice único (campaign, contact) em campaign_recipients.
// Opt-out: a elegibilidade usa contacts.opt_in (false = opt-out); recipients
// com status opt_out registram quem foi bloqueado.
function exists(app, name) {
  try {
    app.findCollectionByNameOrId(name)
    return true
  } catch (_) {
    return false
  }
}

const SIGNED_IN = "@request.auth.id != ''"

migrate(
  (app) => {
    const orgsCol = app.findCollectionByNameOrId('hub_organizations')
    const instCol = app.findCollectionByNameOrId('instances')
    const contactsCol = app.findCollectionByNameOrId('contacts')
    const usersCol = app.findCollectionByNameOrId('users')

    // ---- campaigns ---------------------------------------------------------
    if (!exists(app, 'campaigns')) {
      app.save(
        new Collection({
          name: 'campaigns',
          type: 'base',
          listRule: SIGNED_IN,
          viewRule: SIGNED_IN,
          createRule: null,
          updateRule: null,
          deleteRule: null,
          fields: [
            {
              name: 'workspace',
              type: 'relation',
              collectionId: orgsCol.id,
              required: true,
              maxSelect: 1,
            },
            { name: 'name', type: 'text', required: true, max: 160 },
            {
              name: 'instance',
              type: 'relation',
              collectionId: instCol.id,
              maxSelect: 1,
            },
            {
              name: 'audience_type',
              type: 'select',
              values: ['static_list', 'dynamic_list', 'tag', 'saved_filter'],
              maxSelect: 1,
              required: true,
            },
            { name: 'audience_ref', type: 'text', max: 60 },
            // 1 a 3 variações; a validação de quantidade fica no hook da fase 3.
            { name: 'message_variations', type: 'json', required: true },
            { name: 'window_start', type: 'text', pattern: '^([01]\\d|2[0-3]):[0-5]\\d$', max: 5 },
            { name: 'window_end', type: 'text', pattern: '^([01]\\d|2[0-3]):[0-5]\\d$', max: 5 },
            {
              name: 'window_days',
              type: 'select',
              values: ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'],
              maxSelect: 7,
            },
            { name: 'delay_min_seconds', type: 'number', min: 0, onlyInt: true },
            { name: 'delay_max_seconds', type: 'number', min: 0, onlyInt: true },
            { name: 'daily_limit_per_instance', type: 'number', min: 1, onlyInt: true },
            { name: 'timezone', type: 'text', max: 64 },
            {
              name: 'status',
              type: 'select',
              values: [
                'rascunho',
                'agendada',
                'executando',
                'pausada',
                'concluida',
                'cancelada',
                'falhou',
              ],
              maxSelect: 1,
              required: true,
            },
            { name: 'scheduled_at', type: 'date' },
            { name: 'started_at', type: 'date' },
            { name: 'finished_at', type: 'date' },
            {
              name: 'created_by',
              type: 'relation',
              collectionId: usersCol.id,
              maxSelect: 1,
            },
            { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
            { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
          ],
          indexes: ['CREATE INDEX idx_campaigns_workspace_status ON campaigns (workspace, status)'],
        }),
      )
    }

    const campaignsCol = app.findCollectionByNameOrId('campaigns')

    // ---- campaign_recipients -----------------------------------------------
    if (!exists(app, 'campaign_recipients')) {
      app.save(
        new Collection({
          name: 'campaign_recipients',
          type: 'base',
          listRule: SIGNED_IN,
          viewRule: SIGNED_IN,
          createRule: null,
          updateRule: null,
          deleteRule: null,
          fields: [
            {
              name: 'campaign',
              type: 'relation',
              collectionId: campaignsCol.id,
              required: true,
              maxSelect: 1,
              cascadeDelete: true,
            },
            {
              name: 'contact',
              type: 'relation',
              collectionId: contactsCol.id,
              required: true,
              maxSelect: 1,
              cascadeDelete: true,
            },
            {
              name: 'status',
              type: 'select',
              values: ['pendente', 'enviado', 'falha', 'opt_out'],
              maxSelect: 1,
              required: true,
            },
            { name: 'attempts', type: 'number', min: 0, onlyInt: true },
            { name: 'last_error', type: 'text', max: 500 },
            { name: 'sent_at', type: 'date' },
            { name: 'delivered_at', type: 'date' },
            { name: 'read_at', type: 'date' },
            { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
            { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
          ],
          indexes: [
            'CREATE UNIQUE INDEX idx_campaign_recipients_pair ON campaign_recipients (campaign, contact)',
            'CREATE INDEX idx_campaign_recipients_status ON campaign_recipients (campaign, status)',
          ],
        }),
      )
    }

    const recipientsCol = app.findCollectionByNameOrId('campaign_recipients')

    // ---- campaign_sends (log auditável) ------------------------------------
    if (!exists(app, 'campaign_sends')) {
      app.save(
        new Collection({
          name: 'campaign_sends',
          type: 'base',
          listRule: SIGNED_IN,
          viewRule: SIGNED_IN,
          createRule: null,
          updateRule: null,
          deleteRule: null,
          fields: [
            {
              name: 'campaign',
              type: 'relation',
              collectionId: campaignsCol.id,
              required: true,
              maxSelect: 1,
              cascadeDelete: true,
            },
            {
              name: 'recipient',
              type: 'relation',
              collectionId: recipientsCol.id,
              maxSelect: 1,
              cascadeDelete: true,
            },
            {
              name: 'contact',
              type: 'relation',
              collectionId: contactsCol.id,
              required: true,
              maxSelect: 1,
              cascadeDelete: false,
            },
            {
              name: 'instance',
              type: 'relation',
              collectionId: instCol.id,
              maxSelect: 1,
              cascadeDelete: false,
            },
            { name: 'variation_used', type: 'number', min: 1, max: 3, onlyInt: true },
            { name: 'payload', type: 'json' },
            {
              name: 'status',
              type: 'select',
              values: ['sent', 'delivered', 'read', 'failed'],
              maxSelect: 1,
              required: true,
            },
            { name: 'error', type: 'text', max: 500 },
            { name: 'sent_at', type: 'date' },
            { name: 'delivered_at', type: 'date' },
            { name: 'read_at', type: 'date' },
            { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
            { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
          ],
          indexes: [
            'CREATE INDEX idx_campaign_sends_campaign_created ON campaign_sends (campaign, created)',
            'CREATE INDEX idx_campaign_sends_instance ON campaign_sends (instance, created)',
          ],
        }),
      )
    }
  },
  (app) => {
    for (const name of ['campaign_sends', 'campaign_recipients', 'campaigns']) {
      try {
        app.delete(app.findCollectionByNameOrId(name))
      } catch (_) {}
    }
  },
)
