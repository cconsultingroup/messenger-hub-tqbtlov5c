// Força a senha do acesso marketing@cconsultingroup.com.br de volta a 12345678.
// Algo redefiniu a senha após a migração 0021 (campo "updated" do usuário mudou),
// travando o login com "Failed to authenticate". A migração 0021 só regrava a
// senha quando roda — esta versão nova roda a cada deploy e corrige de novo,
// de forma idempotente, caso a senha tenha divergido.
migrate(
  (app) => {
    try {
      const record = app.findAuthRecordByEmail('users', 'marketing@cconsultingroup.com.br')
      record.setPassword('12345678')
      record.setVerified(true)
      app.save(record)
    } catch (_) {
      // Usuário não existe (ex.: cópia recém-restaurada sem seeds): recria.
      const users = app.findCollectionByNameOrId('users')
      const record = new Record(users)
      record.setEmail('marketing@cconsultingroup.com.br')
      record.setPassword('12345678')
      record.set('name', 'Marketing')
      record.set('profile', 'Admin')
      record.setVerified(true)
      app.save(record)
    }
  },
  (app) => {
    // down: no-op — não removemos o acesso do usuário.
  },
)
