// Regras de leitura de hub_organizations: a migração 0001 criou a coleção com
// todas as rules null (só superusuários), então o login autenticado recebia 403
// em GET /api/collections/hub_organizations/records logo após o
// auth-with-password (200) — o app nunca montava o Hub.
//
// O Hub é single-workspace (fetchHubData usa getFirstListItem('')) e todas as
// outras coleções já são legíveis por usuários autenticados: alinhamos
// list/view para qualquer usuário autenticado. Escrita continua restrita a
// superusuários (as rotas de backend fazem as gravações necessárias).
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('hub_organizations')
    col.listRule = '@request.auth.id != ""'
    col.viewRule = '@request.auth.id != ""'
    col.createRule = null
    col.updateRule = null
    col.deleteRule = null
    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('hub_organizations')
    col.listRule = null
    col.viewRule = null
    app.save(col)
  },
)
