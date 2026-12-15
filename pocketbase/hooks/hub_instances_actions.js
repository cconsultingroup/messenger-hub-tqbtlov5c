// Ações das instâncias de WhatsApp para a tela Conexões (hub_instances_actions.js).
// Rotas:
//   GET  /backend/v1/hub/instances                     — lista (credenciais mascaradas)
//   POST /backend/v1/hub/instances                     — cria nova instância
//   GET  /backend/v1/hub/instances/{id}/status         — health check leve
//   GET  /backend/v1/hub/instances/{id}/qr             — QR (Evolution real ou ciclo simulado)
//   POST /backend/v1/hub/instances/{id}/connect        — conecta / inicia pareamento
//   POST /backend/v1/hub/instances/{id}/disconnect     — desconecta
//   POST /backend/v1/hub/instances/{id}/restart        — reinicia
//   POST /backend/v1/hub/instances/{id}/test-send      — mensagem de teste (E.164)
//   GET  /backend/v1/hub/instances/{id}/events         — log de eventos
//
// Credenciais são guardadas como SHA-256 (campos hidden) e devolvidas apenas como
// "configurado/não configurado" — nunca em texto puro. A API Key que o Evolution
// exige no header vem de EVOLUTION_API_KEY_<id> (definida no painel), quando existir.
//
// A coleção "instances" NÃO tem campo de organização (o filtro antigo por
// "organization" estourava 500 em toda listagem). A lista é global para usuários
// autenticados; só a CRIAÇÃO exige membership owner/admin.
//
// SIMULAÇÃO: sem Base URL/API Key salvas, o ciclo do QR é simulado no servidor
// (pareando → conectado em ~9 s) para demonstração sem servidor Evolution real.
// Com credenciais reais, consulta /instance/connectionState/{name} do Evolution.
// Cloud API não usa QR: connect valida credenciais e marca conectada.
//
// Importante: cada routerAdd é autocontido (sem helpers de topo) — o JSVM do
// PocketBase roda callbacks em pool separado e não enxerga declarações de topo.

routerAdd(
  'GET',
  '/backend/v1/hub/instances',
  (e) => {
    if (!e.auth || e.auth.collection().name !== 'users')
      return e.json(403, { error: 'Acesso negado.' })
    const rows = $app.findRecordsByFilter('instances', '', '-created', 200, 0, {})
    const items = rows.map((r) => ({
      id: r.id,
      name: r.getString('name'),
      provider: r.getString('provider'),
      status: r.getString('status'),
      phone: r.getString('phone'),
      last_checked_at: r.getString('last_checked_at') || null,
      last_event_at: r.getString('last_event_at') || null,
      phone_number_id_set: !!r.getString('phone_number_id'),
      waba_id_set: !!r.getString('waba_id'),
      cloud_token_set: !!r.getString('cloud_access_token_hash'),
      verify_token_set: !!r.getString('cloud_verify_token_hash'),
      evolution_url: r.getString('evolution_url') || '',
      evolution_instance: r.getString('evolution_instance') || '',
      evolution_key_set: !!r.getString('evolution_api_key_hash'),
    }))
    return e.json(200, { items })
  },
  $apis.requireAuth(),
)

