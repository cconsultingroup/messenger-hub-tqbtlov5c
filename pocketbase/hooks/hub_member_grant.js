routerAdd(
  'POST',
  '/backend/v1/hub/organizations/{org}/members',
  (e) => {
    if (!e.auth || e.auth.collection().name !== 'users')
      return e.json(403, { error: 'Acesso negado.' })
    const body = e.requestInfo().body || {}
    const orgId = String(e.request.pathValue('org') || '')
    const targetId = typeof body.user_id === 'string' ? body.user_id : ''
    const role = typeof body.role === 'string' ? body.role : ''
    if (
      !/^[a-z0-9]{15}$/.test(orgId) ||
      !/^[a-z0-9]{15}$/.test(targetId) ||
      !['admin', 'operator', 'viewer'].includes(role)
    ) {
      // For input that is not a valid ID/role, do not store arbitrary user-supplied text.
      const audit = new Record($app.findCollectionByNameOrId('hub_audit_events'))
      audit.set('actor_id', e.auth.id)
      if (/^[a-z0-9]{15}$/.test(orgId)) audit.set('organization_id', orgId)
      audit.set('action', 'membership.grant')
      audit.set('outcome', 'denied')
      audit.set('reason', 'invalid_input')
      $app.save(audit)
      return e.json(400, { error: 'Dados inválidos.' })
    }
    let result = ''
    $app.runInTransaction((tx) => {
      function audit(outcome, reason, oldRole) {
        const event = new Record(tx.findCollectionByNameOrId('hub_audit_events'))
        event.set('organization_id', orgId)
        event.set('actor_id', e.auth.id)
        event.set('target_user_id', targetId)
        event.set('action', 'membership.grant')
        event.set('outcome', outcome)
        event.set('reason', reason)
        event.set('old_role', oldRole || '')
        event.set('new_role', role)
        tx.save(event)
      }
      const actors = tx.findRecordsByFilter(
        'hub_memberships',
        'organization = {:org} && user = {:uid}',
        '',
        1,
        0,
        { org: orgId, uid: e.auth.id },
      )
      const actorRole = actors.length ? actors[0].getString('role') : ''
      if (!['owner', 'admin'].includes(actorRole)) {
        audit('denied', 'not_authorized')
        result = 'denied'
        return
      }
      if (targetId === e.auth.id) {
        audit('denied', 'self_change')
        result = 'denied'
        return
      }
      const existing = tx.findRecordsByFilter(
        'hub_memberships',
        'organization = {:org} && user = {:uid}',
        '',
        1,
        0,
        { org: orgId, uid: targetId },
      )
      const oldRole = existing.length ? existing[0].getString('role') : ''
      if (
        oldRole === 'owner' ||
        (actorRole !== 'owner' && (role === 'admin' || oldRole === 'admin'))
      ) {
        audit('denied', 'role_restricted', oldRole)
        result = 'denied'
        return
      }
      const users = tx.findRecordsByFilter('users', 'id = {:uid}', '', 1, 0, { uid: targetId })
      if (!users.length) {
        audit('denied', 'target_unavailable', oldRole)
        result = 'target_unavailable'
        return
      }
      const membership = existing.length
        ? existing[0]
        : new Record(tx.findCollectionByNameOrId('hub_memberships'))
      if (!existing.length) {
        membership.set('organization', orgId)
        membership.set('user', targetId)
      }
      membership.set('role', role)
      tx.save(membership)
      audit('success', 'role_set', oldRole)
      result = 'success'
    })
    if (result === 'denied') return e.json(403, { error: 'Operação não autorizada.' })
    if (result !== 'success') return e.json(404, { error: 'Operação indisponível.' })
    return e.json(200, { ok: true, role })
  },
  $apis.requireAuth(),
  $apis.bodyLimit(4096),
)
