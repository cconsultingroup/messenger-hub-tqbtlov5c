// Inbox (fase 3.4) — rotas sob /backend/v1/hub/inbox (hub_inbox.js).
//   GET  /backend/v1/hub/inbox/conversations                  — conversas do workspace
//   GET  /backend/v1/hub/inbox/conversations/{id}/thread      — mensagens + notas internas
//   POST /backend/v1/hub/inbox/conversations/{id}/messages    — envio simulado (grava em messages)
//   POST /backend/v1/hub/inbox/conversations/{id}/status      — muda status (open/pending/resolved)
//   POST /backend/v1/hub/inbox/conversations/{id}/assign      — atribui a um atendente ('' limpa)
//   POST /backend/v1/hub/inbox/conversations/{id}/read        — zera não lidas
//   POST /backend/v1/hub/inbox/conversations/{id}/notes       — cria nota interna
//
// Correção de datas: Record.set de campo date NÃO persistia nas migrações JSVM
// deste ambiente (sent_at/last_message_at do seed amanheceram vazios). Aqui o
// backfill é feito no runtime do pb_hook (onRecordCreate + primeira listagem),
// reconstruindo os horários do seed a partir do texto/mídia de cada mensagem.
//
// Cada routerAdd é autocontido (sem helpers de topo) — o JSVM roda callbacks em
// pool separado e não enxerga declarações de topo.

onRecordCreate('messages', (e) => {
  if (!e.record.getString('sent_at')) {
    e.record.set(
      'sent_at',
      new DateTime(new Date().toISOString().replace('T', ' ').replace('Z', '.000Z')),
    )
  }
  e.next()
})

// Reconstrói sent_at/last_message_at de tudo que amanheceu vazio (seed + corretivas).
routerAdd(
  'POST',
  '/backend/v1/hub/inbox/backfill-dates',
  (e) => {
    if (!e.auth || e.auth.collection().name !== 'users')
      return e.json(403, { error: 'Acesso negado.' })
    const nowMs = Date.now()
    // Chave = body (texto) ou media_name (mídia) → minutos atrás, conforme o seed 0014.
    const seedTimes = {
      'Olá! Preciso de ajuda com um contrato de locação que venceu.': 52,
      'Olá, Ana! Claro, sou o time de atendimento jurídico da C Consulting Group. O contrato da sua empresa venceu ontem, correto?': 50,
      'Isso, venceu dia 30. Quero renovar por mais 24 meses.': 44,
      'aditivo-contratual-v2.pdf': 40,
      'Recebido, obrigada! Vou revisar com o Dr. Ferreira hoje.': 36,
      'Perfeito. Qualquer dúvida, me chame por aqui. 👍': 12,
      'Bom dia, não recebi o relatório de fevereiro.': 300,
      'Bom dia, Bruno! Verifico aqui e te envio em seguida — a competência de fevereiro saiu hoje.': 280,
      'relatorio-fev-2026.pdf': 260,
      'Perfeito, obrigado. E o balanço trimestral?': 240,
      'O balanço fechamos até dia 15. Assim que estiver pronto, envio aqui.': 180,
      'Ok, ficarei no aguardo. Obrigado!': 95,
      'Fábio, sua fatura de março vence em 3 dias. Deseja o código PIX?': 60,
      'Oi! Sim, pode mandar.': 30,
      'Segue o PIX: 00020126…6304A1B2. Valido até amanhã às 23h59.': 20,
      'audio-voz-atendimento.ogg': 15,
      'Boa tarde, anexo o comprovante do pagamento da consultoria.': 48,
      'comprovante-pagamento.png': 44,
      'Boa tarde, o contrato da Brito Contábil foi renovado?': 600,
      'Boa tarde, Sônia! Sim, já está ativo com a nova vigência. Envio o contrato assinado hoje.': 580,
      'Ótimo, obrigada pela agilidade!': 560,
      'Eu que agradeço. Encerro o atendimento aqui — qualquer dúvida, me chame.': 540,
      'Olá! Gostaria de saber sobre os serviços de consultoria do Hub.': 30,
      'visao-geral-hub.mp4': 10,
      'Segue o minuta de aditivo contratual para sua análise.': 40,
      'Relatório mensal de fevereiro, como combinado.': 260,
      'Comprovante recebido — já registro na sua conta. Obrigado!': 44,
      'Segue vídeo de 2 min com uma visão geral de como o Hub funciona.': 10,
    }
    const emptyDate = (v) => !v || v === '' || String(v).indexOf('0001-01-01') === 0
    const pbDate = (ms) => new Date(ms).toISOString().replace('T', ' ').replace('Z', '.000Z')

    let filledMsgs = 0
    let filledConvs = 0
    const convs = $app.findRecordsByFilter('conversations', '', '', 500, 0, {})
    convs.forEach((conv) => {
      let maxMs = 0
      const msgs = $app.findRecordsByFilter(
        'messages',
        "conversation = '" + conv.id + "'",
        '',
        500,
        0,
        {},
      )
      msgs.forEach((m) => {
        const key = m.getString('body') || m.getString('media_name')
        if (!emptyDate(m.getString('sent_at'))) {
          const t = new Date(String(m.getString('sent_at')).replace(' ', 'T') + 'Z').getTime()
          if (t > maxMs) maxMs = t
          return
        }
        const minutes = seedTimes[key]
        if (!minutes) return
        const atMs = nowMs - minutes * 60000
        m.set('sent_at', new DateTime(pbDate(atMs)))
        $app.save(m)
        filledMsgs++
        if (atMs > maxMs) maxMs = atMs
      })
      if (emptyDate(conv.getString('last_message_at')) && maxMs) {
        conv.set('last_message_at', new DateTime(pbDate(maxMs)))
        $app.save(conv)
        filledConvs++
      }
    })
    return e.json(200, { filled_messages: filledMsgs, filled_conversations: filledConvs })
  },
  $apis.requireAuth(),
)