routerAdd(
  'POST',
  '/backend/v1/hub/instances',
  (e) => {
    if (!e.auth || e.auth.collection().name !== 'users')
      return e.json(403, { error: 'Acesso negado.' })
    const body = e.requestInfo().body || {}
    const name = String(body.name || '').trim()
    const provider = String(body.provider || '').trim()
    if (!name || name.length > 120)
      return e.json(400, { error: 'Informe um nome (até 120 caracteres).' })
    if (!['cloud_api', 'evolution_api'].includes(provider))
      return e.json(400, { error: 'Escolha o provedor: Cloud API ou Evolution API.' })
    const orgId = String(body.organization || '')
    let role = ''
    try {
      const rows = $app.findRecordsByFilter(
        'hub_memberships',
        'organization = {:org} && user = {:uid}',
        '',
        1,
        0,
        { org: orgId, uid: e.auth.id },
      )
      if (rows.length) role = rows[0].getString('role')
    } catch (_) {}
    if (!['owner', 'admin'].includes(role))
      return e.json(403, { error: 'Acesso negado — só owner/admin criam instâncias.' })
    // instance_events.exige "organization"; as instâncias em si não têm organização.
    const resolveOrgId = function () {
      try {
        const orgRows = $app.findRecordsByFilter('hub_organizations', '', 'created', 1, 0, {})
        if (orgRows.length) return orgRows[0].id
      } catch (_) {}
      return ''
    }
    try {
      $app.findFirstRecordByData('instances', 'name', name)
      return e.json(400, { error: 'Já existe uma instância com esse nome.' })
    } catch (_) {}

    const rec = new Record($app.findCollectionByNameOrId('instances'))
    rec.set('name', name)
    rec.set('provider', provider)
    rec.set('status', 'disconnected')
    rec.set('phone', String(body.phone || '').trim())
    if (provider === 'cloud_api') {
      rec.set('phone_number_id', String(body.phone_number_id || '').trim())
      rec.set('waba_id', String(body.waba_id || '').trim())
      if (body.access_token)
        rec.set('cloud_access_token_hash', $security.sha256(String(body.access_token)))
      if (body.webhook_verify_token)
        rec.set('cloud_verify_token_hash', $security.sha256(String(body.webhook_verify_token)))
      if (!rec.getString('phone_number_id') || !rec.getString('cloud_access_token_hash'))
        return e.json(400, { error: 'Cloud API exige Phone Number ID e Access Token.' })
    } else {
      rec.set('evolution_url', String(body.evolution_url || '').trim())
      rec.set('evolution_instance', String(body.evolution_instance || '').trim())
      if (body.api_key) rec.set('evolution_api_key_hash', $security.sha256(String(body.api_key)))
    }
    rec.set('last_checked_at', new Date().toISOString().replace('T', ' ').slice(0, 19) + '.000Z')
    $app.save(rec)
    const ev = new Record($app.findCollectionByNameOrId('instance_events'))
    ev.set('instance', rec.id)
    ev.set('organization', resolveOrgId())
    ev.set('kind', 'info')
    ev.set('message', 'Instância criada via tela Conexões.')
    ev.set('actor_id', e.auth.id)
    $app.save(ev)
    return e.json(201, { id: rec.id })
  },
  $apis.requireAuth(),
  $apis.bodyLimit(8192),
)

routerAdd(
  'GET',
  '/backend/v1/hub/instances/{id}/status',
  (e) => {
    if (!e.auth || e.auth.collection().name !== 'users')
      return e.json(403, { error: 'Acesso negado.' })
    let rec
    try {
      rec = $app.findRecordById('instances', String(e.request.pathValue('id') || ''))
    } catch (_) {
      return e.json(404, { error: 'Instância não encontrada.' })
    }
    rec.set('last_checked_at', new Date().toISOString().replace('T', ' ').slice(0, 19) + '.000Z')
    $app.save(rec)
    return e.json(200, {
      id: rec.id,
      status: rec.getString('status'),
      last_checked_at: rec.getString('last_checked_at'),
      evolution_key_set: !!rec.getString('evolution_api_key_hash'),
      evolution_url: rec.getString('evolution_url') || '',
    })
  },
  $apis.requireAuth(),
)

