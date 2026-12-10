// Chave de teste (somente leitura) para o usuário marketing@cconsultingroup.com.br.
// Idempotente: nada é feito se a chave já existir (procura pelo nome fixo abaixo).
//
// O valor da chave é um LITERAL FIXO documentado aqui, para que o usuário consiga
// testar sem depender de segredos ou de logs:
//
//   chave       = "mh_live_Y29uc3VsdGluZ19odWJfdGVzdF9rZXlfMjAyNg"
//   key_prefix  = "mh_live_Y29"           (chave.slice(0, 12))
//   key_hash    = sha256(chave)           (validado no Bearer pelo mcp_endpoint.js)
//   escopos     = read:contacts, read:lists, read:messages, read:campaigns
//
migrate(
  (app) => {
    const KEY_NAME = 'Chave de teste (leitura) — marketing'
    const RAW_KEY = 'mh_live_Y29uc3VsdGluZ19odWJfdGVzdF9rZXlfMjAyNg'

    // Idempotência 1: já existe uma chave com este nome? Não duplica.
    const byName = (() => {
      try {
        return app.findFirstRecordByData('api_keys', 'name', KEY_NAME)
      } catch (_) {
        return null
      }
    })()
    if (byName) {
      console.log('0010_mcp_seed_test_key: chave de teste já existe — nada a fazer.')
      return
    }

    // Idempotência 2: já existe uma chave com o mesmo hash? Não duplica (índice único).
    const hashHex = $security.sha256(RAW_KEY)
    const byHash = (() => {
      try {
        return app.findFirstRecordByData('api_keys', 'key_hash', hashHex)
      } catch (_) {
        return null
      }
    })()
    if (byHash) {
      console.log('0010_mcp_seed_test_key: chave com este hash já existe — nada a fazer.')
      return
    }

    const org = app.findFirstRecordByData('hub_organizations', 'name', 'C Consulting gROUP')
    const admin = app.findAuthRecordByEmail('users', 'marketing@cconsultingroup.com.br')

    const rec = new Record(app.findCollectionByNameOrId('api_keys'))
    rec.set('workspace', org.id)
    rec.set('name', KEY_NAME)
    rec.set('key_prefix', RAW_KEY.slice(0, 12))
    rec.set('key_hash', hashHex)
    rec.set('scopes', ['read:contacts', 'read:lists', 'read:messages', 'read:campaigns'])
    rec.set('created_by', admin.id)
    app.save(rec)

    console.log(
      '0010_mcp_seed_test_key: chave de teste criada (prefixo ' + RAW_KEY.slice(0, 12) + ')',
    )
  },
  (app) => {
    try {
      const rec = app.findFirstRecordByData(
        'api_keys',
        'name',
        'Chave de teste (leitura) — marketing',
      )
      app.delete(rec)
    } catch (_) {}
  },
)
