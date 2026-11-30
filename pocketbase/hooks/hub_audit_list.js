routerAdd(
  'GET',
  '/backend/v1/hub/organizations/{org}/audit',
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
    if (!members.length || !['owner', 'admin'].includes(members[0].getString('role'))) {
      const audit = new Record($app.findCollectionByNameOrId('hub_audit_events'))
      audit.set('organization_id', orgId)
      audit.set('actor_id', e.auth.id)
      audit.set('action', 'audit.list')
      audit.set('outcome', 'denied')
      audit.set('reason', 'not_authorized')
      $app.save(audit)
      return e.json(403, { error: 'Acesso negado.' })
    }
    const rows = $app.findRecordsByFilter(
      'hub_audit_events',
      'organization_id = {:org}',
      '-created',
      100,
      0,
      { org: orgId },
    )
    return e.json(200, {
      items: rows.map((r) => ({
        action: r.getString('action'),
        result: r.getString('outcome'),
        actor: r.getString('actor_id'),
        reason: r.getString('reason'),
        created: r.getString('created'),
      })),
    })
  },
  $apis.requireAuth(),
)