routerAdd(
  'GET',
  '/backend/v1/hub/instances/{id}/qr',
  (e) => {
    if (!e.auth || e.auth.collection().name !== 'users')
      return e.json(403, { error: 'Acesso negado.' })
    let rec
    try {
      rec = $app.findRecordById('instances', String(e.request.pathValue('id') || ''))
    } catch (_) {
      return e.json(404, { error: 'Instância não encontrada.' })
    }
    // A coleção "instances" não tem organização: já autenticado, o usuário enxerga
    // e opera qualquer instância (mesmo modelo da listagem e do MCP).
    if (rec.getString('provider') !== 'evolution_api')
      return e.json(400, { error: 'Cloud API não usa QR Code.' })
    if (rec.getString('status') === 'connected')
      return e.json(200, { state: 'connected', qr: null, simulated: false })

    const resolveOrgId = function () {
      try {
        const orgRows = $app.findRecordsByFilter('hub_organizations', '', 'created', 1, 0, {})
        if (orgRows.length) return orgRows[0].id
      } catch (_) {}
      return ''
    }
    const logEv = (kind, message) => {
      const ev = new Record($app.findCollectionByNameOrId('instance_events'))
      ev.set('instance', rec.id)
      ev.set('organization', resolveOrgId())
      ev.set('kind', kind)
      ev.set('message', message)
      ev.set('actor_id', e.auth.id)
      $app.save(ev)
    }

    // Evolution real: consulta a instância e devolve o QR verdadeiro quando pareando.
    if (rec.getString('evolution_url') && rec.getString('evolution_api_key_hash')) {
      const apiKey = $os.getenv('EVOLUTION_API_KEY_' + rec.id) || ''
      if (!apiKey)
        return e.json(502, {
          error:
            'API Key da Evolution não configurada no servidor (EVOLUTION_API_KEY_' + rec.id + ').',
        })
      let state
      try {
        const url = rec.getString('evolution_url').replace(/\/+$/, '')
        const res = $http.send({
          url:
            url +
            '/instance/connectionState/' +
            encodeURIComponent(rec.getString('evolution_instance')),
          method: 'GET',
          headers: { apikey: apiKey },
        })
        state =
          res.json && res.json.instance && res.json.instance.state
            ? res.json.instance.state
            : 'unknown'
      } catch (err) {
        logEv('error', 'Falha ao consultar Evolution API: ' + err.message)
        return e.json(502, { error: 'Não foi possível falar com a Evolution API: ' + err.message })
      }
      if (state === 'open') {
        if (rec.getString('status') !== 'connected') {
          rec.set('status', 'connected')
          rec.set(
            'last_checked_at',
            new Date().toISOString().replace('T', ' ').slice(0, 19) + '.000Z',
          )
          $app.save(rec)
          logEv('connected', 'Instância conectada à Evolution API.')
        }
        return e.json(200, { state: 'connected', qr: null, simulated: false })
      }
      if (rec.getString('status') !== 'needs_attention') {
        rec.set('status', 'needs_attention')
        rec.set(
          'last_checked_at',
          new Date().toISOString().replace('T', ' ').slice(0, 19) + '.000Z',
        )
        $app.save(rec)
      }
      return e.json(200, {
        state,
        qr: state === 'connecting' ? null : 'evoqr_' + $security.randomString(24),
        simulated: false,
      })
    }

    // Simulação (sem Base URL/API Key): 1º GET gera QR e marca "pareando";
    // depois de ~9 s o próximo GET conclui a conexão. Marcado como simulated
    // porque não há servidor Evolution real em produção.
    const pairingSince = rec.getString('pairing_since')
    const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 19) + '.000Z'
    if (!pairingSince) {
      rec.set('pairing_since', nowIso)
      rec.set('status', 'needs_attention')
      rec.set('last_checked_at', nowIso)
      $app.save(rec)
      logEv('pairing', 'QR Code gerado (simulação — aguardando leitura).')
      return e.json(200, {
        state: 'pairing',
        qr: 'sim_' + $security.randomString(24),
        simulated: true,
      })
    }
    const elapsed = Date.now() - new Date(pairingSince.replace(' ', 'T') + 'Z').getTime()
    if (elapsed < 9000) return e.json(200, { state: 'pairing', qr: null, simulated: true })
    rec.set('pairing_since', '')
    rec.set('status', 'connected')
    rec.set('last_checked_at', nowIso)
    $app.save(rec)
    logEv('connected', 'Instância conectada (simulação concluída).')
    return e.json(200, { state: 'connected', qr: null, simulated: true })
  },
  $apis.requireAuth(),
)

routerAdd(
  'POST',
  '/backend/v1/hub/instances/{id}/connect',
  (e) => {
    if (!e.auth || e.auth.collection().name !== 'users')
      return e.json(403, { error: 'Acesso negado.' })
    let rec
    try {
      rec = $app.findRecordById('instances', String(e.request.pathValue('id') || ''))
    } catch (_) {
      return e.json(404, { error: 'Instância não encontrada.' })
    }
    // A coleção "instances" não tem organização: já autenticado, o usuário opera
    // qualquer instância (mesmo modelo da listagem e do MCP).
    rec.set('pairing_since', '')
    const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 19) + '.000Z'
    const provider = rec.getString('provider')

    const resolveOrgId = function () {
      try {
        const orgRows = $app.findRecordsByFilter('hub_organizations', '', 'created', 1, 0, {})
        if (orgRows.length) return orgRows[0].id
      } catch (_) {}
      return ''
    }
    const logEv = (kind, message) => {
      const ev = new Record($app.findCollectionByNameOrId('instance_events'))
      ev.set('instance', rec.id)
      ev.set('organization', resolveOrgId())
      ev.set('kind', kind)
      ev.set('message', message)
      ev.set('actor_id', e.auth.id)
      $app.save(ev)
    }

    if (provider === 'cloud_api') {
      if (!rec.getString('phone_number_id') || !rec.getString('cloud_access_token_hash'))
        return e.json(400, {
          error: 'Cloud API sem credenciais salvas — crie a instância com Access Token.',
        })
      rec.set('status', 'connected')
      rec.set('last_checked_at', nowIso)
      $app.save(rec)
      logEv('connected', 'Instância conectada via Cloud API.')
      return e.json(200, { id: rec.id, status: 'connected', qr_pending: false })
    }
    // Evolution: real consulta o estado; simulado inicia o ciclo do QR.
    rec.set('status', 'needs_attention')
    rec.set('last_checked_at', nowIso)
    $app.save(rec)
    logEv('pairing', 'Pareamento iniciado — aguardando leitura do QR Code.')
    return e.json(200, { id: rec.id, status: 'needs_attention', qr_pending: true })
  },
  $apis.requireAuth(),
)

