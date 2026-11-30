routerAdd(
  'GET',
  '/backend/v1/hub/organizations/{org}/accounts',
  (e) => {
    if (!e.auth || e.auth.collection().name !== 'users')
      return e.json(403, { error: 'Acesso negado.' })
    const orgId = String(e.request.pathValue('org') || '')
    if (!/^[a-z0-9]{15}$/.test(orgId)) return e.json(400, { error: 'Identificador inválido.' })
    const members = $app.findRecordsByFilter(
      'hub_memberships',
      'organization = {:org} && user = {:uid}',
      '',
      1,
      0,
      { org: orgId, uid: e.auth.id },
    )
    if (
      !members.length ||
      !['owner', 'admin', 'operator', 'viewer'].includes(members[0].getString('role'))
    ) {
      const audit = new Record($app.findCollectionByNameOrId('hub_audit_events'))
      audit.set('organization_id', orgId)
      audit.set('actor_id', e.auth.id)
      audit.set('action', 'accounts.list')
      audit.set('outcome', 'denied')
      audit.set('reason', 'not_member')
      $app.save(audit)
      return e.json(403, { error: 'Acesso negado.' })
    }
    const after = String(e.request.url.query().get('after') || '')
    if (after && !/^[a-z0-9]{15}$/.test(after)) return e.json(400, { error: 'Cursor inválido.' })
    const rows = $app.findRecordsByFilter(
      'hub_channel_accounts',
      'organization = {:org} && id > {:after}',
      'id',
      101,
      0,
      { org: orgId, after },
    )
    const page = rows.slice(0, 100)
    const items = page.map((r) => ({
      id: r.id,
      channel: r.getString('channel'),
      label: r.getString('label'),
      status: r.getString('status'),
    }))
    return e.json(200, { items, next_cursor: rows.length > 100 ? page[page.length - 1].id : null })
  },
  $apis.requireAuth(),
)
