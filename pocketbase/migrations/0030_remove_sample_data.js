// LIMPEZA DOS DADOS DE EXEMPLO — pedido do usuário ("retire os dados fictícios,
// mas não retire a funcionalidade"). No-op em banco vazio e em banco que nunca
// recebeu os seeds. Mantém: organização "C Consulting Group", usuário
// marketing@cconsultingroup.com.br, chaves MCP (0010/0027) e QUALQUER registro
// criado pelo usuário (Heloiza, C Cont e afins) — a exclusão usa os critérios
// exatos dos seeds, nunca "apagar tudo que existe".
//
// Ordem respeitada: filhos (mensagens, notas, envios, recipients, vínculos)
// antes dos pais (conversas, campanhas, instâncias, listas, contatos, etiquetas).
migrate(
  (app) => {
    function findIds(collection, filter) {
      try {
        return app.findRecordsByFilter(collection, filter, '', 0, 0, {}).map(function (r) {
          return r.id
        })
      } catch (_) {
        return []
      }
    }
    function deleteByFilter(collection, filter) {
      const rows = app.findRecordsByFilter(collection, filter, '', 0, 0, {})
      for (const r of rows) app.delete(r)
    }
    function quote(v) {
      return "'" + String(v).replace(/'/g, "\\'") + "'"
    }

    // ---- 1. Campanha de teste (0024) + seus recipients e log de envios ------
    const testCampaigns = findIds('campaigns', "name = 'Lembrete de vencimento — dezembro'")
    for (const cid of testCampaigns) {
      deleteByFilter('campaign_sends', 'campaign = ' + quote(cid))
      deleteByFilter('campaign_recipients', 'campaign = ' + quote(cid))
      const c = app.findRecordById('campaigns', cid)
      app.delete(c)
    }

    // ---- 2. Instâncias de exemplo (0007) e seus eventos ---------------------
    const seedInstances = findIds(
      'instances',
      "name = 'Atendimento Jurídico (Cloud API)' || name = 'Cobrança Contábil (Evolution API)'",
    )
    for (const iid of seedInstances) {
      deleteByFilter('instance_events', 'instance = ' + quote(iid))
      const inst = app.findRecordById('instances', iid)
      app.delete(inst)
    }

    // ---- 3. Contatos do seed (0007) e tudo que os referencia ---------------
    // Critério: a lista EXATA de phones do seed. Telefones criados pelo usuário
    // (Heloiza, C Cont e futuros) nunca estão nela.
    const SEED_PHONES = [
      '+5581998123401',
      '+5581997654302',
      '+5581996543203',
      '+5581995432104',
      '+5581994321005',
      '+5581993210906',
      '+5581992109807',
      '+5581991098708',
      '+5581990987609',
      '+5581989876510',
      '+5581988765411',
      '+5581987654312',
      '+5581986543213',
      '+5581985432114',
      '+5581984321015',
      '+5581983210916',
      '+5581982109817',
      '+5581981098718',
      '+5581980987619',
      '+5581979876520',
    ]
    const contactIds = findIds('contacts', SEED_PHONES.map(quote).join(' || '))
    const contactFilter = contactIds.map(quote).join(' || ')

    // 3a. conversas do Inbox (0014): mensagens e notas antes da conversa.
    const convIds = contactIds.length
      ? findIds('conversations', 'contact = ' + contactIds.map(quote).join(' || contact = '))
      : []
    for (const vid of convIds) {
      deleteByFilter('messages', 'conversation = ' + quote(vid))
      deleteByFilter('internal_notes', 'conversation = ' + quote(vid))
      app.delete(app.findRecordById('conversations', vid))
    }

    // 3b. recipients/envios que apontam para os contatos do seed (de campanhas
    // que NÃO são a de teste, caso existam).
    if (contactIds.length) {
      const cfilter = contactIds.map(quote).join(' || ')
      const recIds = findIds('campaign_recipients', 'contact = ' + cfilter)
      for (const rid of recIds) deleteByFilter('campaign_sends', 'recipient = ' + quote(rid))
      deleteByFilter('campaign_recipients', 'contact = ' + cfilter)

      deleteByFilter('list_members', 'contact = ' + cfilter)
      deleteByFilter('contact_tags', 'contact = ' + cfilter)
      for (const cid of contactIds) app.delete(app.findRecordById('contacts', cid))
    }

    // ---- 4. Listas de exemplo (0007) e membros remanescentes ---------------
    const seedLists = findIds(
      'lists',
      "name = 'Clientes com vencimento próximo' || name = 'Financeiro — filtro salvo'",
    )
    for (const lid of seedLists) {
      deleteByFilter('list_members', 'list = ' + quote(lid))
      app.delete(app.findRecordById('lists', lid))
    }

    // ---- 5. Etiquetas de exemplo (0007) e vínculos remanescentes -----------
    const seedTags = findIds(
      'tags',
      "name = 'Cliente' || name = 'Prospect' || name = 'Vencimento' || name = 'Financeiro'",
    )
    for (const tid of seedTags) {
      deleteByFilter('contact_tags', 'tag = ' + quote(tid))
      app.delete(app.findRecordById('tags', tid))
    }

    // ---- 6. Métricas diárias fictícias (0007): os 30 dias exatos do seed ---
    // O seed grava day = YYYY-MM-DD 00:00:00.000Z dos últimos 30 dias corridos;
    // como o conjunto muda por dia, apagamos QUALQUER linha de stats que ainda
    // exista — a coleção só é alimentada pelo seed (nenhum fluxo do app escreve
    // nela ainda; o motor de disparo é fase futura).
    deleteByFilter('message_daily_stats', 'id != ""')

    // ---- 7. Verificação: nada do seed pode sobrar --------------------------
    const checks = [
      ['campaigns', "name = 'Lembrete de vencimento — dezembro'"],
      ['instances', "name = 'Atendimento Jurídico (Cloud API)'"],
      ['instances', "name = 'Cobrança Contábil (Evolution API)'"],
      ['lists', "name = 'Clientes com vencimento próximo'"],
      ['lists', "name = 'Financeiro — filtro salvo'"],
      ['tags', "name = 'Cliente'"],
      ['tags', "name = 'Prospect'"],
      ['tags', "name = 'Vencimento'"],
      ['tags', "name = 'Financeiro'"],
      ['message_daily_stats', 'id != ""'],
    ]
    for (const [col, filter] of checks) {
      if (findIds(col, filter).length) {
        throw new Error('limpeza incompleta: ' + col + ' ainda tem registros de exemplo')
      }
    }
    if (contactIds.length && findIds('contacts', contactFilter).length) {
      throw new Error('limpeza incompleta: ainda há contatos de exemplo')
    }
  },
  (app) => {},
)
