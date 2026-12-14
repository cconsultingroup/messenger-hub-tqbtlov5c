// Campanhas (fase 3) — rotas sob /backend/v1/hub/campaigns (hub_campaigns.js).
//   GET   /backend/v1/hub/campaigns                          — lista do workspace
//   POST  /backend/v1/hub/campaigns                          — cria + resolve o público em recipients
//   GET   /backend/v1/hub/campaigns/{id}                     — detalhe com métricas
//   POST  /backend/v1/hub/campaigns/{id}/pause               — rascunho/executando → pausada
//   POST  /backend/v1/hub/campaigns/{id}/resume              — pausada → executando
//   POST  /backend/v1/hub/campaigns/{id}/cancel              — não finalizada → cancelada
//
// Padrão do hook do Inbox (hub_inbox.js): rotas sob /backend/v1/... protegidas
// por $apis.requireAuth(). IMPORTANTE (JSVM): cada routerAdd é AUTOCONTIDO —
// callbacks rodam em pool separado e NÃO enxergam declarações de topo, então
// toda a lógica fica inline no corpo de cada rota.
//
// Escrita: as coleções de campanha têm regras create/update/delete = null
// (fase 2), então TUDO que grava passa por aqui. Leitura fica nas regras de
// lista/visualização já existentes.
//
// Regras acordadas:
//  - Opt-out: contato com opt_in = false entra em campaign_recipients com
//    status 'opt_out' (nunca 'pendente').
//  - Anti-duplicado: índice único idx_campaign_recipients_pair (campaign,
//    contact) — antes de inserir, consulta o par existente; o mesmo contato
//    nunca entra duas vezes na mesma campanha.

routerAdd(
  'GET',
  '/backend/v1/hub/campaigns',
  (e) => {
    if (!e.auth || e.auth.collection().name !== 'users') {
      return e.json(403, { error: 'Acesso negado.' })
    }
    const memberships = $app.findRecordsByFilter('hub_memberships', 'user = {:uid}', '', 100, 0, {
      uid: e.auth.id,
    })
    if (!memberships.length) return e.json(200, { items: [] })
    const orgIds = memberships.map((m) => m.getString('organization'))
    const rows = $app.findRecordsByFilter('campaigns', '', '-created', 500, 0, {})
    const items = []
    for (const c of rows) {
      if (orgIds.indexOf(c.getString('workspace')) === -1) continue
      items.push({
        id: c.id,
        name: c.getString('name'),
        status: c.getString('status'),
        audience_type: c.getString('audience_type'),
        audience_ref: c.getString('audience_ref'),
        instance: c.getString('instance') || null,
        instance_name: (function (app, id) {
          if (!id) return ''
          try {
            return app.findRecordById('instances', id).getString('name')
          } catch (_) {
            return ''
          }
        })($app, c.getString('instance')),
        message_variations: (function (raw, fb) {
          try {
            const s =
              typeof raw === 'string'
                ? raw
                : raw === null || raw === undefined
                  ? ''
                  : JSON.stringify(raw)
            if (!s || s === 'null') return fb
            const v = JSON.parse(s)
            return v === null || v === undefined ? fb : v
          } catch (_) {
            return fb
          }
        })(c.get('message_variations'), []),
        window_start: c.getString('window_start'),
        window_end: c.getString('window_end'),
        window_days: (function (raw, fb) {
          try {
            const s =
              typeof raw === 'string'
                ? raw
                : raw === null || raw === undefined
                  ? ''
                  : JSON.stringify(raw)
            if (!s || s === 'null') return fb
            const v = JSON.parse(s)
            return v === null || v === undefined ? fb : v
          } catch (_) {
            return fb
          }
        })(c.get('window_days'), []),
        delay_min_seconds: c.getInt('delay_min_seconds'),
        delay_max_seconds: c.getInt('delay_max_seconds'),
        daily_limit_per_instance: c.getInt('daily_limit_per_instance'),
        timezone: c.getString('timezone'),
        scheduled_at: c.getString('scheduled_at') || null,
        started_at: c.getString('started_at') || null,
        finished_at: c.getString('finished_at') || null,
        created_by: c.getString('created_by'),
        created: c.getString('created'),
        updated: c.getString('updated'),
        totals: (function (app, campaignId) {
          const rs = app.findRecordsByFilter(
            'campaign_recipients',
            "campaign = '" + campaignId + "'",
            '',
            0,
            0,
            {},
          )
          const t = { total: 0, pendente: 0, enviado: 0, falha: 0, opt_out: 0 }
          for (const r of rs) {
            t.total++
            const s = r.getString('status')
            if (t[s] !== undefined) t[s]++
          }
          return t
        })($app, c.id),
      })
    }
    return e.json(200, { items })
  },
  $apis.requireAuth(),
)

