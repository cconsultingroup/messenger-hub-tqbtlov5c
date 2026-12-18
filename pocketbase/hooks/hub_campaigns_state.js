// Campanhas (motor — commit 1): máquina de estados da campanha no servidor.
// Estados: rascunho → agendada → executando → pausada → concluida (+ cancelada,
// terminal). Transições válidas (qualquer outra responde 409):
//   rascunho   → agendada | cancelada
//   agendada   → executando | pausada | cancelada
//   executando → pausada | concluida | cancelada
//   pausada    → executando | cancelada
//   concluida / cancelada → nenhuma
//
// Antes de entrar em executando, valida a instância de envio no servidor:
// existente, com credenciais do provedor salvas e conectada — se não, responde
// 400/409 SEM mudar o estado da campanha ("Instância não conectada — conecte
// antes de executar").
//
// Rotas (autenticadas, padrão do hub_campaigns.js / hub_inbox.js):
//   POST /backend/v1/hub/campaigns/{id}/actions/{action}
//     action = schedule | run | pause | resume | complete | cancel
// Os endpoints antigos /{id}/pause|resume|cancel continuam valendo.
//
// IMPORTANTE (JSVM): cada routerAdd é AUTOCONTIDO — callbacks rodam em pool
// separado e não enxergam declarações de topo; todo helper fica inline.
routerAdd(
  'POST',
  '/backend/v1/hub/campaigns/{id}/actions/{action}',
  (e) => {
    if (!e.auth || e.auth.collection().name !== 'users') {
      return e.json(403, { error: 'Acesso negado.' })
    }

    const action = String(e.request.pathValue('action') || '').trim()
    const validActions = ['schedule', 'run', 'pause', 'resume', 'complete', 'cancel']
    if (validActions.indexOf(action) === -1) {
      return e.json(404, { error: 'Operação não encontrada.' })
    }

    const actionToNext = {
      schedule: 'agendada',
      run: 'executando',
      pause: 'pausada',
      resume: 'executando',
      complete: 'concluida',
      cancel: 'cancelada',
    }
    const next = actionToNext[action]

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
    const allowed = {
      rascunho: ['agendada', 'cancelada'],
      agendada: ['executando', 'pausada', 'cancelada'],
      executando: ['pausada', 'concluida', 'cancelada'],
      pausada: ['executando', 'cancelada'],
      concluida: [],
      cancelada: [],
    }
    if (allowed[current] === undefined) {
      return e.json(409, {
        error: 'Status desconhecido ("' + current + '") — nenhuma transição é permitida.',
      })
    }
    if (allowed[current].indexOf(next) === -1) {
      return e.json(409, {
        error: 'Transição inválida: ' + current + ' → ' + next + '.',
      })
    }

    // Validação pré-execução (executando): instância precisa existir, ter
    // credenciais do provedor salvas e estar conectada. Nada muda no registro
    // quando falha — a campanha continua no estado anterior.
    if (next === 'executando') {
      const instanceId = c.getString('instance')
      if (!instanceId) {
        return e.json(400, {
          error: 'Nenhuma instância de envio vinculada — vincule uma antes de executar.',
        })
      }
      let inst
      try {
        inst = $app.findRecordById('instances', instanceId)
      } catch (_) {
        return e.json(400, {
          error: 'Instância de envio não encontrada — vincule uma válida antes de executar.',
        })
      }
      const provider = inst.getString('provider')
      const configured =
        provider === 'cloud_api'
          ? !!inst.getString('phone_number_id') &&
            !!inst.getString('waba_id') &&
            !!inst.getString('cloud_access_token_hash')
          : !!inst.getString('evolution_url') && !!inst.getString('evolution_api_key_hash')
      if (!configured) {
        return e.json(400, {
          error:
            'Instância sem credenciais configuradas — salve as credenciais do provedor antes de executar.',
        })
      }
      if (inst.getString('status') !== 'connected') {
        return e.json(400, {
          error: 'Instância não conectada — conecte antes de executar.',
        })
      }
    }

    const nowIso = new Date().toISOString().replace('T', ' ').replace('Z', '.000Z')
    if (next === 'agendada' || next === 'pausada') {
      if (!c.getString('scheduled_at')) c.set('scheduled_at', new DateTime(nowIso))
    }
    if (next === 'executando') {
      c.set('scheduled_at', '')
      if (!c.getString('started_at')) c.set('started_at', new DateTime(nowIso))
      c.set('finished_at', '')
    }
    if (next === 'concluida' || next === 'cancelada') {
      c.set('finished_at', new DateTime(nowIso))
    }
    if (next === 'cancelada') {
      const recCol = $app.findCollectionByNameOrId('campaign_recipients')
      const pend = $app.findRecordsByFilter(
        'campaign_recipients',
        "campaign = '" + c.id + "' && status = 'pendente'",
        '',
        0,
        0,
        {},
      )
      for (const r of pend) r.set('status', 'cancelado')
      for (const r of pend) $app.save(r)
    }

    c.set('status', next)
    $app.save(c)
    return e.json(200, { id: c.id, status: next, previous_status: current })
  },
  $apis.requireAuth(),
  $apis.bodyLimit(1024),
)
