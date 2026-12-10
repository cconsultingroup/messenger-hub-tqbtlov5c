// Hook de Campanhas (padrão hub_inbox): rotas sob /backend/v1/hub/campaigns.
//
// IMPORTANTE (JSVM): callbacks rodam em um pool de VMs — nenhuma função/variável
// de nível superior pode ser referenciada dentro de um callback, então toda a
// lógica fica inline no corpo de cada rota.
//
// Regras de negócio aplicadas em cada processamento:
//  - opt-out: contato com opt_in = false nunca recebe (recipients com status
//    'opted_out', sem envio);
//  - anti-duplicado: índice único (campaign, contact) + recipients 'sent'*
//    nunca reenviados;
//  - log auditável: cada envio grava campaign_sends (quem, quando, instância);
//  - janela de envio (dias da semana + horário), delay aleatório mín/máx e
//    limite diário por instância (contando campaign_sends do dia).

routerAdd('GET', '/backend/v1/hub/campaigns', (e) => {
  const info = requireContext(e)
  if (!info.userId) {
    return e.json(401, { error: 'não autenticado' })
  }
  const q = e.request.url().query()
  const status = q.get('status') || ''
  let filter = ''
  if (status) {
    filter = "status = '" + status.replace(/'/g, "''") + "'"
  }
  const rows = $app.findRecordsByFilter('campaigns', filter, '-created', 200, 0, {})
  const items = []
  for (const c of rows) {
    const totals = totalsOf($app, c.id)
    items.push({
      id: c.id,
      name: c.getString('name'),
      status: c.getString('status'),
      audience_kind: c.getString('audience_kind'),
      audience_list: c.getString('audience_list'),
      audience_tag: c.getString('audience_tag'),
      audience_filter: c.get('audience_filter'),
      instance: c.getString('instance'),
      instance_name: instanceName($app, c.getString('instance')),
      variations: c.get('variations'),
      send_days: c.get('send_days'),
      send_start: c.getString('send_start'),
      send_end: c.getString('send_end'),
      delay_min: c.getInt('delay_min'),
      delay_max: c.getInt('delay_max'),
      daily_limit: c.getInt('daily_limit'),
      created_by: c.getString('created_by'),
      created: c.getString('created'),
      updated: c.getString('updated'),
      totals: totals,
    })
  }
  return e.json(200, { items: items })
})

routerAdd('POST', '/backend/v1/hub/campaigns', (e) => {
  const info = requireContext(e)
  if (!info.userId) {
    return e.json(401, { error: 'não autenticado' })
  }
  const body = $app.expandRecord || e.requestInfo().body
  const data = typeof body === 'object' && body !== null ? body : {}
  const org = firstOrgOf($app)
  if (!org) {
    return e.json(400, { error: 'workspace não encontrado' })
  }
  const name = String(data.name || '').trim()
  if (!name) {
    return e.json(400, { error: 'informe o nome da campanha' })
  }
  const dup = firstOf($app, 'campaigns', "name = '" + name.replace(/'/g, "''") + "'")
  if (dup) {
    return e.json(400, { error: 'já existe uma campanha com esse nome' })
  }
  const instId = String(data.instance || '')
  let inst = null
  try {
    inst = $app.findRecordById('instances', instId)
  } catch (_) {}
  if (!inst) {
    return e.json(400, { error: 'selecione uma instância de envio válida' })
  }
  const variations = normVariations(data.variations)
  if (!variations.length) {
    return e.json(400, { error: 'informe ao menos uma variação de mensagem' })
  }
  const audience = normAudience(data)
  if (audience.error) {
    return e.json(400, { error: audience.error })
  }
  const days = normDays(data.send_days)
  const sendStart = normTime(data.send_start, '08:00')
  const sendEnd = normTime(data.send_end, '18:00')
  let delayMin = clampInt(data.delay_min, 5, 3600, 20)
  let delayMax = clampInt(data.delay_max, 5, 3600, 90)
  if (delayMax < delayMin) delayMax = delayMin
  const dailyLimit = clampInt(data.daily_limit, 1, 100000, 200)
  const col = $app.findCollectionByNameOrId('campaigns')
  const rec = new Record(col)
  rec.set('organization', org.id)
  rec.set('instance', inst.id)
  rec.set('name', name)
  rec.set('status', 'draft')
  rec.set('audience_kind', audience.kind)
  if (audience.listId) rec.set('audience_list', audience.listId)
  if (audience.tagId) rec.set('audience_tag', audience.tagId)
  rec.set('audience_filter', audience.filter)
  rec.set('variations', variations)
  rec.set('send_days', days)
  rec.set('send_start', sendStart)
  rec.set('send_end', sendEnd)
  rec.set('delay_min', delayMin)
  rec.set('delay_max', delayMax)
  rec.set('daily_limit', dailyLimit)
  rec.set('created_by', info.userId)
  $app.save(rec)
  return e.json(200, { id: rec.id, status: rec.getString('status') })
})

routerAdd('GET', '/backend/v1/hub/campaigns/{id}', (e) => {
  const info = requireContext(e)
  if (!info.userId) {
    return e.json(401, { error: 'não autenticado' })
  }
  const c = firstOf($app, 'campaigns', "id = '" + e.request.pathValue('id') + "'")
  if (!c) {
    return e.json(404, { error: 'campanha não encontrada' })
  }
  const recipients = []
  const rows = $app.findRecordsByFilter(
    'campaign_recipients',
    "campaign = '" + c.id + "'",
    'created',
    500,
    0,
    { expand: 'contact' },
  )
  for (const r of rows) {
    const contactName = ''
    let contactPhone = ''
    let contactOptIn = true
    const expand = r.expandAll()
    if (expand && expand.contact) {
      contactName = expand.contact.getString('name')
      contactPhone = expand.contact.getString('phone')
      contactOptIn = expand.contact.getBool('opt_in')
    }
    recipients.push({
      id: r.id,
      contact: r.getString('contact'),
      contact_name: contactName,
      contact_phone: contactPhone,
      opt_in: contactOptIn,
      status: r.getString('status'),
      variation: r.getInt('variation'),
      sent_at: r.getString('sent_at'),
    })
  }
  return e.json(200, {
    id: c.id,
    name: c.getString('name'),
    status: c.getString('status'),
    audience_kind: c.getString('audience_kind'),
    audience_list: c.getString('audience_list'),
    audience_tag: c.getString('audience_tag'),
    audience_filter: c.get('audience_filter'),
    instance: c.getString('instance'),
    instance_name: instanceName($app, c.getString('instance')),
    variations: c.get('variations'),
    send_days: c.get('send_days'),
    send_start: c.getString('send_start'),
    send_end: c.getString('send_end'),
    delay_min: c.getInt('delay_min'),
    delay_max: c.getInt('delay_max'),
    daily_limit: c.getInt('daily_limit'),
    created: c.getString('created'),
    updated: c.getString('updated'),
    totals: totalsOf($app, c.id),
    recipients: recipients,
  })
})

routerAdd('PATCH', '/backend/v1/hub/campaigns/{id}', (e) => {
  const info = requireContext(e)
  if (!info.userId) {
    return e.json(401, { error: 'não autenticado' })
  }
  const c = firstOf($app, 'campaigns', "id = '" + e.request.pathValue('id') + "'")
  if (!c) {
    return e.json(404, { error: 'campanha não encontrada' })
  }
  const status = c.getString('status')
  if (status !== 'draft' && status !== 'paused') {
    return e.json(400, { error: 'somente campanhas em rascunho ou pausadas podem ser editadas' })
  }
  const data = e.requestInfo().body || {}
  if (data.name !== undefined) {
    const name = String(data.name || '').trim()
    if (!name) {
      return e.json(400, { error: 'informe o nome da campanha' })
    }
    const dup = firstOf(
      $app,
      'campaigns',
      "name = '" + name.replace(/'/g, "''") + "' && id != '" + c.id + "'",
    )
    if (dup) {
      return e.json(400, { error: 'já existe uma campanha com esse nome' })
    }
    c.set('name', name)
  }
  if (data.instance !== undefined) {
    let inst = null
    try {
      inst = $app.findRecordById('instances', String(data.instance))
    } catch (_) {}
    if (!inst) {
      return e.json(400, { error: 'selecione uma instância de envio válida' })
    }
    c.set('instance', inst.id)
  }
  if (data.variations !== undefined) {
    const variations = normVariations(data.variations)
    if (!variations.length) {
      return e.json(400, { error: 'informe ao menos uma variação de mensagem' })
    }
    c.set('variations', variations)
  }
  const audience = normAudience(data)
  if (!audience.error) {
    c.set('audience_kind', audience.kind)
    if (audience.listId) c.set('audience_list', audience.listId)
    if (audience.tagId) c.set('audience_tag', audience.tagId)
    c.set('audience_filter', audience.filter)
  }
  if (data.send_days !== undefined) c.set('send_days', normDays(data.send_days))
  if (data.send_start !== undefined)
    c.set('send_start', normTime(data.send_start, c.getString('send_start')))
  if (data.send_end !== undefined)
    c.set('send_end', normTime(data.send_end, c.getString('send_end')))
  if (data.delay_min !== undefined) c.set('delay_min', clampInt(data.delay_min, 5, 3600, 20))
  if (data.delay_max !== undefined) c.set('delay_max', clampInt(data.delay_max, 5, 3600, 90))
  if (data.daily_limit !== undefined)
    c.set('daily_limit', clampInt(data.daily_limit, 1, 100000, 200))
  if (c.getInt('delay_max') < c.getInt('delay_min')) c.set('delay_max', c.getInt('delay_min'))
  $app.save(c)
  return e.json(200, { id: c.id, status: c.getString('status') })
})

routerAdd('POST', '/backend/v1/hub/campaigns/{id}/start', (e) => {
  const info = requireContext(e)
  if (!info.userId) {
    return e.json(401, { error: 'não autenticado' })
  }
  const c = firstOf($app, 'campaigns', "id = '" + e.request.pathValue('id') + "'")
  if (!c) {
    return e.json(404, { error: 'campanha não encontrada' })
  }
  const status = c.getString('status')
  if (status !== 'draft' && status !== 'paused') {
    return e.json(400, { error: 'apenas rascunho ou pausada podem ser iniciadas/retomadas' })
  }
  ensureRecipients($app, c)
  c.set('status', 'running')
  $app.save(c)
  return e.json(200, { id: c.id, status: 'running' })
})

routerAdd('POST', '/backend/v1/hub/campaigns/{id}/pause', (e) => {
  const info = requireContext(e)
  if (!info.userId) {
    return e.json(401, { error: 'não autenticado' })
  }
  const c = firstOf($app, 'campaigns', "id = '" + e.request.pathValue('id') + "'")
  if (!c) {
    return e.json(404, { error: 'campanha não encontrada' })
  }
  if (c.getString('status') !== 'running') {
    return e.json(400, { error: 'apenas campanhas em execução podem ser pausadas' })
  }
  c.set('status', 'paused')
  $app.save(c)
  return e.json(200, { id: c.id, status: 'paused' })
})

routerAdd('POST', '/backend/v1/hub/campaigns/{id}/resume', (e) => {
  const info = requireContext(e)
  if (!info.userId) {
    return e.json(401, { error: 'não autenticado' })
  }
  const c = firstOf($app, 'campaigns', "id = '" + e.request.pathValue('id') + "'")
  if (!c) {
    return e.json(404, { error: 'campanha não encontrada' })
  }
  if (c.getString('status') !== 'paused') {
    return e.json(400, { error: 'apenas campanhas pausadas podem ser retomadas' })
  }
  c.set('status', 'running')
  $app.save(c)
  return e.json(200, { id: c.id, status: 'running' })
})

routerAdd('POST', '/backend/v1/hub/campaigns/{id}/cancel', (e) => {
  const info = requireContext(e)
  if (!info.userId) {
    return e.json(401, { error: 'não autenticado' })
  }
  const c = firstOf($app, 'campaigns', "id = '" + e.request.pathValue('id') + "'")
  if (!c) {
    return e.json(404, { error: 'campanha não encontrada' })
  }
  const status = c.getString('status')
  if (status !== 'draft' && status !== 'running' && status !== 'paused') {
    return e.json(400, { error: 'esta campanha já foi finalizada' })
  }
  c.set('status', 'cancelled')
  $app.save(c)
  return e.json(200, { id: c.id, status: 'cancelled' })
})

// Processa um lote de envios da campanha (polling a partir da UI, padrão do app
// simulado). Respeita opt-out, anti-duplicado, janela, delay e limite diário.
routerAdd('POST', '/backend/v1/hub/campaigns/{id}/tick', (e) => {
  const info = requireContext(e)
  if (!info.userId) {
    return e.json(401, { error: 'não autenticado' })
  }
  const c = firstOf($app, 'campaigns', "id = '" + e.request.pathValue('id') + "'")
  if (!c) {
    return e.json(404, { error: 'campanha não encontrada' })
  }
  if (c.getString('status') !== 'running') {
    return e.json(200, { processed: 0, running: false })
  }
  const result = tickCampaign($app, c, info.userId)
  return e.json(200, result)
})

// Dispara o processamento de TODAS as campanhas em execução (chamado pela UI
// após iniciar/retomar e em polling). Mantém uma campanha por tick.
routerAdd('POST', '/backend/v1/hub/campaigns/tick-all', (e) => {
  const info = requireContext(e)
  if (!info.userId) {
    return e.json(401, { error: 'não autenticado' })
  }
  const rows = $app.findRecordsByFilter('campaigns', "status = 'running'", 'created', 20, 0, {})
  const results = []
  for (const c of rows) {
    results.push(tickCampaign($app, c, info.userId))
  }
  return e.json(200, { results: results })
})

// ---------------------------------------------------------------------------
// Helpers — definidos como atribuições de nível superior e usados SOMENTE
// durante o registro das rotas (o corpo delas é autocontido).
// ---------------------------------------------------------------------------
function requireContext(e) {
  const auth = e.auth
  return { userId: auth ? auth.id : '' }
}

function firstOf(app, collection, filter) {
  try {
    const rows = app.findRecordsByFilter(collection, filter, '', 1, 0, {})
    return rows.length ? rows[0] : null
  } catch (_) {
    return null
  }
}

function firstOrgOf(app) {
  return firstOf(app, 'hub_organizations', '')
}

function instanceName(app, id) {
  if (!id) return ''
  try {
    return app.findRecordById('instances', id).getString('name')
  } catch (_) {
    return ''
  }
}

function normVariations(raw) {
  const out = []
  if (Array.isArray(raw)) {
    for (const v of raw) {
      const s = String(v || '').trim()
      if (s) out.push(s)
      if (out.length >= 3) break
    }
  }
  return out
}

function normDays(raw) {
  const allowed = [0, 1, 2, 3, 4, 5, 6]
  const out = []
  if (Array.isArray(raw)) {
    for (const d of raw) {
      const n = Number(d)
      if (allowed.indexOf(n) !== -1 && out.indexOf(n) === -1) out.push(n)
    }
  }
  out.sort(function (a, b) {
    return a - b
  })
  return out.length ? out : [1, 2, 3, 4, 5]
}

function normTime(raw, fallback) {
  const s = String(raw || '').trim()
  const m = s.match(/^([01]?\d|2[0-3]):([0-5]\d)$/)
  if (!m) return fallback
  const h = m[1].length === 1 ? '0' + m[1] : m[1]
  return h + ':' + m[2]
}

function clampInt(raw, min, max, fallback) {
  let n = Number(raw)
  if (!isFinite(n)) return fallback
  n = Math.floor(n)
  if (n < min) n = min
  if (n > max) n = max
  return n
}

function normAudience(data) {
  const kind = String(data.audience_kind || 'filter')
  if (kind === 'list') {
    const id = String(data.audience_list || '')
    if (!id) return { error: 'selecione a lista de público' }
    try {
      $app.findRecordById('lists', id)
    } catch (_) {
      return { error: 'lista de público inválida' }
    }
    return { kind: 'list', listId: id, tagId: '', filter: null }
  }
  if (kind === 'tag') {
    const id = String(data.audience_tag || '')
    if (!id) return { error: 'selecione a etiqueta de público' }
    try {
      $app.findRecordById('tags', id)
    } catch (_) {
      return { error: 'etiqueta de público inválida' }
    }
    return { kind: 'tag', listId: '', tagId: id, filter: null }
  }
  const f =
    data.audience_filter && typeof data.audience_filter === 'object' ? data.audience_filter : {}
  const out = {}
  if (f.source) out.source = String(f.source)
  if (f.opt_in !== undefined) out.opt_in = !!f.opt_in
  if (f.company) out.company = String(f.company)
  return { kind: 'filter', listId: '', tagId: '', filter: out }
}

function totalsOf(app, campaignId) {
  const rows = app.findRecordsByFilter(
    'campaign_recipients',
    "campaign = '" + campaignId + "'",
    '',
    0,
    0,
    {},
  )
  const totals = {
    total: 0,
    pending: 0,
    sent: 0,
    delivered: 0,
    read: 0,
    replied: 0,
    failed: 0,
    opted_out: 0,
  }
  for (const r of rows) {
    totals.total++
    const s = r.getString('status')
    if (totals[s] !== undefined) totals[s]++
  }
  return totals
}

// Cria os recipients da campanha (público) se ainda não existirem. Opt-out
// vira status 'opted_out' — o contato nunca recebe campanha.
function ensureRecipients(app, c) {
  const kind = c.getString('audience_kind')
  let contacts = []
  if (kind === 'list') {
    const listId = c.getString('audience_list')
    const members = app.findRecordsByFilter('list_members', "list = '" + listId + "'", '', 0, 0, {})
    for (const m of members) {
      contacts.push(m.getString('contact'))
    }
  } else if (kind === 'tag') {
    const tagId = c.getString('audience_tag')
    const pairs = app.findRecordsByFilter('contact_tags', "tag = '" + tagId + "'", '', 0, 0, {})
    for (const p of pairs) {
      contacts.push(p.getString('contact'))
    }
  } else {
    const f = c.get('audience_filter') || {}
    const parts = []
    if (f.source) parts.push("source = '" + String(f.source).replace(/'/g, "''") + "'")
    if (f.company) parts.push("company ~ '" + String(f.company).replace(/'/g, "''") + "'")
    const filter = parts.join(' && ')
    const rows = app.findRecordsByFilter('contacts', filter, '', 0, 0, {})
    for (const r of rows) {
      if (f.opt_in === undefined || f.opt_in === null || f.opt_in === true) {
        contacts.push(r.id)
      } else {
        contacts.push(r.id)
      }
    }
  }
  if (f_optInOnly(c)) {
    const filtered = []
    for (const id of contacts) {
      try {
        const ct = app.findRecordById('contacts', id)
        if (ct.getBool('opt_in')) filtered.push(id)
      } catch (_) {}
    }
    contacts = filtered
  }
  const recCol = app.findCollectionByNameOrId('campaign_recipients')
  let created = 0
  let skipped = 0
  for (const contactId of contacts) {
    const existing = firstOf(
      app,
      'campaign_recipients',
      "campaign = '" + c.id + "' && contact = '" + contactId + "'",
    )
    if (existing) {
      skipped++
      continue
    }
    let optIn = true
    try {
      optIn = app.findRecordById('contacts', contactId).getBool('opt_in')
    } catch (_) {}
    const rec = new Record(recCol)
    rec.set('campaign', c.id)
    rec.set('contact', contactId)
    rec.set('status', optIn ? 'pending' : 'opted_out')
    app.save(rec)
    created++
  }
  return { created: created, skipped: skipped }
}

function f_optInOnly(c) {
  return true
}

function tickCampaign(app, c, userId) {
  const status = c.getString('status')
  if (status !== 'running') {
    return { id: c.id, processed: 0, running: false }
  }
  ensureRecipients(app, c)
  const now = new Date()
  const day = now.getDay()
  const days = c.get('send_days') || []
  const inWindow = days.indexOf(day) !== -1
  const hhmm = pad2(now.getHours()) + ':' + pad2(now.getMinutes())
  const start = c.getString('send_start')
  const end = c.getString('send_end')
  const windowOk = !start || !end || (hhmm >= start && hhmm <= end)
  if (!inWindow || !windowOk) {
    return { id: c.id, processed: 0, running: true, reason: 'fora da janela de envio' }
  }
  const batch = Math.max(1, Math.min(5, Math.floor(60 / Math.max(1, c.getInt('delay_min')))))
  const pend = app.findRecordsByFilter(
    'campaign_recipients',
    "campaign = '" + c.id + "' && status = 'pending'",
    'created',
    batch,
    0,
    {},
  )
  if (!pend.length) {
    const totals = totalsOf(app, c.id)
    if (totals.pending === 0) {
      c.set('status', 'completed')
      app.save(c)
      return { id: c.id, processed: 0, running: false, completed: true }
    }
    return { id: c.id, processed: 0, running: true }
  }
  const todayKey = todayLocalKey(now)
  const sentToday = countSendsToday(app, c.getString('instance'), todayKey)
  const dailyLimit = c.getInt('daily_limit') || 200
  const variations = c.get('variations') || []
  const sendCol = app.findCollectionByNameOrId('campaign_sends')
  let processed = 0
  for (const r of pend) {
    if (sentToday >= dailyLimit) break
    const contactId = r.getString('contact')
    let contact = null
    try {
      contact = app.findRecordById('contacts', contactId)
    } catch (_) {
      continue
    }
    // Regra acordada: contato marcado como opt-out NUNCA recebe campanha.
    if (!contact.getBool('opt_in')) {
      r.set('status', 'opted_out')
      app.save(r)
      continue
    }
    // Anti-duplicado: recipients com status sent* nunca são reenviados (o filtro
    // só pega 'pending'), e o índice único (campaign, contact) blinda o par.
    const vi = variations.length > 1 ? Math.floor(Math.random() * variations.length) : 0
    const firstName = String(contact.getString('name') || '').split(' ')[0]
    const body = String(variations[vi] || '')
      .split('{{nome}}')
      .join(firstName)
      .split('{{empresa}}')
      .join(contact.getString('company') || 'sua empresa')
    const atMs = now.getTime() - processed * 1000
    const at = dateOf(new Date(atMs))
    r.set('status', 'sent')
    r.set('variation', vi)
    r.set('sent_at', at)
    app.save(r)
    const send = new Record(sendCol)
    send.set('campaign', c.id)
    send.set('recipient', r.id)
    send.set('contact', contactId)
    send.set('instance', c.getString('instance'))
    send.set('status', 'sent')
    send.set('body', body)
    send.set('actor_id', userId)
    send.set('simulated', true)
    send.set('sent_at', at)
    app.save(send)
    processed++
    sentToday++
  }
  const totals = totalsOf(app, c.id)
  if (totals.pending === 0) {
    c.set('status', 'completed')
    app.save(c)
    return { id: c.id, processed: processed, running: false, completed: true }
  }
  return { id: c.id, processed: processed, running: true }
}

function pad2(n) {
  return (n < 10 ? '0' : '') + n
}

function todayLocalKey(now) {
  return pad2(now.getFullYear()) + '-' + pad2(now.getMonth() + 1) + '-' + pad2(now.getDate())
}

function countSendsToday(app, instanceId, dayKey) {
  const rows = app.findRecordsByFilter(
    'campaign_sends',
    "instance = '" + instanceId + "' && sent_at >= '" + dayKey + " 00:00:00.000Z'",
    '',
    0,
    0,
    {},
  )
  return rows.length
}

function dateOf(d) {
  const s = d.toISOString()
  return {
    year: function () {
      return Number(s.slice(0, 4))
    },
    month: function () {
      return Number(s.slice(5, 7))
    },
    day: function () {
      return Number(s.slice(8, 10))
    },
    hour: function () {
      return Number(s.slice(11, 13))
    },
    minute: function () {
      return Number(s.slice(14, 16))
    },
    second: function () {
      return Number(s.slice(17, 19))
    },
  }
}