routerAdd(
  'POST',
  '/backend/v1/hub/campaigns',
  (e) => {
    if (!e.auth || e.auth.collection().name !== 'users') {
      return e.json(403, { error: 'Acesso negado.' })
    }
    const memberships = $app.findRecordsByFilter('hub_memberships', 'user = {:uid}', '', 1, 0, {
      uid: e.auth.id,
    })
    if (!memberships.length) return e.json(403, { error: 'Acesso negado.' })
    const workspace = memberships[0].getString('organization')

    const data = e.requestInfo().body || {}
    const name = String(data.name || '').trim()
    if (!name || name.length > 160) {
      return e.json(400, { error: 'Informe o nome da campanha (até 160 caracteres).' })
    }

    // Instância de envio (opcional na criação; pode ser vinculada depois).
    const instanceInput = String(data.instance || '')
    if (instanceInput) {
      try {
        $app.findRecordById('instances', instanceInput)
      } catch (_) {
        return e.json(400, { error: 'Instância de envio inválida.' })
      }
    }

    // Público: lista estática (audience_ref = id da lista) ou etiqueta
    // (audience_ref = id da tag). Nada além disso nesta fase.
    const audienceType = String(data.audience_type || '').trim()
    if (!['static_list', 'tag'].includes(audienceType)) {
      return e.json(400, {
        error: 'Público inválido: informe static_list (lista) ou tag (etiqueta).',
      })
    }
    const audienceRef = String(data.audience_ref || '')
    if (audienceType === 'static_list') {
      try {
        $app.findRecordById('lists', audienceRef)
      } catch (_) {
        return e.json(400, { error: 'Lista de público inválida.' })
      }
    } else {
      try {
        $app.findRecordById('tags', audienceRef)
      } catch (_) {
        return e.json(400, { error: 'Etiqueta de público inválida.' })
      }
    }

    // 1 a 3 variações de mensagem.
    const rawVars = Array.isArray(data.message_variations) ? data.message_variations : []
    const variations = []
    for (const v of rawVars) {
      const s = String(v || '').trim()
      if (s) variations.push(s)
      if (variations.length >= 3) break
    }
    if (!variations.length) {
      return e.json(400, { error: 'Informe ao menos uma variação de mensagem.' })
    }

    // Janela de envio: dias da semana (seg..dom) + horários HH:MM.
    const dayNames = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom']
    const rawDays = Array.isArray(data.window_days) ? data.window_days : []
    const days = []
    for (const d of rawDays) {
      const s = String(d || '')
        .trim()
        .toLowerCase()
      if (dayNames.indexOf(s) !== -1 && days.indexOf(s) === -1) days.push(s)
    }
    if (!days.length) days.push('seg', 'ter', 'qua', 'qui', 'sex')
    const normTime = function (raw, fallback) {
      const s = String(raw || '').trim()
      const m = s.match(/^([01]?\d|2[0-3]):([0-5]\d)$/)
      if (!m) return fallback
      return (m[1].length === 1 ? '0' + m[1] : m[1]) + ':' + m[2]
    }
    const clampInt = function (raw, min, max, fallback) {
      let n = Number(raw)
      if (!isFinite(n)) return fallback
      n = Math.floor(n)
      if (n < min) n = min
      if (n > max) n = max
      return n
    }
    const start = normTime(data.window_start, '08:00')
    const end = normTime(data.window_end, '18:00')
    let delayMin = clampInt(data.delay_min_seconds, 0, 3600, 20)
    let delayMax = clampInt(data.delay_max_seconds, 0, 3600, 90)
    if (delayMax < delayMin) delayMax = delayMin
    const dailyLimit = clampInt(data.daily_limit_per_instance, 1, 100000, 200)
    const timezone = String(data.timezone || 'America/Recife').trim() || 'America/Recife'

    const col = $app.findCollectionByNameOrId('campaigns')
    const rec = new Record(col)
    rec.set('workspace', workspace)
    rec.set('name', name)
    if (instanceInput) rec.set('instance', instanceInput)
    rec.set('audience_type', audienceType)
    rec.set('audience_ref', audienceRef)
    rec.set('message_variations', JSON.stringify(variations))
    rec.set('window_start', start)
    rec.set('window_end', end)
    rec.set('window_days', JSON.stringify(days))
    rec.set('delay_min_seconds', delayMin)
    rec.set('delay_max_seconds', delayMax)
    rec.set('daily_limit_per_instance', dailyLimit)
    rec.set('timezone', timezone)
    rec.set('status', 'rascunho')
    rec.set('created_by', e.auth.id)
    $app.save(rec)

    // Resolve o público em destinatários JÁ na criação, respeitando opt-out e o
    // índice único (campaign, contact).
    const audienceTypeSaved = rec.getString('audience_type')
    const audienceRefSaved = rec.getString('audience_ref')
    const contactIds = []
    if (audienceTypeSaved === 'static_list') {
      const members = $app.findRecordsByFilter(
        'list_members',
        "list = '" + audienceRefSaved + "'",
        '',
        0,
        0,
        {},
      )
      for (const m of members) {
        const cid = m.getString('contact')
        if (contactIds.indexOf(cid) === -1) contactIds.push(cid)
      }
    } else if (audienceTypeSaved === 'tag') {
      const pairs = $app.findRecordsByFilter(
        'contact_tags',
        "tag = '" + audienceRefSaved + "'",
        '',
        0,
        0,
        {},
      )
      for (const p of pairs) {
        const cid = p.getString('contact')
        if (contactIds.indexOf(cid) === -1) contactIds.push(cid)
      }
    }
    const recCol = $app.findCollectionByNameOrId('campaign_recipients')
    let created = 0
    let skipped = 0
    for (const contactId of contactIds) {
      const existing = $app.findRecordsByFilter(
        'campaign_recipients',
        "campaign = '" + rec.id + "' && contact = '" + contactId + "'",
        '',
        1,
        0,
        {},
      )
      if (existing.length) {
        skipped++
        continue
      }
      let optIn = true
      try {
        optIn = $app.findRecordById('contacts', contactId).getBool('opt_in')
      } catch (_) {}
      const r = new Record(recCol)
      r.set('campaign', rec.id)
      r.set('contact', contactId)
      r.set('status', optIn ? 'pendente' : 'opt_out')
      $app.save(r)
      created++
    }
    const totals = { total: 0, pendente: 0, enviado: 0, falha: 0, opt_out: 0 }
    const savedRows = $app.findRecordsByFilter(
      'campaign_recipients',
      "campaign = '" + rec.id + "'",
      '',
      0,
      0,
      {},
    )
    for (const r of savedRows) {
      totals.total++
      const s = r.getString('status')
      if (totals[s] !== undefined) totals[s]++
    }

    return e.json(201, {
      campaign: {
        id: rec.id,
        name: rec.getString('name'),
        status: rec.getString('status'),
        audience_type: rec.getString('audience_type'),
        audience_ref: rec.getString('audience_ref'),
        instance: rec.getString('instance') || null,
        created: rec.getString('created'),
      },
      audience_matched: contactIds.length,
      recipients_created: created,
      recipients_skipped: skipped,
      totals,
    })
  },
  $apis.requireAuth(),
  $apis.bodyLimit(16384),
)