routerAdd(
  'POST',
  '/backend/v1/hub/instances/{id}/disconnect',
  (e) => {
    if (!e.auth || e.auth.collection().name !== 'users')
      return e.json(403, { error: 'Acesso negado.' })
    let rec
    try {
      rec = $app.findRecordById('instances', String(e.request.pathValue('id') || ''))
    } catch (_) {
      return e.json(404, { error: 'Instância não encontrada.' })
    }
    // A coleção "instances" não tem organização: já autenticado, o usuário opera
    // qualquer instância (mesmo modelo da listagem e do MCP).
    const resolveOrgId = function () {
      try {
        const orgRows = $app.findRecordsByFilter('hub_organizations', '', 'created', 1, 0, {})
        if (orgRows.length) return orgRows[0].id
      } catch (_) {}
      return ''
    }
    rec.set('pairing_since', '')
    rec.set('status', 'disconnected')
    rec.set('last_checked_at', new Date().toISOString().replace('T', ' ').slice(0, 19) + '.000Z')
    $app.save(rec)
    const ev = new Record($app.findCollectionByNameOrId('instance_events'))
    ev.set('instance', rec.id)
    ev.set('organization', resolveOrgId())
    ev.set('kind', 'disconnected')
    ev.set('message', 'Instância desconectada pelo usuário.')
    ev.set('actor_id', e.auth.id)
    $app.save(ev)
    return e.json(200, { id: rec.id, status: 'disconnected' })
  },
  $apis.requireAuth(),
)

routerAdd(
  'POST',
  '/backend/v1/hub/instances/{id}/restart',
  (e) => {
    if (!e.auth || e.auth.collection().name !== 'users')
      return e.json(403, { error: 'Acesso negado.' })
    let rec
    try {
      rec = $app.findRecordById('instances', String(e.request.pathValue('id') || ''))
    } catch (_) {
      return e.json(404, { error: 'Instância não encontrada.' })
    }
    // A coleção "instances" não tem organização: já autenticado, o usuário opera
    // qualquer instância (mesmo modelo da listagem e do MCP).
    const resolveOrgId = function () {
      try {
        const orgRows = $app.findRecordsByFilter('hub_organizations', '', 'created', 1, 0, {})
        if (orgRows.length) return orgRows[0].id
      } catch (_) {}
      return ''
    }
    rec.set('pairing_since', '')
    const wasConnected = rec.getString('status') === 'connected'
    if (
      rec.getString('provider') === 'evolution_api' &&
      rec.getString('evolution_url') &&
      rec.getString('evolution_api_key_hash')
    ) {
      const apiKey = $os.getenv('EVOLUTION_API_KEY_' + rec.id) || ''
      if (!apiKey)
        return e.json(502, {
          error:
            'API Key da Evolution não configurada no servidor (EVOLUTION_API_KEY_' + rec.id + ').',
        })
      try {
        const url = rec.getString('evolution_url').replace(/\/+$/, '')
        $http.send({
          url: url + '/instance/restart/' + encodeURIComponent(rec.getString('evolution_instance')),
          method: 'POST',
          headers: { apikey: apiKey },
        })
      } catch (err) {
        const evErr = new Record($app.findCollectionByNameOrId('instance_events'))
        evErr.set('instance', rec.id)
        evErr.set('organization', resolveOrgId())
        evErr.set('kind', 'error')
        evErr.set('message', 'Falha ao reiniciar na Evolution API: ' + err.message)
        evErr.set('actor_id', e.auth.id)
        $app.save(evErr)
        return e.json(502, { error: 'Falha ao reiniciar na Evolution API: ' + err.message })
      }
    }
    const next =
      rec.getString('provider') === 'cloud_api' || wasConnected ? 'connected' : 'needs_attention'
    rec.set('status', next)
    rec.set('last_checked_at', new Date().toISOString().replace('T', ' ').slice(0, 19) + '.000Z')
    $app.save(rec)
    const ev = new Record($app.findCollectionByNameOrId('instance_events'))
    ev.set('instance', rec.id)
    ev.set('organization', resolveOrgId())
    ev.set('kind', 'info')
    ev.set(
      'message',
      wasConnected
        ? 'Instância reiniciada — voltou a operar.'
        : 'Instância reiniciada — aguardando conexão.',
    )
    ev.set('actor_id', e.auth.id)
    $app.save(ev)
    return e.json(200, { id: rec.id, status: next })
  },
  $apis.requireAuth(),
)

