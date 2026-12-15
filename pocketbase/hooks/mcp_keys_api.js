// Endpoints REST de gestão de chaves de API + log de uso (usados pela aba do app).
// Autenticação: sessão PocketBase (o app React), com checagem de papel Admin/owner.
// A chave completa é gerada, retornada UMA ÚNICA VEZ aqui e guardada só como SHA-256.

routerAdd(
  'GET',
  '/backend/v1/hub/api-keys',
  (e) => {
    if (!e.auth || e.auth.collection().name !== 'users')
      return e.json(403, { error: 'Acesso negado.' })
    const rows = $app.findRecordsByFilter('api_keys', 'id != ""', '-created', 200, 0, {})
    const items = []
    for (const r of rows) {
      let workspaceName = ''
      try {
        workspaceName = $app
          .findRecordById('hub_organizations', r.getString('workspace'))
          .getString('name')
      } catch (_) {}
      items.push({
        id: r.id,
        name: r.getString('name'),
        key_prefix: r.getString('key_prefix'),
        scopes: r.get('scopes'),
        workspace_id: r.getString('workspace'),
        workspace_name: workspaceName,
        created: r.getString('created'),
        last_used_at: r.getString('last_used_at') || null,
        expires_at: r.getString('expires_at') || null,
        revoked_at: r.getString('revoked_at') || null,
      })
    }
    return e.json(200, { items })
  },
  $apis.requireAuth(),
)

routerAdd(
  'POST',
  '/backend/v1/hub/api-keys',
  (e) => {
    if (!e.auth || e.auth.collection().name !== 'users')
      return e.json(403, { error: 'Acesso negado.' })
    const info = e.requestInfo()
    const name = String(info.body.name || '').trim()
    const scopes = Array.isArray(info.body.scopes) ? info.body.scopes.map(String) : []
    const expiresInDays = Number(info.body.expires_in_days || 0)
    const workspaceId = String(info.body.workspace_id || '')
    if (!name || name.length > 120) return e.json(400, { error: 'Informe um nome para a chave.' })
    if (!scopes.length) return e.json(400, { error: 'Selecione ao menos um escopo.' })
    const VALID = [
      'read:contacts',
      'read:lists',
      'read:messages',
      'read:campaigns',
      'write:contacts',
      'write:lists',
      'write:messages',
      'write:campaigns',
      'admin',
    ]
    if (scopes.some((s) => !VALID.includes(s)))
      return e.json(400, { error: 'Escopo inválido informado.' })

    let workspace = null
    try {
      workspace = $app.findRecordById('hub_organizations', workspaceId)
    } catch (_) {}
    if (!workspace) return e.json(400, { error: 'Workspace inválido.' })
    const memberships = $app.findRecordsByFilter(
      'hub_memberships',
      'organization = {:org} && user = {:uid}',
      '',
      1,
      0,
      { org: workspace.id, uid: e.auth.id },
    )
    if (!memberships.length || !['owner', 'admin'].includes(memberships[0].getString('role')))
      return e.json(403, { error: 'Acesso negado.' })

    const raw =
      'mh_live_' +
      $security.randomStringWithAlphabet(
        43,
        'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_',
      )
    const rec = new Record($app.findCollectionByNameOrId('api_keys'))
    rec.set('workspace', workspace.id)
    rec.set('name', name)
    rec.set('key_prefix', raw.slice(0, 12))
    rec.set('key_hash', $security.sha256(raw))
    rec.set('scopes', scopes)
    rec.set('created_by', e.auth.id)
    if (expiresInDays > 0 && expiresInDays <= 365)
      rec.set(
        'expires_at',
        new Date(Date.now() + expiresInDays * 86400000)
          .toISOString()
          .replace('T', ' ')
          .slice(0, 19) + '.000Z',
      )
    $app.save(rec)
    return e.json(200, { key: raw, prefix: rec.getString('key_prefix'), id: rec.id })
  },
  $apis.requireAuth(),
)

