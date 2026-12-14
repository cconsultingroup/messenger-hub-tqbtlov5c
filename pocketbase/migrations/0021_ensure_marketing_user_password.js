// Garante que o acesso marketing@cconsultingroup.com.br exista e use a senha
// 12345678 (idempotente: recria ou corrige o usuário, sem duplicar).
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('users')
    let record

    try {
      record = app.findAuthRecordByEmail('users', 'marketing@cconsultingroup.com.br')
    } catch (_) {
      record = new Record(users)
      record.setEmail('marketing@cconsultingroup.com.br')
      record.set('name', 'Marketing')
      record.set('profile', 'Admin')
    }

    record.setPassword('12345678')
    record.setVerified(true)
    record.set('name', record.getString('name') || 'Marketing')
    app.save(record)
  },
  (app) => {
    // down: no-op — não remove o acesso do usuário.
  },
)
