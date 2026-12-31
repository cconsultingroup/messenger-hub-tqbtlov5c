// Garante o acesso de vinicius@caldasadvocacia.adv.br como Admin do workspace
// "C Consulting Group" (mesmo padrão da 0025_force_marketing_password.js).
// Regrava a senha a cada deploy, de forma idempotente: algo no ambiente já
// redefiniu senhas de usuário antes (motivo da 0025). Se o usuário ou a
// membership já existirem (ex.: criados em rodada anterior), apenas garante
// perfil/senha/membership — promove para admin sem duplicar.
migrate(
  (app) => {
    const EMAIL = 'vinicius@caldasadvocacia.adv.br'
    const PASSWORD = '1234@vcml'
    const ORG_NAME = 'C Consulting Group'

    // 1. Usuário: garante existência, senha, verificação e perfil.
    let user
    try {
      user = app.findAuthRecordByEmail('users', EMAIL)
    } catch (_) {
      const users = app.findCollectionByNameOrId('users')
      user = new Record(users)
      user.setEmail(EMAIL)
      user.set('name', 'Vinícius Caldas')
    }
    user.setPassword(PASSWORD)
    user.setVerified(true)
    user.set('profile', 'Admin')
    user.set('name', user.getString('name') || 'Vinícius Caldas')
    user.set('emailVisibility', true)
    app.save(user)

    // 2. Membership: admin no workspace C Consulting Group (cria se não
    //    existir, promove se existir com outro role — sem duplicar).
    const org = app.findFirstRecordByData('hub_organizations', 'name', ORG_NAME)
    const existing = app.findRecordsByFilter(
      'hub_memberships',
      "user = '" + user.id + "' && organization = '" + org.id + "'",
      '',
      1,
      0,
    )

    if (existing.length > 0) {
      const membership = existing[0]
      if (membership.getString('role') !== 'admin') {
        membership.set('role', 'admin')
        app.save(membership)
        console.log('0031_vinicius_admin: membership promovida para admin.')
      }
    } else {
      const memberships = app.findCollectionByNameOrId('hub_memberships')
      const membership = new Record(memberships)
      membership.set('organization', org.id)
      membership.set('user', user.id)
      membership.set('role', 'admin')
      app.save(membership)
      console.log('0031_vinicius_admin: membership criada como admin.')
    }
  },
  (app) => {
    // down: no-op — não removemos o acesso do usuário.
  },
)
