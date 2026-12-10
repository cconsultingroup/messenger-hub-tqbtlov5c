// Campanhas (fase 3.7): campaigns, campaign_recipients e campaign_sends.
// Idempotente: coleções só são criadas se não existirem; o seed só popula
// campanhas cujo nome ainda não exista.
//
// Nota do ambiente: em migrações JSVM, Record.set de campo date com string NÃO
// persiste — datas do seed usam o helper dateOf (mesmo padrão da corretiva 0018).
function exists(app, name) {
  try {
    app.findCollectionByNameOrId(name)
    return true
  } catch (_) {
    return false
  }
}

function findOne(app, collection, field, value) {
  try {
    return app.findFirstRecordByData(collection, field, value)
  } catch (_) {
    return null
  }
}

function dateOf(d) {
  const s = d.toISOString()
  return {
    year: () => Number(s.slice(0, 4)),
    month: () => Number(s.slice(5, 7)),
    day: () => Number(s.slice(8, 10)),
    hour: () => Number(s.slice(11, 13)),
    minute: () => Number(s.slice(14, 16)),
    second: () => Number(s.slice(17, 19)),
  }
}

const SIGNED_IN = "@request.auth.id != ''"

migrate(
  (app) => {
    const orgsCol = app.findCollectionByNameOrId('hub_organizations')
    const instCol = app.findCollectionByNameOrId('instances')
    const contactsCol = app.findCollectionByNameOrId('contacts')
    const listsCol = app.findCollectionByNameOrId('lists')
    const tagsCol = app.findCollectionByNameOrId('tags')

    // ---- campaigns -----------------------------------------------------------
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
              name: 'organization',
              type: 'relation',
              collectionId: orgsCol.id,
              required: true,
              maxSelect: 1,
            },
            {
              name: 'instance',
              type: 'relation',
              collectionId: instCol.id,
              required: true,
              maxSelect: 1,
            },
            { name: 'name', type: 'text', required: true, max: 160 },
            {
              name: 'status',
              type: 'select',
              values: ['draft', 'running', 'paused', 'completed', 'cancelled'],
              maxSelect: 1,
              required: true,
            },
            {
              name: 'audience_kind',
              type: 'select',
              values: ['list', 'tag', 'filter'],
              maxSelect: 1,
              required: true,
            },
            {
              name: 'audience_list',
              type: 'relation',
              collectionId: listsCol.id,
              maxSelect: 1,
            },
            {
              name: 'audience_tag',
              type: 'relation',
              collectionId: tagsCol.id,
              maxSelect: 1,
            },
            { name: 'audience_filter', type: 'json' },
            { name: 'variations', type: 'json', required: true },
            { name: 'send_days', type: 'json', required: true },
            { name: 'send_start', type: 'text', required: true, max: 5 },
            { name: 'send_end', type: 'text', required: true, max: 5 },
            { name: 'delay_min', type: 'number', min: 5 },
            { name: 'delay_max', type: 'number', min: 5 },
            { name: 'daily_limit', type: 'number', min: 1 },
            { name: 'created_by', type: 'text', max: 20 },
            { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
            { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
          ],
          indexes: [
            'CREATE UNIQUE INDEX idx_campaigns_org_name ON campaigns (organization, name)',
            'CREATE INDEX idx_campaigns_org_status ON campaigns (organization, status)',
          ],
        }),
      )
    }
    const campCol = app.findCollectionByNameOrId('campaigns')

    // ---- campaign_recipients (um registro por campanha × contato = anti-duplicado)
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
              collectionId: campCol.id,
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
              values: ['pending', 'sent', 'delivered', 'read', 'replied', 'failed', 'opted_out'],
              maxSelect: 1,
              required: true,
            },
            { name: 'variation', type: 'number' },
            { name: 'sent_at', type: 'date' },
            { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          ],
          indexes: [
            'CREATE UNIQUE INDEX idx_campaign_recipients_pair ON campaign_recipients (campaign, contact)',
            'CREATE INDEX idx_campaign_recipients_status ON campaign_recipients (campaign, status)',
          ],
        }),
      )
    }
    const recCol = app.findCollectionByNameOrId('campaign_recipients')

    // ---- campaign_sends (log auditável: quem, quando, por qual instância) -----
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
              collectionId: campCol.id,
              required: true,
              maxSelect: 1,
              cascadeDelete: true,
            },
            {
              name: 'recipient',
              type: 'relation',
              collectionId: recCol.id,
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
              name: 'instance',
              type: 'relation',
              collectionId: instCol.id,
              maxSelect: 1,
            },
            {
              name: 'status',
              type: 'select',
              values: ['sent', 'failed'],
              maxSelect: 1,
              required: true,
            },
            { name: 'body', type: 'text', max: 4000 },
            { name: 'actor_id', type: 'text', max: 20 },
            { name: 'simulated', type: 'bool' },
            { name: 'sent_at', type: 'date' },
            { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          ],
          indexes: [
            'CREATE INDEX idx_campaign_sends_campaign ON campaign_sends (campaign, sent_at)',
            'CREATE INDEX idx_campaign_sends_instance ON campaign_sends (instance, sent_at)',
          ],
        }),
      )
    }

    // ---- seed: 2 campanhas plausíveis -----------------------------------------
    let org = findOne(app, 'hub_organizations', 'name', 'C Consulting Group')
    if (!org) {
      const rows = app.findRecordsByFilter('hub_organizations', '', '', 1, 0, {})
      org = rows.length ? rows[0] : null
    }
    if (!org) return

    let createdBy = ''
    const owner = findOne(app, 'users', 'email', 'marketing@cconsultingroup.com.br')
    if (owner) createdBy = owner.id

    const instRows = app.findRecordsByFilter('instances', '', 'created', 0, 0, {})
    let inst = null
    for (const r of instRows) {
      if (String(r.getString('name') || '').indexOf('Jurídico') !== -1) {
        inst = r
        break
      }
    }
    if (!inst && instRows.length) inst = instRows[0]
    if (!inst) return

    const nowMs = Date.now()

    // Campanha 1 — rascunho (público por lista; sem lista estática, por etiqueta)
    const draftName = 'Pré-renovação — contratos 2026'
    if (!findOne(app, 'campaigns', 'name', draftName)) {
      let audienceKind = 'filter'
      let audienceList = ''
      let audienceTag = ''
      const staticLists = app.findRecordsByFilter('lists', "kind = 'static'", '', 1, 0, {})
      if (staticLists.length) {
        audienceKind = 'list'
        audienceList = staticLists[0].id
      } else {
        const tagRows = app.findRecordsByFilter('tags', '', '', 1, 0, {})
        if (tagRows.length) {
          audienceKind = 'tag'
          audienceTag = tagRows[0].id
        }
      }
      const c1 = new Record(campCol)
      c1.set('organization', org.id)
      c1.set('instance', inst.id)
      c1.set('name', draftName)
      c1.set('status', 'draft')
      c1.set('audience_kind', audienceKind)
      if (audienceList) c1.set('audience_list', audienceList)
      if (audienceTag) c1.set('audience_tag', audienceTag)
      c1.set('variations', [
        'Olá {{nome}}! A renovação do contrato da {{empresa}} está com o prazo aberto. Quer que a gente reserve a mesma vigência?',
        'Oi {{nome}}, tudo bem? Passando para lembrar que o contrato da {{empresa}} pode ser renovado agora — posso adiantar a minuta para você revisar?',
      ])
      c1.set('send_days', [1, 2, 3, 4, 5])
      c1.set('send_start', '08:00')
      c1.set('send_end', '18:00')
      c1.set('delay_min', 25)
      c1.set('delay_max', 90)
      c1.set('daily_limit', 120)
      if (createdBy) c1.set('created_by', createdBy)
      app.save(c1)
    }

    // Campanha 2 — em execução, com métricas parciais e log de envios
    const runName = 'Lembrete — relatório mensal de fevereiro'
    if (!findOne(app, 'campaigns', 'name', runName)) {
      const vars = [
        'Olá {{nome}}! O relatório mensal de fevereiro da {{empresa}} já está disponível. Quer que eu envie por aqui?',
        'Oi {{nome}}! Fevereiro fechou — o relatório mensal da {{empresa}} está pronto. Posso te mandar agora?',
      ]
      const c2 = new Record(campCol)
      c2.set('organization', org.id)
      c2.set('instance', inst.id)
      c2.set('name', runName)
      c2.set('status', 'running')
      c2.set('audience_kind', 'filter')
      c2.set('variations', vars)
      c2.set('send_days', [1, 2, 3, 4, 5, 6])
      c2.set('send_start', '07:00')
      c2.set('send_end', '20:00')
      c2.set('delay_min', 6)
      c2.set('delay_max', 15)
      c2.set('daily_limit', 200)
      if (createdBy) c2.set('created_by', createdBy)
      app.save(c2)

      const contactRows = app.findRecordsByFilter('contacts', '', '', 0, 0, {})
      const PATTERN = [
        'replied',
        'read',
        'delivered',
        'sent',
        'delivered',
        'read',
        'replied',
        'delivered',
        'sent',
        'failed',
      ]
      const sendCol = app.findCollectionByNameOrId('campaign_sends')
      let i = 0
      for (const contact of contactRows) {
        const optIn = contact.getBool('opt_in')
        const status = !optIn ? 'opted_out' : i < PATTERN.length ? PATTERN[i] : 'pending'
        const rec = new Record(recCol)
        rec.set('campaign', c2.id)
        rec.set('contact', contact.id)
        rec.set('status', status)
        if (status !== 'pending' && status !== 'opted_out') {
          const vi = i % 2
          rec.set('variation', vi)
          const atMs = nowMs - (420 - i * 18) * 60000
          rec.set('sent_at', dateOf(new Date(atMs)))
          app.save(rec)

          const firstName = String(contact.getString('name') || '').split(' ')[0]
          const body = String(vars[vi] || '')
            .split('{{nome}}')
            .join(firstName)
            .split('{{empresa}}')
            .join(contact.getString('company') || 'sua empresa')
          const send = new Record(sendCol)
          send.set('campaign', c2.id)
          send.set('recipient', rec.id)
          send.set('contact', contact.id)
          send.set('instance', inst.id)
          send.set('status', status === 'failed' ? 'failed' : 'sent')
          send.set('body', body)
          send.set('actor_id', createdBy)
          send.set('simulated', true)
          send.set('sent_at', dateOf(new Date(atMs)))
          app.save(send)
        } else {
          app.save(rec)
        }
        i++
      }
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
