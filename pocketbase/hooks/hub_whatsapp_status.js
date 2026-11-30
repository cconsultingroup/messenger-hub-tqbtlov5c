routerAdd(
  'GET',
  '/backend/v1/hub/organizations/{org}/whatsapp-status',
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
      audit.set('action', 'whatsapp.status')
      audit.set('outcome', 'denied')
      audit.set('reason', 'not_member')
      $app.save(audit)
      return e.json(403, { error: 'Acesso negado.' })
    }
    return e.json(200, {
      integration: 'unavailable',
      connection: 'disconnected',
      reason:
        'Não há integração ou worker configurado neste módulo; o estado externo não foi consultado.',
    })
  },
  $apis.requireAuth(),
)