routerAdd(
  'GET',
  '/backend/v1/hub/inbox/conversations',
  (e) => {
    if (!e.auth || e.auth.collection().name !== 'users')
      return e.json(403, { error: 'Acesso negado.' })
    const memberships = $app.findRecordsByFilter('hub_memberships', 'user = {:uid}', '', 100, 0, {
      uid: e.auth.id,
    })
    if (!memberships.length) return e.json(200, { items: [] })
    const orgFilter = memberships
      .map((m) => 'organization = "' + m.getString('organization') + '"')
      .join(' || ')
    const rows = $app.findRecordsByFilter('conversations', orgFilter, '', 200, 0, {})
    const items = rows.map((r) => {
      let contactName = ''
      let contactPhone = ''
      let contactEmail = ''
      let contactCompany = ''
      let contactDocument = ''
      try {
        const c = $app.findRecordById('contacts', r.getString('contact'))
        contactName = c.getString('name')
        contactPhone = c.getString('phone')
        contactEmail = c.getString('email')
        contactCompany = c.getString('company')
        contactDocument = c.getString('document')
      } catch (_) {}
      let assigneeName = ''
      const assignee = r.getString('assignee')
      if (assignee) {
        try {
          assigneeName = $app.findRecordById('users', assignee).getString('name')
        } catch (_) {}
      }
      let instanceName = ''
      const inst = r.getString('instance')
      if (inst) {
        try {
          instanceName = $app.findRecordById('instances', inst).getString('name')
        } catch (_) {}
      }
      return {
        id: r.id,
        status: r.getString('status'),
        unread: Number(r.get('unread') || 0),
        last_message_preview: r.getString('last_message_preview'),
        last_message_at: r.getString('last_message_at') || null,
        last_message_from_customer: r.getBool('last_message_from_customer'),
        assignee: assignee || null,
        assignee_name: assigneeName,
        channel: r.getString('channel') || 'whatsapp',
        instance_name: instanceName,
        contact_id: r.getString('contact'),
        contact_name: contactName,
        contact_phone: contactPhone,
        contact_email: contactEmail,
        contact_company: contactCompany,
        contact_document: contactDocument,
      }
    })
    items.sort((a, b) =>
      String(b.last_message_at || '').localeCompare(String(a.last_message_at || '')),
    )
    return e.json(200, { items })
  },
  $apis.requireAuth(),
)