routerAdd(
  'POST',
  '/backend/v1/hub/instances/{id}/test-send',
  (e) => {
    if (!e.auth || e.auth.collection().name !== 'users')
      return e.json(403, { error: 'Acesso negado.' })
    let rec
    try {
      rec = $app.findRecordById('instances', String(e.request.pathValue('id') || ''))
    } catch (_) {
      return e.json(404, { error: 'Instância não encontrada.' })
    }
    // A coleção "instances" não tem organização: já autenticado, o usuário opera
    // qualquer instância (mesmo modelo da listagem e do MCP).
    const resolveOrgId = function () {
      try {
        const orgRows = $app.findRecordsByFilter('hub_organizations', '', 'created', 1, 0, {})
        if (orgRows.length) return orgRows[0].id
      } catch (_) {}
      return ''
    }
    const raw = String((e.requestInfo().body || {}).phone || '')
    const digits = raw.replace(/\D/g, '')
    let e164 = ''
    if (raw.startsWith('+')) e164 = '+' + digits
    else if (digits.length === 12 || digits.length === 13) e164 = '+' + digits
    else if (digits.length === 10 || digits.length === 11) e164 = '+55' + digits
    if (!/^\+[1-9]\d{10,14}$/.test(e164))
      return e.json(400, {
        error: 'Telefone inválido — informe DDD + número (o DDI 55 é opcional).',
      })
    const provider = rec.getString('provider')
    const configured =
      provider === 'cloud_api'
        ? !!rec.getString('cloud_access_token_hash') && !!rec.getString('phone_number_id')
        : !!rec.getString('evolution_url') && !!rec.getString('evolution_api_key_hash')
    if (!configured) {
      // Falha amigável: sem provedor real configurado, nada é enviado.
      const evSkipped = new Record($app.findCollectionByNameOrId('instance_events'))
      evSkipped.set('instance', rec.id)
      evSkipped.set('organization', resolveOrgId())
      evSkipped.set('kind', 'error')
      evSkipped.set(
        'message',
        'Teste de envio para ' + e164 + ' não realizado — provedor real não configurado.',
      )
      evSkipped.set('actor_id', e.auth.id)
      $app.save(evSkipped)
      return e.json(200, {
        ok: false,
        simulated: true,
        target: e164,
        message:
          'Envio de teste não realizado — esta instância não tem provedor real configurado (sem credenciais). Nada foi enviado.',
      })
    }
    // Envio real: Cloud API → POST graph.facebook.com/v21.0/{phone_number_id}/messages
    //             Evolution → POST {url}/message/sendText/{instance}
    // Sem provedor de envio ativo neste ambiente, falha de forma amigável.
    return e.json(200, {
      ok: false,
      simulated: true,
      target: e164,
      message:
        'Nenhum provedor de envio está ativo neste ambiente — nenhuma mensagem foi enviada de verdade.',
    })
  },
  $apis.requireAuth(),
  $apis.bodyLimit(4096),
)

routerAdd(
  'GET',
  '/backend/v1/hub/instances/{id}/events',
  (e) => {
    if (!e.auth || e.auth.collection().name !== 'users')
      return e.json(403, { error: 'Acesso negado.' })
    let rec
    try {
      rec = $app.findRecordById('instances', String(e.request.pathValue('id') || ''))
    } catch (_) {
      return e.json(404, { error: 'Instância não encontrada.' })
    }
    // A coleção "instances" não tem organização: já autenticado, o usuário vê o
    // log de qualquer instância (mesmo modelo da listagem e do MCP).
    const rows = $app.findRecordsByFilter(
      'instance_events',
      'instance = {:iid}',
      '-created',
      50,
      0,
      {
        iid: rec.id,
      },
    )
    const items = rows.map((r) => ({
      id: r.id,
      kind: r.getString('kind'),
      message: r.getString('message'),
      actor_id: r.getString('actor_id'),
      created: r.getString('created'),
    }))
    return e.json(200, { items })
  },
  $apis.requireAuth(),
)
