routerAdd(
  'POST',
  '/backend/v1/hub/organizations',
  (e) => {
    if (!e.auth || e.auth.collection().name !== 'users')
      return e.json(403, { error: 'Acesso negado.' })
    const body = e.requestInfo().body || {}
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    if (!name || name.length > 120)
      return e.json(400, { error: 'Nome deve ter entre 1 e 120 caracteres.' })
    let orgId = ''
    $app.runInTransaction((tx) => {
      const org = new Record(tx.findCollectionByNameOrId('hub_organizations'))
      org.set('name', name)
      tx.save(org)
      const member = new Record(tx.findCollectionByNameOrId('hub_memberships'))
      member.set('organization', org.id)
      member.set('user', e.auth.id)
      member.set('role', 'owner')
      tx.save(member)
      const audit = new Record(tx.findCollectionByNameOrId('hub_audit_events'))
      audit.set('organization_id', org.id)
      audit.set('actor_id', e.auth.id)
      audit.set('action', 'organization.create')
      audit.set('outcome', 'success')
      tx.save(audit)
      orgId = org.id
    })
    return e.json(201, {
      id: orgId,
      name,
      role: 'owner',
      permissions: { read: true, manage_members: true, manage_admins: true },
    })
  },
  $apis.requireAuth(),
  $apis.bodyLimit(4096),
)