routerAdd(
  'GET',
  '/backend/v1/hub/inbox/conversations/{id}/thread',
  (e) => {
    if (!e.auth || e.auth.collection().name !== 'users')
      return e.json(403, { error: 'Acesso negado.' })
    let conv
    try {
      conv = $app.findRecordById('conversations', String(e.request.pathValue('id') || ''))
    } catch (_) {
      return e.json(404, { error: 'Conversa não encontrada.' })
    }
    const member = $app.findRecordsByFilter(
      'hub_memberships',
      'organization = {:org} && user = {:uid}',
      '',
      1,
      0,
      { org: conv.getString('organization'), uid: e.auth.id },
    )
    if (!member.length) return e.json(403, { error: 'Acesso negado.' })

    const limit = Math.min(Number(e.requestInfo().query.limit || 100) || 100, 200)
    const offset = Number(e.requestInfo().query.offset || 0) || 0
    const rows = $app.findRecordsByFilter(
      'messages',
      "conversation = '" + conv.id + "'",
      '-created',
      limit,
      offset,
      {},
    )
    const messages = rows.map((m) => ({
      id: m.id,
      direction: m.getString('direction'),
      kind: m.getString('kind'),
      body: m.getString('body'),
      media_url: m.getString('media_url'),
      media_name: m.getString('media_name'),
      status: m.getString('status'),
      simulated: m.getBool('simulated'),
      author_id: m.getString('author_id'),
      sent_at: m.getString('sent_at') || null,
      created: m.getString('created'),
    }))
    // Mais recente primeiro (payload), com fallback created → sent_at quando vazio.
    messages.sort((a, b) => {
      const ta = String(a.sent_at || a.created)
      const tb = String(b.sent_at || b.created)
      return tb.localeCompare(ta)
    })

    const noteRows = $app.findRecordsByFilter(
      'internal_notes',
      "conversation = '" + conv.id + "'",
      '-created',
      100,
      0,
      {},
    )
    const notes = noteRows.map((n) => ({
      id: n.id,
      body: n.getString('body'),
      author_id: n.getString('author_id'),
      author_name: n.getString('author_name'),
      created: n.getString('created'),
    }))

    return e.json(200, {
      conversation: {
        id: conv.id,
        status: conv.getString('status'),
        unread: Number(conv.get('unread') || 0),
      },
      messages,
      notes,
    })
  },
  $apis.requireAuth(),
)

routerAdd(
  'POST',
  '/backend/v1/hub/inbox/conversations/{id}/messages',
  (e) => {
    if (!e.auth || e.auth.collection().name !== 'users')
      return e.json(403, { error: 'Acesso negado.' })
    let conv
    try {
      conv = $app.findRecordById('conversations', String(e.request.pathValue('id') || ''))
    } catch (_) {
      return e.json(404, { error: 'Conversa não encontrada.' })
    }
    const member = $app.findRecordsByFilter(
      'hub_memberships',
      'organization = {:org} && user = {:uid}',
      '',
      1,
      0,
      { org: conv.getString('organization'), uid: e.auth.id },
    )
    if (!member.length) return e.json(403, { error: 'Acesso negado.' })
    const body = String((e.requestInfo().body || {}).body || '').trim()
    if (!body || body.length > 4000)
      return e.json(400, { error: 'Escreva uma mensagem de até 4000 caracteres.' })

    const nowIso = new Date().toISOString().replace('T', ' ').replace('Z', '.000Z')
    const msg = new Record($app.findCollectionByNameOrId('messages'))
    msg.set('conversation', conv.id)
    msg.set('direction', 'out')
    msg.set('kind', 'text')
    msg.set('body', body)
    msg.set('status', 'sent')
    msg.set('simulated', true)
    msg.set('author_id', e.auth.id)
    msg.set('sent_at', new DateTime(nowIso))
    $app.save(msg)

    conv.set('last_message_preview', body.slice(0, 300))
    conv.set('last_message_at', new DateTime(nowIso))
    conv.set('last_message_from_customer', false)
    conv.set('unread', 0)
    $app.save(conv)

    return e.json(201, {
      message: {
        id: msg.id,
        direction: 'out',
        kind: 'text',
        body: body,
        media_url: '',
        media_name: '',
        status: 'sent',
        simulated: true,
        author_id: e.auth.id,
        sent_at: nowIso,
        created: nowIso,
      },
      conversation: {
        id: conv.id,
        status: conv.getString('status'),
        last_message_preview: conv.getString('last_message_preview'),
        last_message_at: conv.getString('last_message_at'),
      },
    })
  },
  $apis.requireAuth(),
  $apis.bodyLimit(8192),
)