routerAdd(
  'PATCH',
  '/backend/v1/hub/api-keys/{id}',
  (e) => {
    if (!e.auth || e.auth.collection().name !== 'users')
      return e.json(403, { error: 'Acesso negado.' })
    const rec = $app.findRecordById('api_keys', String(e.request.pathValue('id') || ''))
    const memberships = $app.findRecordsByFilter(
      'hub_memberships',
      'organization = {:org} && user = {:uid}',
      '',
      1,
      0,
      { org: rec.getString('workspace'), uid: e.auth.id },
    )
    if (!memberships.length || !['owner', 'admin'].includes(memberships[0].getString('role')))
      return e.json(403, { error: 'Acesso negado.' })
    if (rec.getString('revoked_at'))
      return e.json(400, { error: 'Chave revogada não pode ser editada.' })

    const info = e.requestInfo()
    const name = String(info.body.name || '').trim()
    const scopes = Array.isArray(info.body.scopes) ? info.body.scopes.map(String) : []
    const expiresAt = String(info.body.expires_at || '').trim()
    if (!name || name.length > 120) return e.json(400, { error: 'Informe um nome para a chave.' })
    if (!scopes.length) return e.json(400, { error: 'Selecione ao menos um escopo.' })
    const VALID = [
      'read:contacts',
      'read:lists',
      'read:messages',
      'read:campaigns',
      'write:contacts',
      'write:lists',
      'write:messages',
      'write:campaigns',
      'admin',
    ]
    if (scopes.some((s) => !VALID.includes(s)))
      return e.json(400, { error: 'Escopo inválido informado.' })

    rec.set('name', name)
    rec.set('scopes', scopes)
    if (expiresAt) {
      const parsed = new Date(expiresAt + 'T23:59:59Z')
      if (isNaN(parsed.getTime())) return e.json(400, { error: 'Data de validade inválida.' })
      rec.set('expires_at', parsed.toISOString().replace('T', ' ').slice(0, 19) + '.000Z')
    } else {
      rec.set('expires_at', '')
    }
    $app.save(rec)
    return e.json(200, { ok: true })
  },
  $apis.requireAuth(),
)

routerAdd(
  'POST',
  '/backend/v1/hub/api-keys/{id}/revoke',
  (e) => {
    if (!e.auth || e.auth.collection().name !== 'users')
      return e.json(403, { error: 'Acesso negado.' })
    const rec = $app.findRecordById('api_keys', String(e.request.pathValue('id') || ''))
    const memberships = $app.findRecordsByFilter(
      'hub_memberships',
      'organization = {:org} && user = {:uid}',
      '',
      1,
      0,
      { org: rec.getString('workspace'), uid: e.auth.id },
    )
    if (!memberships.length || !['owner', 'admin'].includes(memberships[0].getString('role')))
      return e.json(403, { error: 'Acesso negado.' })
    if (rec.getString('revoked_at')) return e.json(200, { ok: true, already_revoked: true })
    rec.set('revoked_at', new Date().toISOString().replace('T', ' ').slice(0, 19) + '.000Z')
    $app.save(rec)
    return e.json(200, { ok: true })
  },
  $apis.requireAuth(),
)

routerAdd(
  'GET',
  '/backend/v1/hub/mcp-audit',
  (e) => {
    if (!e.auth || e.auth.collection().name !== 'users')
      return e.json(403, { error: 'Acesso negado.' })
    const filter = String(e.request.url.query().get('filter') || '')
    const rows = $app.findRecordsByFilter(
      'mcp_audit_log',
      filter || 'id != ""',
      '-created',
      200,
      0,
      {},
    )
    const items = []
    for (const r of rows) {
      let keyLabel = ''
      try {
        keyLabel = $app
          .findRecordById('api_keys', r.getString('api_key_id'))
          .getString('key_prefix')
      } catch (_) {}
      items.push({
        id: r.id,
        api_key_prefix: keyLabel,
        tool_name: r.getString('tool_name'),
        resultado: r.getString('resultado'),
        ip: r.getString('ip'),
        duracao_ms: r.getInt('duracao_ms'),
        created: r.getString('created'),
      })
    }
    return e.json(200, { items })
  },
  $apis.requireAuth(),
)