routerAdd(
  'GET',
  '/backend/v1/hub/campaigns/{id}',
  (e) => {
    if (!e.auth || e.auth.collection().name !== 'users') {
      return e.json(403, { error: 'Acesso negado.' })
    }
    let c
    try {
      c = $app.findRecordById('campaigns', String(e.request.pathValue('id') || ''))
    } catch (_) {
      return e.json(404, { error: 'Campanha não encontrada.' })
    }
    const member = $app.findRecordsByFilter(
      'hub_memberships',
      'organization = {:org} && user = {:uid}',
      '',
      1,
      0,
      { org: c.getString('workspace'), uid: e.auth.id },
    )
    if (!member.length) return e.json(403, { error: 'Acesso negado.' })

    const rows = $app.findRecordsByFilter(
      'campaign_recipients',
      "campaign = '" + c.id + "'",
      'created',
      500,
      0,
      {},
    )
    const recipients = rows.map((r) => {
      let contactName = ''
      let contactPhone = ''
      let optIn = true
      try {
        const ct = $app.findRecordById('contacts', r.getString('contact'))
        contactName = ct.getString('name')
        contactPhone = ct.getString('phone')
        optIn = ct.getBool('opt_in')
      } catch (_) {}
      return {
        id: r.id,
        contact: r.getString('contact'),
        contact_name: contactName,
        contact_phone: contactPhone,
        opt_in: optIn,
        status: r.getString('status'),
        attempts: r.getInt('attempts'),
        sent_at: r.getString('sent_at') || null,
        created: r.getString('created'),
      }
    })

    return e.json(200, {
      id: c.id,
      name: c.getString('name'),
      status: c.getString('status'),
      audience_type: c.getString('audience_type'),
      audience_ref: c.getString('audience_ref'),
      instance: c.getString('instance') || null,
      instance_name: (function (app, id) {
        if (!id) return ''
        try {
          return app.findRecordById('instances', id).getString('name')
        } catch (_) {
          return ''
        }
      })($app, c.getString('instance')),
      message_variations: (function (raw, fb) {
        try {
          const s =
            typeof raw === 'string'
              ? raw
              : raw === null || raw === undefined
                ? ''
                : JSON.stringify(raw)
          if (!s || s === 'null') return fb
          const v = JSON.parse(s)
          return v === null || v === undefined ? fb : v
        } catch (_) {
          return fb
        }
      })(c.get('message_variations'), []),
      window_start: c.getString('window_start'),
      window_end: c.getString('window_end'),
      window_days: (function (raw, fb) {
        try {
          const s =
            typeof raw === 'string'
              ? raw
              : raw === null || raw === undefined
                ? ''
                : JSON.stringify(raw)
          if (!s || s === 'null') return fb
          const v = JSON.parse(s)
          return v === null || v === undefined ? fb : v
        } catch (_) {
          return fb
        }
      })(c.get('window_days'), []),
      delay_min_seconds: c.getInt('delay_min_seconds'),
      delay_max_seconds: c.getInt('delay_max_seconds'),
      daily_limit_per_instance: c.getInt('daily_limit_per_instance'),
      timezone: c.getString('timezone'),
      scheduled_at: c.getString('scheduled_at') || null,
      started_at: c.getString('started_at') || null,
      finished_at: c.getString('finished_at') || null,
      created_by: c.getString('created_by'),
      created: c.getString('created'),
      updated: c.getString('updated'),
      totals: (function (app, campaignId) {
        const rs = app.findRecordsByFilter(
          'campaign_recipients',
          "campaign = '" + campaignId + "'",
          '',
          0,
          0,
          {},
        )
        const t = { total: 0, pendente: 0, enviado: 0, falha: 0, opt_out: 0 }
        for (const r of rs) {
          t.total++
          const s = r.getString('status')
          if (t[s] !== undefined) t[s]++
        }
        return t
      })($app, c.id),
      recipients,
    })
  },
  $apis.requireAuth(),
)

