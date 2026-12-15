// Campanhas (fase 4): campanha de teste com destinatários reais, para a
// listagem da nova página não abrir vazia. Idempotente: só cria se não
// houver nenhuma campanha no workspace.
// Público: lista estática "Clientes com vencimento próximo" (4 membros).
// Não dispara nada — o disparo é pela interface, em fase própria.
migrate(
  (app) => {
    const orgs = app.findRecordsByFilter('hub_organizations', '', 'created', 1, 0, {})
    if (!orgs.length) return
    const orgId = orgs[0].id

    // Já existe campanha? Nada a fazer (idempotente em qualquer cópia).
    if (app.findRecordsByFilter('campaigns', "workspace = '" + orgId + "'", '', 1, 0, {}).length) {
      return
    }

    // Lista estática semeada na 0007.
    let list
    try {
      list = app.findFirstRecordByFilter('lists', "kind = 'static'")
    } catch (_) {
      return
    }

    // Membros da lista → destinatários (opt_out para opt_in = false).
    const members = app.findRecordsByFilter(
      'list_members',
      "list = '" + list.id + "'",
      '',
      0,
      0,
      {},
    )
    const contactIds = []
    for (const m of members) {
      const cid = m.getString('contact')
      if (contactIds.indexOf(cid) === -1) contactIds.push(cid)
    }

    const col = app.findCollectionByNameOrId('campaigns')
    const rec = new Record(col)
    rec.set('workspace', orgId)
    rec.set('name', 'Lembrete de vencimento — dezembro')
    rec.set('audience_type', 'static_list')
    rec.set('audience_ref', list.id)
    rec.set(
      'message_variations',
      JSON.stringify([
        'Olá! Passando para lembrar que sua fatura vence em breve. Qualquer dúvida, responda esta mensagem.',
        'Oi! Sua fatura deste mês vence nos próximos dias. Se preferir, já posso enviar o código de pagamento por aqui.',
        'Bom dia! Lembrando do vencimento da sua fatura. Precisa de uma segunda via? É só responder.',
      ]),
    )
    rec.set('window_start', '08:00')
    rec.set('window_end', '18:00')
    rec.set('window_days', '["seg","ter","qua","qui","sex"]')
    rec.set('delay_min_seconds', 20)
    rec.set('delay_max_seconds', 90)
    rec.set('daily_limit_per_instance', 200)
    rec.set('timezone', 'America/Recife')
    rec.set('status', 'rascunho')
    app.save(rec)

    const recCol = app.findCollectionByNameOrId('campaign_recipients')
    for (const contactId of contactIds) {
      let optIn = true
      try {
        optIn = app.findRecordById('contacts', contactId).getBool('opt_in')
      } catch (_) {}
      const r = new Record(recCol)
      r.set('campaign', rec.id)
      r.set('contact', contactId)
      r.set('status', optIn ? 'pendente' : 'opt_out')
      app.save(r)
    }
  },
  (app) => {
    try {
      const orgs = app.findRecordsByFilter('hub_organizations', '', 'created', 1, 0, {})
      if (!orgs.length) return
      const rows = app.findRecordsByFilter(
        'campaigns',
        "workspace = '" + orgs[0].id + "' && name = 'Lembrete de vencimento — dezembro'",
        '',
        0,
        0,
        {},
      )
      for (const r of rows) app.delete(r)
    } catch (_) {}
  },
)
