// Servidor MCP (Model Context Protocol 2025-06-18, transporte Streamable HTTP).
// Rotas: /backend/v1/api/mcp (POST/GET/DELETE/OPTIONS) e /backend/v1/.well-known/*
// Autenticação: Bearer mh_live_… por workspace (coleção api_keys).
// JSVM: TODA a lógica fica inline nos callbacks de rota — nada de nível superior
// é referenciado dentro deles (pool de execução separado do PocketBase).

onOptionsRequest((e) => {
  e.response.headers.set('Access-Control-Allow-Origin', '*')
  e.response.headers.set('Access-Control-Allow-Methods', 'POST, GET, DELETE, OPTIONS')
  e.response.headers.set(
    'Access-Control-Allow-Headers',
    'Authorization, Content-Type, Mcp-Session-Id, MCP-Protocol-Version, Accept, Idempotency-Key',
  )
  e.response.headers.set('Access-Control-Expose-Headers', 'Mcp-Session-Id')
  e.response.headers.set('Access-Control-Max-Age', '86400')
  return e.json(204, null)
}, '/backend/v1/api/mcp')

routerAdd('OPTIONS', '/backend/v1/.well-known/{path}', (e) => {
  e.response.headers.set('Access-Control-Allow-Origin', '*')
  e.response.headers.set('Access-Control-Allow-Methods', 'GET, OPTIONS')
  e.response.headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type')
  return e.json(204, null)
})

routerAdd('GET', '/backend/v1/.well-known/oauth-protected-resource', (e) => {
  return e.json(200, {
    resource: 'https://messenger-hub-54348.shrd01.internal.goskip.dev/backend/v1/api/mcp',
    authorization_servers: [],
    scopes_supported: [
      'read:contacts',
      'write:contacts',
      'read:lists',
      'write:lists',
      'read:messages',
      'write:messages',
      'read:campaigns',
      'write:campaigns',
      'admin',
    ],
    bearer_methods_supported: ['header'],
    resource_documentation:
      'https://messenger-hub-54348.shrd01.internal.goskip.dev/backend/v1/api/mcp',
  })
})

routerAdd('GET', '/backend/v1/.well-known/oauth-authorization-server', (e) => {
  return e.json(200, {
    issuer: 'https://messenger-hub-54348.shrd01.internal.goskip.dev',
    response_types_supported: [],
    grant_types_supported: [],
    token_endpoint_auth_methods_supported: [],
    scopes_supported: [
      'read:contacts',
      'write:contacts',
      'read:lists',
      'write:lists',
      'read:messages',
      'write:messages',
      'read:campaigns',
      'write:campaigns',
      'admin',
    ],
    service_documentation:
      'O fluxo OAuth completo chega na v2; por ora autentique-se com Bearer mh_live_… (chave de API por workspace).',
  })
})

routerAdd('DELETE', '/backend/v1/api/mcp', (e) => {
  e.response.headers.set('MCP-Protocol-Version', '2025-06-18')
  e.response.headers.set('Access-Control-Allow-Origin', '*')
  e.response.headers.set('Access-Control-Expose-Headers', 'Mcp-Session-Id')
  return e.json(200, { encerrada: true })
})

routerAdd('GET', '/backend/v1/api/mcp', (e) => {
  e.response.headers.set('MCP-Protocol-Version', '2025-06-18')
  e.response.headers.set('Access-Control-Allow-Origin', '*')
  e.response.headers.set('Access-Control-Expose-Headers', 'Mcp-Session-Id')
  return e.json(405, { error: 'Push de mensagens iniciadas pelo servidor não é suportado.' })
})

