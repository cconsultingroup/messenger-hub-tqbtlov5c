// Cria o acesso de marketing@cconsultingroup.com.br (idempotente).
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('users')

    // Idempotente: se o usuário já existe, apenas garante e-mail verificado.
    try {
      const existing = app.findAuthRecordByEmail('users', 'marketing@cconsultingroup.com.br')
      existing.setVerified(true)
      app.save(existing)
      return
    } catch (_) {}

    const record = new Record(users)
    record.setEmail('marketing@cconsultingroup.com.br')
    record.setPassword('12345678')
    record.setVerified(true)
    record.set('name', 'Marketing')
    app.save(record)
  },
  (app) => {
    try {
      const record = app.findAuthRecordByEmail('users', 'marketing@cconsultingroup.com.br')
      app.delete(record)
    } catch (_) {}
  },
)
