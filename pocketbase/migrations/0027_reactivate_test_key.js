// Reativa a chave de teste de leitura (o teste do endpoint MCP a tinha revogado
// pela interface em 2026-12-15). Idempotente: só limpa revoked_at se a chave
// existir e estiver revogada — nunca toca em nada mais.
migrate(
  (app) => {
    const KEY_NAME = 'Chave de teste (leitura) — marketing'
    let rec = null
    try {
      rec = app.findFirstRecordByData('api_keys', 'name', KEY_NAME)
    } catch (_) {
      rec = null
    }
    if (!rec) {
      console.log('0027_reactivate_test_key: chave de teste não existe — nada a fazer.')
      return
    }
    if (String(rec.getString('revoked_at') || '') === '') {
      console.log('0027_reactivate_test_key: chave de teste já está ativa — nada a fazer.')
      return
    }
    rec.set('revoked_at', '')
    rec.set('expires_at', '')
    app.save(rec)
    console.log('0027_reactivate_test_key: chave de teste reativada.')
  },
  (app) => {},
)