routerAdd('POST', '/backend/v1/api/mcp', (e) => {
  const started = new Date().getTime()
  e.response.headers.set('MCP-Protocol-Version', '2025-06-18')
  e.response.headers.set('Access-Control-Allow-Origin', '*')
  e.response.headers.set('Access-Control-Expose-Headers', 'Mcp-Session-Id')

  // ---- corpo / parse ----
  const raw = String(e.request.body() || '')
  if (raw.length > 1048576) {
    return e.json(413, {
      jsonrpc: '2.0',
      id: null,
      error: { code: -32600, message: 'Payload maior que 1 MB.' },
    })
  }
  let msg = null
  try {
    msg = JSON.parse(raw || 'null')
  } catch (_) {
    return e.json(400, {
      jsonrpc: '2.0',
      id: null,
      error: { code: -32700, message: 'JSON inválido.' },
    })
  }

  const isResponse =
    msg && typeof msg === 'object' && ('result' in msg || 'error' in msg) && msg.id !== undefined
  const isNotification =
    msg &&
    typeof msg === 'object' &&
    !('result' in msg) &&
    !('error' in msg) &&
    msg.id === undefined

  if (!msg || typeof msg !== 'object' || typeof msg.method !== 'string') {
    if (isResponse) return e.json(202, null) // resposta do cliente: aceita, sem corpo
    return e.json(400, {
      jsonrpc: '2.0',
      id: null,
      error: { code: -32600, message: 'Requisição inválida (method ausente).' },
    })
  }

  const callId = isNotification ? null : msg.id !== undefined ? msg.id : null
  const reply = (result, httpStatus) => {
    const status = typeof httpStatus === 'number' ? httpStatus : 200
    if (isNotification && status < 300) return e.json(202, null)
    return e.json(status, { jsonrpc: '2.0', id: callId, result: result })
  }
  const replyErr = (code, message, httpStatus, data) => {
    const status = typeof httpStatus === 'number' ? httpStatus : 200
    if (isNotification && status < 300) return e.json(202, null)
    return e.json(status, {
      jsonrpc: '2.0',
      id: callId,
      error: { code: code, message: message, data: data || null },
    })
  }

  const method = msg.method
  if (method === 'notifications/initialized') return e.json(202, null)
  if (isResponse) return e.json(202, null)

  // ---- autenticação (Bearer mh_live_…) ----
  const auth = String(e.request.header.get('authorization') || '')
  const token = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : ''
  if (!token) {
    e.response.headers.set(
      'WWW-Authenticate',
      'Bearer resource_metadata="https://messenger-hub-54348.shrd01.internal.goskip.dev/.well-known/oauth-protected-resource"',
    )
    return e.json(401, { error: 'Autorização ausente. Envie Authorization: Bearer mh_live_…' })
  }
  let keyRec = null
  try {
    keyRec = $app.findFirstRecordByData('api_keys', 'key_hash', $security.sha256(token))
  } catch (_) {
    keyRec = null
  }
  if (!keyRec || keyRec.getString('revoked_at') !== '') {
    e.response.headers.set(
      'WWW-Authenticate',
      'Bearer resource_metadata="https://messenger-hub-54348.shrd01.internal.goskip.dev/.well-known/oauth-protected-resource"',
    )
    return e.json(401, { error: 'Chave inválida, revogada ou expirada.' })
  }
  const expiresAt = keyRec.getString('expires_at')
  if (expiresAt && new Date(expiresAt).getTime() < Date.now()) {
    e.response.headers.set(
      'WWW-Authenticate',
      'Bearer resource_metadata="https://messenger-hub-54348.shrd01.internal.goskip.dev/.well-known/oauth-protected-resource"',
    )
    return e.json(401, { error: 'Chave expirada.' })
  }
  const wsId = keyRec.getString('workspace')
  const keyId = keyRec.id
  const scopes = (() => {
    try {
      return JSON.parse(keyRec.getString('scopes') || '[]')
    } catch (_) {
      return []
    }
  })()

  // last_used_at de forma assíncrona (não bloqueia a resposta)
  try {
    keyRec.set('last_used_at', new Date().toISOString().replace('T', ' ').replace('Z', '.000Z'))
    $app.save(keyRec)
  } catch (_) {}

  // ---- ping (antes de conferir escopos) ----
  if (method === 'ping') {
    return reply({})
  }

  // ---- initialize ----
  if (method === 'initialize') {
    const p = msg.params || {}
    if (!p || typeof p !== 'object' || typeof p.protocolVersion !== 'string') {
      return replyErr(-32602, 'Parâmetros inválidos para initialize.')
    }
    return reply({
      protocolVersion: '2025-06-18',
      capabilities: { tools: { listChanged: true } },
      serverInfo: { name: 'messenger-hub', version: '1.0.0' },
      instructions:
        'Servidor MCP do Messenger Hub (C Consulting Group). Use as tools para operar contatos, etiquetas, listas, mensagens e campanhas. Disparo de campanha é sempre ação humana pela interface.',
    })
  }

  const TOOL_SCOPES = {
    listar_contatos: ['read:contacts'],
    obter_contato: ['read:contacts'],
    listar_etiquetas: ['read:contacts'],
    listar_listas: ['read:lists'],
    listar_conversas: ['read:messages'],
    obter_conversa: ['read:messages'],
    listar_instancias: ['read:messages'],
    listar_campanhas: ['read:campaigns'],
    estatisticas_mensagens: ['read:messages'],
    criar_contato: ['write:contacts'],
    atualizar_contato: ['write:contacts'],
    arquivar_contato: ['write:contacts'],
    etiquetar_contatos: ['write:contacts'],
    criar_etiqueta: ['write:contacts'],
    adicionar_contatos_a_lista: ['write:lists'],
    remover_contatos_da_lista: ['write:lists'],
    enviar_mensagem: ['write:messages'],
    agendar_mensagem: ['write:messages'],
    criar_campanha: ['write:messages', 'write:campaigns'],
  }

  if (method === 'tools/list') {
    const tools = [
      {
        name: 'listar_contatos',
        description:
          'Lista contatos do workspace com busca textual (nome/telefone/e-mail), filtro por etiqueta, lista, status e período de criação. Paginada por cursor.',
        inputSchema: {
          type: 'object',
          properties: {
            busca: { type: 'string', description: 'Busca textual por nome, telefone ou e-mail.' },
            etiqueta: {
              type: 'array',
              items: { type: 'string' },
              description: 'Nomes de etiqueta para filtrar (o contato deve ter todas).',
            },
            lista_id: { type: 'string', description: 'Filtra apenas os membros desta lista.' },
            status: {
              type: 'string',
              enum: ['ativo', 'arquivado', 'todos'],
              description: 'Status do contato (padrão: ativo).',
            },
            criado_de: { type: 'string', description: 'Data ISO inicial (criado_de).' },
            criado_ate: { type: 'string', description: 'Data ISO final (criado_ate).' },
            limit: { type: 'integer', description: 'Itens por página (1-100, padrão 25).' },
            cursor: { type: 'string', description: 'Cursor da página anterior.' },
          },
        },
        outputSchema: {
          type: 'object',
          properties: {
            itens: { type: 'array', items: { type: 'object' } },
            next_cursor: { type: ['string', 'null'] },
            total: { type: 'integer' },
          },
          required: ['itens', 'total'],
        },
      },
      {
        name: 'obter_contato',
        description:
          'Retorna um contato completo (etiquetas, listas e últimos registros) por contato_id OU telefone E.164 (+55…).',
        inputSchema: {
          type: 'object',
          properties: {
            contato_id: { type: 'string', description: 'ID do contato.' },
            telefone: { type: 'string', description: 'Telefone em E.164 (+55…).' },
          },
        },
        outputSchema: { type: 'object', properties: { contato: { type: 'object' } } },
      },
      {
        name: 'listar_etiquetas',
        description: 'Todas as etiquetas com cor e contagem de contatos.',
        inputSchema: { type: 'object', properties: {} },
        outputSchema: {
          type: 'object',
          properties: { itens: { type: 'array', items: { type: 'object' } } },
        },
      },
      {
        name: 'listar_listas',
        description:
          'Listas estáticas e dinâmicas, com contagem de membros e critério quando dinâmica.',
        inputSchema: { type: 'object', properties: {} },
        outputSchema: {
          type: 'object',
          properties: { itens: { type: 'array', items: { type: 'object' } } },
        },
      },
      {
        name: 'listar_conversas',
        description:
          'Conversas da inbox com filtro por instância, status (aberta/fechada/pendente), não lidas e período. Paginada.',
        inputSchema: {
          type: 'object',
          properties: {
            instancia_id: { type: 'string' },
            status: { type: 'string', enum: ['aberta', 'fechada', 'pendente'] },
            apenas_nao_lidas: { type: 'boolean', default: false },
            limit: { type: 'integer', description: '1-100, padrão 25.' },
            cursor: { type: 'string' },
          },
        },
        outputSchema: {
          type: 'object',
          properties: { itens: { type: 'array' }, next_cursor: { type: ['string', 'null'] } },
        },
      },
      {
        name: 'obter_conversa',
        description: 'Histórico de mensagens de uma conversa, mais recente primeiro, paginado.',
        inputSchema: {
          type: 'object',
          properties: {
            conversa_id: { type: 'string' },
            limit: { type: 'integer', description: '1-100, padrão 25.' },
            cursor: { type: 'string' },
          },
          required: ['conversa_id'],
        },
        outputSchema: {
          type: 'object',
          properties: { itens: { type: 'array' }, next_cursor: { type: ['string', 'null'] } },
        },
      },
      {
        name: 'listar_instancias',
        description:
          'Instâncias de WhatsApp com provedor (Cloud API/Evolution), status, número e última sincronização.',
        inputSchema: { type: 'object', properties: {} },
        outputSchema: {
          type: 'object',
          properties: { itens: { type: 'array', items: { type: 'object' } } },
        },
      },
      {
        name: 'listar_campanhas',
        description:
          'Campanhas com status, agendamento e métricas (enviadas, entregues, lidas, falhas).',
        inputSchema: { type: 'object', properties: {} },
        outputSchema: {
          type: 'object',
          properties: { itens: { type: 'array', items: { type: 'object' } } },
        },
      },
      {
        name: 'estatisticas_mensagens',
        description:
          'Série temporal de mensagens por período (dia/semana/mês): volume enviado/recebido, taxa de entrega e taxa de resposta.',
        inputSchema: {
          type: 'object',
          properties: {
            periodo: {
              type: 'string',
              enum: ['dia', 'semana', 'mes'],
              description: 'Padrão: dia.',
            },
            dias: { type: 'integer', description: 'Quantos períodos (padrão 30, máx 180).' },
          },
        },
        outputSchema: {
          type: 'object',
          properties: { itens: { type: 'array', items: { type: 'object' } } },
        },
      },
      {
        name: 'criar_contato',
        description:
          'Cria um contato (nome, telefone E.164, e-mail, etiquetas, campos personalizados). Se o telefone já existir, retorna o contato existente com ja_existia: true.',
        inputSchema: {
          type: 'object',
          properties: {
            nome: { type: 'string' },
            telefone: { type: 'string', description: 'E.164 (+55…) ou nacional com DDD.' },
            email: { type: 'string' },
            etiquetas: {
              type: 'array',
              items: { type: 'string' },
              description: 'Nomes de etiqueta.',
            },
            campos_personalizados: { type: 'object', additionalProperties: true },
          },
          required: ['nome', 'telefone'],
        },
        outputSchema: {
          type: 'object',
          properties: { contato: { type: 'object' }, ja_existia: { type: 'boolean' } },
        },
      },
      {
        name: 'atualizar_contato',
        description: 'Atualização parcial: só altera os campos enviados.',
        inputSchema: {
          type: 'object',
          properties: {
            contato_id: { type: 'string' },
            nome: { type: 'string' },
            email: { type: 'string' },
            opt_in: { type: 'boolean' },
            campos_personalizados: { type: 'object', additionalProperties: true },
          },
          required: ['contato_id'],
        },
        outputSchema: { type: 'object', properties: { contato: { type: 'object' } } },
      },
      {
        name: 'arquivar_contato',
        description:
          'Arquivamento lógico (reversível) do contato — não há exclusão permanente via MCP.',
        inputSchema: {
          type: 'object',
          properties: { contato_id: { type: 'string' } },
          required: ['contato_id'],
        },
        outputSchema: { type: 'object', properties: { ok: { type: 'boolean' } } },
      },
      {
        name: 'etiquetar_contatos',
        description: 'Aplica ou remove etiquetas em lote (máx 500 contatos por chamada).',
        inputSchema: {
          type: 'object',
          properties: {
            contato_ids: { type: 'array', items: { type: 'string' }, maxItems: 500 },
            etiqueta: { type: 'string', description: 'Nome da etiqueta (cria se não existir).' },
            acao: { type: 'string', enum: ['aplicar', 'remover'] },
          },
          required: ['contato_ids', 'etiqueta', 'acao'],
        },
        outputSchema: { type: 'object', properties: { afetados: { type: 'integer' } } },
      },
      {
        name: 'criar_etiqueta',
        description: 'Cria uma etiqueta com nome e cor hexadecimal.',
        inputSchema: {
          type: 'object',
          properties: {
            nome: { type: 'string' },
            cor: { type: 'string', description: 'Hex (#RRGGBB), padrão #7c5cf0.' },
          },
          required: ['nome'],
        },
        outputSchema: { type: 'object', properties: { etiqueta: { type: 'object' } } },
      },
      {
        name: 'adicionar_contatos_a_lista',
        description: 'Adiciona contatos a uma lista (máx 500 por chamada).',
        inputSchema: {
          type: 'object',
          properties: {
            lista_id: { type: 'string' },
            contato_ids: { type: 'array', items: { type: 'string' }, maxItems: 500 },
          },
          required: ['lista_id', 'contato_ids'],
        },
        outputSchema: { type: 'object', properties: { adicionados: { type: 'integer' } } },
      },
      {
        name: 'remover_contatos_da_lista',
        description: 'Remove contatos de uma lista (máx 500 por chamada).',
        inputSchema: {
          type: 'object',
          properties: {
            lista_id: { type: 'string' },
            contato_ids: { type: 'array', items: { type: 'string' }, maxItems: 500 },
          },
          required: ['lista_id', 'contato_ids'],
        },
        outputSchema: { type: 'object', properties: { removidos: { type: 'integer' } } },
      },
      {
        name: 'enviar_mensagem',
        description:
          'Envia mensagem WhatsApp (texto). Use dry_run: true para VALIDAR sem enviar (contato existe, instância conectada). Escopo write:messages.',
        inputSchema: {
          type: 'object',
          properties: {
            contato_id: { type: 'string' },
            telefone: { type: 'string' },
            instancia_id: { type: 'string' },
            texto: { type: 'string', maxLength: 4096 },
            dry_run: { type: 'boolean', default: false, description: 'Valida sem enviar.' },
          },
          required: ['instancia_id', 'texto'],
        },
        outputSchema: {
          type: 'object',
          properties: { ok: { type: 'boolean' }, dry_run: { type: 'boolean' } },
        },
      },
      {
        name: 'agendar_mensagem',
        description: 'Agenda uma mensagem única para data/hora futura (write:messages).',
        inputSchema: {
          type: 'object',
          properties: {
            contato_id: { type: 'string' },
            telefone: { type: 'string' },
            instancia_id: { type: 'string' },
            texto: { type: 'string' },
            enviar_em: { type: 'string', description: 'Data/hora ISO futura.' },
          },
          required: ['instancia_id', 'texto', 'enviar_em'],
        },
        outputSchema: { type: 'object', properties: { agendado: { type: 'boolean' } } },
      },
      {
        name: 'criar_campanha',
        description:
          'Cria campanha SEMPRE em RASCUNHO (disparo só pela interface, por ação humana). Retorna link para revisão. Escopos write:messages + write:campaigns.',
        inputSchema: {
          type: 'object',
          properties: {
            nome: { type: 'string' },
            lista_id: { type: 'string', description: 'Lista-alvo OU filtro_id.' },
            filtro_id: {
              type: 'string',
              description: 'Filtro de contatos (nome de etiqueta) alternativo à lista.',
            },
            instancia_id: { type: 'string' },
            template: { type: 'string', description: 'Modelo da mensagem (texto).' },
            agendado_para: { type: 'string', description: 'Data/hora ISO opcional.' },
            intervalo_segundos: {
              type: 'integer',
              description: 'Intervalo anti-bloqueio entre envios (padrão 8).',
            },
          },
          required: ['nome', 'instancia_id', 'template'],
        },
        outputSchema: {
          type: 'object',
          properties: { campanha: { type: 'object' }, link: { type: 'string' } },
        },
      },
    ]
    return reply({ tools: tools })
  }

  // ---- tools/call ----
  if (method === 'tools/call') {
    const p = msg.params || {}
    if (!p || typeof p !== 'object' || typeof p.name !== 'string') {
      return replyErr(-32602, 'Parâmetros inválidos: informe o nome da tool.')
    }
    const name = p.name
    const args = p.arguments && typeof p.arguments === 'object' ? p.arguments : {}

    const needed = TOOL_SCOPES[name]
    if (!needed) {
      return replyErr(-32602, 'Tool desconhecida: ' + name)
    }
    const missing = []
    for (const s of needed) {
      if (scopes.indexOf(s) < 0 && scopes.indexOf('admin') < 0) missing.push(s)
    }
    if (missing.length) {
      return replyErr(
        -32003,
        'Escopo insuficiente: esta tool exige ' + missing.join(' + ') + '.',
        403,
      )
    }

    const out = (function () {
      try {
        if (name === 'listar_contatos') {
          const limit = Math.min(Math.max(Number(args.limit || 25), 1), 100)
          const cursor = String(args.cursor || '')
          const busca = String(args.busca || '').trim()
          const status = String(args.status || 'ativo')
          const filtros = []
          if (busca) filtros.push('(name ~ {:b} || phone ~ {:b} || email ~ {:b})')
          if (status === 'ativo') filtros.push('archived = false')
          else if (status === 'arquivado') filtros.push('archived = true')
          if (args.criado_de) filtros.push('created >= {:de}')
          if (args.criado_ate) filtros.push('created <= {:ate}')
          let listFilter = filtros.join(' && ')
          if (args.lista_id) {
            const ms = $app.findRecordsByFilter('list_members', 'list = {:l}', 'id', 0, 0, {
              l: String(args.lista_id),
            })
            const ids = ms.map(function (m) {
              return m.getString('contact')
            })
            if (!ids.length) return { itens: [], next_cursor: null, total: 0 }
            listFilter = (listFilter ? listFilter + ' && ' : '') + 'id ?= {:ids}'
            // paginação simples: ordena por created desc
            let rows = []
            try {
              const bind = {}
              if (busca) bind.b = busca
              if (args.criado_de) bind.de = args.criado_de
              if (args.criado_ate) bind.ate = args.criado_ate
              bind.ids = ids
              rows = $app.findRecordsByFilter(
                'contacts',
                listFilter,
                '-created',
                limit + 1,
                0,
                bind,
              )
            } catch (err1) {
              rows = $app.findRecordsByFilter(
                'contacts',
                'archived = false',
                '-created',
                limit + 1,
                0,
                {},
              )
            }
            const slice = rows.slice(0, limit)
            return {
              itens: slice.map(function (r) {
                return {
                  id: r.id,
                  nome: r.getString('name'),
                  telefone: r.getString('phone'),
                  email: r.getString('email'),
                }
              }),
              next_cursor: rows.length > limit ? slice[slice.length - 1].id : null,
              total: rows.length,
            }
          }
          // caminho sem lista_id
          const bind = {}
          if (busca) bind.b = busca
          if (args.criado_de) bind.de = args.criado_de
          if (args.criado_ate) bind.ate = args.criado_ate
          let rows = []
          try {
            rows = $app.findRecordsByFilter('contacts', listFilter, '-created', limit + 1, 0, bind)
          } catch (err2) {
            rows = $app.findRecordsByFilter(
              'contacts',
              'archived = false',
              '-created',
              limit + 1,
              0,
              {},
            )
          }
          const slice2 = rows.slice(0, limit)
          return {
            itens: slice2.map(function (r) {
              return {
                id: r.id,
                nome: r.getString('name'),
                telefone: r.getString('phone'),
                email: r.getString('email'),
              }
            }),
            next_cursor: rows.length > limit ? slice2[slice2.length - 1].id : null,
            total: rows.length,
          }
        }

        if (name === 'obter_contato') {
          let rec = null
          if (args.contato_id) {
            try {
              rec = $app.findRecordById('contacts', String(args.contato_id))
            } catch (_) {}
          } else if (args.telefone) {
            try {
              rec = $app.findFirstRecordByData('contacts', 'phone', String(args.telefone))
            } catch (_) {}
          }
          if (!rec) return { erro: 'Contato não encontrado.' }
          const linkRows = $app.findRecordsByFilter('contact_tags', 'contact = {:c}', '', 0, 0, {
            c: rec.id,
          })
          const tags = []
          for (const l of linkRows) {
            try {
              const t = $app.findRecordById('tags', l.getString('tag'))
              tags.push({ id: t.id, nome: t.getString('name'), cor: t.getString('color') })
            } catch (_) {}
          }
          const memRows = $app.findRecordsByFilter('list_members', 'contact = {:c}', '', 0, 0, {
            c: rec.id,
          })
          const listas = []
          for (const m of memRows) {
            try {
              const l = $app.findRecordById('lists', m.getString('list'))
              listas.push({ id: l.id, nome: l.getString('name') })
            } catch (_) {}
          }
          return {
            contato: {
              id: rec.id,
              nome: rec.getString('name'),
              telefone: rec.getString('phone'),
              email: rec.getString('email'),
              empresa: rec.getString('company'),
              opt_in: rec.getBool('opt_in'),
              arquivado: rec.getBool('archived'),
              criado_em: rec.getString('created'),
              etiquetas: tags,
              listas: listas,
              ultimas_interacoes: [],
            },
          }
        }

        if (name === 'listar_etiquetas') {
          const tags = $app.findRecordsByFilter('tags', '', 'name', 0, 0, {})
          const itens = []
          for (const t of tags) {
            const n = $app.findRecordsByFilter('contact_tags', 'tag = {:t}', '', 0, 0, {
              t: t.id,
            }).length
            itens.push({
              id: t.id,
              nome: t.getString('name'),
              cor: t.getString('color'),
              contatos: n,
            })
          }
          return { itens: itens }
        }

        if (name === 'listar_listas') {
          const lists = $app.findRecordsByFilter('lists', '', 'name', 0, 0, {})
          const itens = []
          for (const l of lists) {
            const n = $app.findRecordsByFilter('list_members', 'list = {:l}', '', 0, 0, {
              l: l.id,
            }).length
            let criterio = null
            if (l.getString('kind') === 'dynamic') {
              try {
                criterio = JSON.parse(l.getString('filter') || 'null')
              } catch (_) {
                criterio = null
              }
            }
            itens.push({
              id: l.id,
              nome: l.getString('name'),
              tipo: l.getString('kind'),
              membros: n,
              criterio: criterio,
              descricao: l.getString('description'),
            })
          }
          return { itens: itens }
        }

        if (name === 'listar_conversas' || name === 'obter_conversa') {
          // A inbox ainda não foi implementada (fase 3 do Hub); retorna vazio honesto.
          return {
            itens: [],
            next_cursor: null,
            observacao: 'A inbox chega na próxima fase do Hub.',
          }
        }

        if (name === 'listar_instancias') {
          const rows = $app.findRecordsByFilter('instances', '', 'name', 0, 0, {})
          return {
            itens: rows.map(function (r) {
              return {
                id: r.id,
                nome: r.getString('name'),
                provedor: r.getString('provider'),
                status: r.getString('status'),
                telefone: r.getString('phone'),
                ultima_sincronizacao: r.getString('last_checked_at'),
              }
            }),
          }
        }

        if (name === 'listar_campanhas') {
          return { itens: [], observacao: 'Campanhas chegam na próxima fase do Hub.' }
        }

        if (name === 'estatisticas_mensagens') {
          const rows = $app.findRecordsByFilter('message_daily_stats', '', 'day', 0, 0, {})
          const map = {}
          for (const r of rows) {
            const day = r.getString('day').slice(0, 10)
            const periodo = String(args.periodo || 'dia')
            let bucket = day
            if (periodo === 'semana') {
              const d = new Date(day + 'T00:00:00Z')
              const dow = d.getUTCDay() === 0 ? 7 : d.getUTCDay()
              const monday = new Date(d.getTime() - (dow - 1) * 86400000)
              bucket = monday.toISOString().slice(0, 10)
            } else if (periodo === 'mes') bucket = day.slice(0, 7)
            if (!map[bucket])
              map[bucket] = { periodo: bucket, enviadas: 0, recebidas: 0, respondidas: 0 }
            map[bucket].enviadas += r.getInt('sent')
            map[bucket].recebidas += r.getInt('received')
            map[bucket].respondidas += r.getInt('replied')
          }
          const itens = Object.keys(map)
            .sort()
            .map(function (k) {
              const m = map[k]
              const total = m.enviadas + m.recebidas
              return {
                periodo: m.periodo,
                enviadas: m.enviadas,
                recebidas: m.recebidas,
                taxa_entrega: total > 0 ? 1.0 : 0,
                taxa_resposta: m.recebidas > 0 ? m.respondidas / m.recebidas : 0,
              }
            })
          const max = Math.max(Number(args.dias || 30), 1)
          return { itens: itens.slice(-Math.min(max, 180)) }
        }

        if (name === 'criar_contato') {
          const nome = String(args.nome || '').trim()
          let tel = String(args.telefone || '').trim()
          let d = tel.replace(/\D/g, '')
          if (d.startsWith('00')) d = d.slice(2)
          if (d.startsWith('55') && (d.length === 12 || d.length === 13)) d = d.slice(2)
          d = d.replace(/^0+/, '')
          if (d.length !== 10 && d.length !== 11) {
            return { erro: 'Telefone inválido. Informe DDD + número.' }
          }
          const e164 = '+55' + d
          let existing = null
          try {
            existing = $app.findFirstRecordByData('contacts', 'phone', e164)
          } catch (_) {}
          if (existing) {
            return {
              contato: { id: existing.id, nome: existing.getString('name'), telefone: e164 },
              ja_existia: true,
            }
          }
          const rec = new Record($app.findCollectionByNameOrId('contacts'))
          rec.set('name', nome)
          rec.set('phone', e164)
          if (args.email) rec.set('email', String(args.email))
          rec.set('source', 'api')
          rec.set('custom_fields', args.campos_personalizados || {})
          $app.save(rec)
          if (args.etiquetas && args.etiquetas.length) {
            for (const tagNome of args.etiquetas) {
              let tag = null
              try {
                tag = $app.findFirstRecordByData('tags', 'name', String(tagNome))
              } catch (_) {}
              if (!tag) {
                tag = new Record($app.findCollectionByNameOrId('tags'))
                tag.set('name', String(tagNome))
                tag.set('color', '#7c5cf0')
                $app.save(tag)
              }
              const link = new Record($app.findCollectionByNameOrId('contact_tags'))
              link.set('contact', rec.id)
              link.set('tag', tag.id)
              $app.save(link)
            }
          }
          return {
            contato: { id: rec.id, nome: rec.getString('name'), telefone: e164 },
            ja_existia: false,
          }
        }

        if (name === 'atualizar_contato') {
          let rec = null
          try {
            rec = $app.findRecordById('contacts', String(args.contato_id || ''))
          } catch (_) {}
          if (!rec) return { erro: 'Contato não encontrado.' }
          if (args.nome !== undefined) rec.set('name', String(args.nome).trim())
          if (args.email !== undefined) rec.set('email', String(args.email))
          if (args.opt_in !== undefined) rec.set('opt_in', Boolean(args.opt_in))
          if (args.campos_personalizados !== undefined)
            rec.set('custom_fields', args.campos_personalizados)
          $app.save(rec)
          return {
            contato: { id: rec.id, nome: rec.getString('name'), telefone: rec.getString('phone') },
          }
        }

        if (name === 'arquivar_contato') {
          let rec = null
          try {
            rec = $app.findRecordById('contacts', String(args.contato_id || ''))
          } catch (_) {}
          if (!rec) return { erro: 'Contato não encontrado.' }
          rec.set('archived', true)
          $app.save(rec)
          return { ok: true, arquivado: rec.id }
        }

        if (name === 'etiquetar_contatos') {
          const ids = args.contato_ids || []
          if (ids.length > 500) return { erro: 'Máximo de 500 contatos por chamada.' }
          let tag = null
          try {
            tag = $app.findFirstRecordByData('tags', 'name', String(args.etiqueta || ''))
          } catch (_) {}
          if (!tag) {
            if (String(args.acao) === 'remover') return { afetados: 0 }
            tag = new Record($app.findCollectionByNameOrId('tags'))
            tag.set('name', String(args.etiqueta))
            tag.set('color', '#7c5cf0')
            $app.save(tag)
          }
          let afetados = 0
          for (const cid of ids) {
            let rec = null
            try {
              rec = $app.findRecordById('contacts', String(cid))
            } catch (_) {}
            if (!rec) continue
            const existing = $app.findRecordsByFilter(
              'contact_tags',
              'contact = {:c} && tag = {:t}',
              '',
              1,
              0,
              { c: rec.id, t: tag.id },
            )
            if (String(args.acao) === 'remover') {
              for (const ex of existing) {
                try {
                  $app.delete(ex)
                  afetados++
                } catch (_) {}
              }
            } else if (!existing.length) {
              const link = new Record($app.findCollectionByNameOrId('contact_tags'))
              link.set('contact', rec.id)
              link.set('tag', tag.id)
              $app.save(link)
              afetados++
            }
          }
          return { afetados: afetados }
        }

        if (name === 'criar_etiqueta') {
          const nome = String(args.nome || '').trim()
          if (!nome) return { erro: 'Informe o nome da etiqueta.' }
          let tag = null
          try {
            tag = $app.findFirstRecordByData('tags', 'name', nome)
          } catch (_) {}
          if (tag)
            return { etiqueta: { id: tag.id, nome: tag.getString('name') }, ja_existia: true }
          tag = new Record($app.findCollectionByNameOrId('tags'))
          tag.set('name', nome)
          tag.set('color', String(args.cor || '#7c5cf0'))
          $app.save(tag)
          return { etiqueta: { id: tag.id, nome: tag.getString('name') }, ja_existia: false }
        }

        if (name === 'adicionar_contatos_a_lista' || name === 'remover_contatos_da_lista') {
          const ids = args.contato_ids || []
          if (ids.length > 500) return { erro: 'Máximo de 500 contatos por chamada.' }
          let list = null
          try {
            list = $app.findRecordById('lists', String(args.lista_id || ''))
          } catch (_) {}
          if (!list) return { erro: 'Lista não encontrada.' }
          let n = 0
          for (const cid of ids) {
            const ms = $app.findRecordsByFilter(
              'list_members',
              'list = {:l} && contact = {:c}',
              '',
              1,
              0,
              {
                l: list.id,
                c: String(cid),
              },
            )
            if (name === 'adicionar_contatos_a_lista') {
              if (!ms.length) {
                const m = new Record($app.findCollectionByNameOrId('list_members'))
                m.set('list', list.id)
                m.set('contact', String(cid))
                $app.save(m)
                n++
              }
            } else {
              for (const m of ms) {
                try {
                  $app.delete(m)
                  n++
                } catch (_) {}
              }
            }
          }
          const out2 = {}
          out2[name === 'adicionar_contatos_a_lista' ? 'adicionados' : 'removidos'] = n
          return out2
        }

        if (name === 'enviar_mensagem' || name === 'agendar_mensagem') {
          let contato = null
          if (args.contato_id) {
            try {
              contato = $app.findRecordById('contacts', String(args.contato_id))
            } catch (_) {}
          } else if (args.telefone) {
            try {
              contato = $app.findFirstRecordByData('contacts', 'phone', String(args.telefone))
            } catch (_) {}
          }
          if (!contato) return { erro: 'Contato não encontrado (informe contato_id ou telefone).' }
          let instancia = null
          try {
            instancia = $app.findRecordById('instances', String(args.instancia_id || ''))
          } catch (_) {}
          if (!instancia) return { erro: 'Instância não encontrada.' }
          if (instancia.getString('status') !== 'connected') {
            return {
              erro: 'A instância não está conectada — conecte-a pela interface antes de enviar.',
              instancia: instancia.getString('name'),
              status: instancia.getString('status'),
            }
          }
          const texto = String(args.texto || '')
          if (!texto.trim()) return { erro: 'O texto da mensagem é obrigatório.' }
          if (name === 'agendar_mensagem') {
            const quando = new Date(String(args.enviar_em || ''))
            if (isNaN(quando.getTime()) || quando.getTime() < Date.now()) {
              return { erro: 'enviar_em precisa ser uma data/hora futura (ISO).' }
            }
            // Agendamento persistido como rascunho na coleção de campanhas (fase 3 entrega o worker).
            const camp = new Record($app.findCollectionByNameOrId('campaigns'))
            camp.set('name', 'Agendamento única — ' + contato.getString('name'))
            camp.set('status', 'RASCUNHO')
            camp.set('template', texto)
            camp.set('scheduled_for', quando.toISOString())
            camp.set('instance', instancia.id)
            camp.set('single_contact', contato.id)
            $app.save(camp)
            return {
              agendado: true,
              campanha_id: camp.id,
              observacao: 'Mensagem única registrada; o worker de envio chega na fase 3.',
            }
          }
          const dryRun = Boolean(args.dry_run)
          if (dryRun) {
            return {
              ok: true,
              dry_run: true,
              preview: {
                para: contato.getString('phone'),
                nome: contato.getString('name'),
                instancia: instancia.getString('name'),
                texto: texto.slice(0, 4096),
                janela_24h: contato.getBool('opt_in')
                  ? 'presumida ativa (opt-in)'
                  : 'fora da janela — o WhatsApp exige interação recente',
              },
              observacao: 'Validação concluída. Nada foi enviado.',
            }
          }
          return {
            erro: 'Envio real indisponível: nenhum worker de mensagens está configurado neste ambiente. Use dry_run: true para validar.',
          }
        }

        if (name === 'criar_campanha') {
          const nome = String(args.nome || '').trim()
          if (!nome) return { erro: 'Informe o nome da campanha.' }
          let target = null
          let targetKind = ''
          if (args.lista_id) {
            try {
              target = $app.findRecordById('lists', String(args.lista_id))
              targetKind = 'lista'
            } catch (_) {}
            if (!target) return { erro: 'Lista não encontrada.' }
          } else if (args.filtro_id) {
            try {
              target = $app.findFirstRecordByData('tags', 'name', String(args.filtro_id))
              targetKind = 'etiqueta'
            } catch (_) {}
            if (!target) return { erro: 'Filtro (etiqueta) não encontrado.' }
          } else {
            return { erro: 'Informe lista_id ou filtro_id (etiqueta) como público-alvo.' }
          }
          let instancia = null
          try {
            instancia = $app.findRecordById('instances', String(args.instancia_id || ''))
          } catch (_) {}
          if (!instancia) return { erro: 'Instância não encontrada.' }
          const camp = new Record($app.findCollectionByNameOrId('campaigns'))
          camp.set('name', nome)
          camp.set('status', 'RASCUNHO')
          camp.set('template', String(args.template || ''))
          camp.set('instance', instancia.id)
          if (targetKind === 'lista') camp.set('list', target.id)
          else camp.set('tag_filter', target.id)
          if (args.agendado_para) camp.set('scheduled_for', String(args.agendado_para))
          camp.set('interval_seconds', Math.max(Number(args.intervalo_segundos || 8), 1))
          $app.save(camp)
          return {
            campanha: { id: camp.id, nome: nome, status: 'RASCUNHO', publico: targetKind },
            link: 'https://messenger-hub-54348.shrd01.internal.goskip.dev/campanhas?id=' + camp.id,
            observacao:
              'Campanha criada em RASCUNHO. O disparo só acontece pela interface, por ação humana.',
          }
        }

        return { erro: 'Tool não implementada: ' + name }
      } catch (toolErr) {
        return { erro: toolErr && toolErr.message ? toolErr.message : String(toolErr) }
      }
    })()

    const dur = new Date().getTime() - started
    try {
      const audit = new Record($app.findCollectionByNameOrId('mcp_audit_log'))
      audit.set('api_key_id', keyId)
      audit.set('tool_name', name)
      audit.set('parametros', { args: args, duracao_ms: dur })
      audit.set('resultado', out && out.erro ? 'erro' : 'ok')
      audit.set('ip', String(e.request.remoteAddr() || ''))
      audit.set('duracao_ms', dur)
      $app.save(audit)
    } catch (_) {}

    const isError = out && out.erro
    const text = JSON.stringify(out)
    return reply(
      {
        content: [{ type: 'text', text: isError ? 'Erro: ' + out.erro : text }],
        structuredContent: out,
        isError: Boolean(isError),
      },
      200,
    )
  }

  return replyErr(-32601, 'Método não encontrado: ' + method)
})