// Transições de status: pause / resume / cancel. Um único routerAdd com
// {action} no caminho mantém o registro de rotas enxuto e sem colisão com a
// rota literal /backend/v1/hub/campaigns (GET/POST).
routerAdd(
  'POST',
  '/backend/v1/hub/campaigns/{id}/{action}',
  (e) => {
    if (!e.auth || e.auth.collection().name !== 'users') {
      return e.json(403, { error: 'Acesso negado.' })
    }
    const action = String(e.request.pathValue('action') || '')
    if (!['pause', 'resume', 'cancel'].includes(action)) {
      return e.json(404, { error: 'Operação não encontrada.' })
    }
    let c
    try {
      c = $app.findRecordById('campaigns', String(e.request.pathValue('id') || ''))
    } catch (_) {
      return e.json(404, { error: 'Campanha não encontrada.' })
    }
    const member = $app.findRecordsByFilter(
      'hub_memberships',
      'organization = {:org} && user = {:uid}',
      '',
      1,
      0,
      { org: c.getString('workspace'), uid: e.auth.id },
    )
    if (!member.length) return e.json(403, { error: 'Acesso negado.' })

    const current = c.getString('status')
    const nowIso = new Date().toISOString().replace('T', ' ').replace('Z', '.000Z')
    let next = ''
    if (action === 'pause') {
      if (!['rascunho', 'executando'].includes(current)) {
        return e.json(400, {
          error: 'Apenas campanhas em rascunho ou executando podem ser pausadas.',
        })
      }
      next = 'pausada'
    } else if (action === 'resume') {
      if (current !== 'pausada') {
        return e.json(400, { error: 'Apenas campanhas pausadas podem ser retomadas.' })
      }
      next = 'executando'
      if (!c.getString('started_at')) c.set('started_at', new DateTime(nowIso))
    } else {
      if (!['rascunho', 'agendada', 'executando', 'pausada'].includes(current)) {
        return e.json(400, { error: 'Esta campanha já foi finalizada.' })
      }
      next = 'cancelada'
      c.set('finished_at', new DateTime(nowIso))
    }

    c.set('status', next)
    $app.save(c)
    return e.json(200, { id: c.id, status: next, previous_status: current })
  },
  $apis.requireAuth(),
  $apis.bodyLimit(1024),
)
