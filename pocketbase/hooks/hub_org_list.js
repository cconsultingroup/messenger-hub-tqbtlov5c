routerAdd(
  'GET',
  '/backend/v1/hub/organizations',
  (e) => {
    if (!e.auth || e.auth.collection().name !== 'users')
      return e.json(403, { error: 'Acesso negado.' })
    const after = String(e.request.url.query().get('after') || '')
    if (after && !/^[a-z0-9]{15}$/.test(after)) return e.json(400, { error: 'Cursor inválido.' })
    const rows = $app.findRecordsByFilter(
      'hub_memberships',
      'user = {:uid} && id > {:after}',
      'id',
      101,
      0,
      { uid: e.auth.id, after },
    )
    const page = rows.slice(0, 100)
    const items = []
    for (const m of page) {
      const org = $app.findRecordById('hub_organizations', m.getString('organization'))
      const role = m.getString('role')
      if (!['owner', 'admin', 'operator', 'viewer'].includes(role))
        throw new Error('Papel de membro inválido')
      items.push({
        id: org.id,
        name: org.getString('name'),
        role,
        permissions: {
          read: true,
          manage_members: role === 'owner' || role === 'admin',
          manage_admins: role === 'owner',
        },
      })
    }
    return e.json(200, { items, next_cursor: rows.length > 100 ? page[page.length - 1].id : null })
  },
  $apis.requireAuth(),
)