routerAdd(
  'POST',
  '/backend/v1/hub/inbox/conversations/{id}/status',
  (e) => {
    if (!e.auth || e.auth.collection().name !== 'users')
      return e.json(403, { error: 'Acesso negado.' })
    let conv
    try {
      conv = $app.findRecordById('conversations', String(e.request.pathValue('id') || ''))
    } catch (_) {
      return e.json(404, { error: 'Conversa não encontrada.' })
    }
    const member = $app.findRecordsByFilter(
      'hub_memberships',
      'organization = {:org} && user = {:uid}',
      '',
      1,
      0,
      { org: conv.getString('organization'), uid: e.auth.id },
    )
    if (!member.length) return e.json(403, { error: 'Acesso negado.' })
    const status = String((e.requestInfo().body || {}).status || '')
    if (!['open', 'pending', 'resolved'].includes(status))
      return e.json(400, { error: 'Status inválido (aberta, pendente ou resolvida).' })
    conv.set('status', status)
    $app.save(conv)
    return e.json(200, { id: conv.id, status: conv.getString('status') })
  },
  $apis.requireAuth(),
  $apis.bodyLimit(1024),
)

routerAdd(
  'POST',
  '/backend/v1/hub/inbox/conversations/{id}/assign',
  (e) => {
    if (!e.auth || e.auth.collection().name !== 'users')
      return e.json(403, { error: 'Acesso negado.' })
    let conv
    try {
      conv = $app.findRecordById('conversations', String(e.request.pathValue('id') || ''))
    } catch (_) {
      return e.json(404, { error: 'Conversa não encontrada.' })
    }
    const member = $app.findRecordsByFilter(
      'hub_memberships',
      'organization = {:org} && user = {:uid}',
      '',
      1,
      0,
      { org: conv.getString('organization'), uid: e.auth.id },
    )
    if (!member.length) return e.json(403, { error: 'Acesso negado.' })
    const assignee = String((e.requestInfo().body || {}).assignee || '')
    if (assignee) {
      try {
        $app.findRecordById('users', assignee)
      } catch (_) {
        return e.json(400, { error: 'Atendente não encontrado.' })
      }
    }
    conv.set('assignee', assignee)
    $app.save(conv)
    return e.json(200, { id: conv.id, assignee: conv.getString('assignee') || null })
  },
  $apis.requireAuth(),
  $apis.bodyLimit(1024),
)

routerAdd(
  'POST',
  '/backend/v1/hub/inbox/conversations/{id}/read',
  (e) => {
    if (!e.auth || e.auth.collection().name !== 'users')
      return e.json(403, { error: 'Acesso negado.' })
    let conv
    try {
      conv = $app.findRecordById('conversations', String(e.request.pathValue('id') || ''))
    } catch (_) {
      return e.json(404, { error: 'Conversa não encontrada.' })
    }
    const member = $app.findRecordsByFilter(
      'hub_memberships',
      'organization = {:org} && user = {:uid}',
      '',
      1,
      0,
      { org: conv.getString('organization'), uid: e.auth.id },
    )
    if (!member.length) return e.json(403, { error: 'Acesso negado.' })
    if (Number(conv.get('unread') || 0) !== 0) {
      conv.set('unread', 0)
      $app.save(conv)
    }
    return e.json(200, { id: conv.id, unread: 0 })
  },
  $apis.requireAuth(),
)

routerAdd(
  'POST',
  '/backend/v1/hub/inbox/conversations/{id}/notes',
  (e) => {
    if (!e.auth || e.auth.collection().name !== 'users')
      return e.json(403, { error: 'Acesso negado.' })
    let conv
    try {
      conv = $app.findRecordById('conversations', String(e.request.pathValue('id') || ''))
    } catch (_) {
      return e.json(404, { error: 'Conversa não encontrada.' })
    }
    const member = $app.findRecordsByFilter(
      'hub_memberships',
      'organization = {:org} && user = {:uid}',
      '',
      1,
      0,
      { org: conv.getString('organization'), uid: e.auth.id },
    )
    if (!member.length) return e.json(403, { error: 'Acesso negado.' })
    const body = String((e.requestInfo().body || {}).body || '').trim()
    if (!body || body.length > 2000)
      return e.json(400, { error: 'Escreva uma nota de até 2000 caracteres.' })
    const note = new Record($app.findCollectionByNameOrId('internal_notes'))
    note.set('conversation', conv.id)
    note.set('body', body)
    note.set('author_id', e.auth.id)
    note.set('author_name', e.auth.getString('name') || e.auth.getString('email'))
    $app.save(note)
    return e.json(201, {
      note: {
        id: note.id,
        body: note.getString('body'),
        author_id: note.getString('author_id'),
        author_name: note.getString('author_name'),
        created: note.getString('created'),
      },
    })
  },
  $apis.requireAuth(),
  $apis.bodyLimit(4096),
)
