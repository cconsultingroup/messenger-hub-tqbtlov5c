// Correção da 0029: a versão original usava status.set(...)/status.values = ...
// (método inexistente no JSVM) e quebrava TODOS os deploys com
// "TypeError: Object has no member 'set'". Aqui o campo select é substituído
// por uma nova instância de SelectField (o padrão que as demais migrações usam),
// e os campos novos (attempts/last_error/delivered_at/read_at/variacao_usada)
// só são adicionados se ainda não existirem. Idempotente.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('campaign_recipients')

    // status: acrescenta 'enviando' e 'cancelado' aos quatro existentes.
    const status = col.fields.getByName('status')
    const wanted = ['pendente', 'enviando', 'enviado', 'falha', 'cancelado', 'opt_out']
    const current = status ? status.values : []
    const missing = wanted.filter((v) => current.indexOf(v) === -1)
    if (missing.length) {
      col.fields.removeByName('status')
      col.fields.add(new SelectField({ name: 'status', required: true, values: wanted }))
    }

    if (!col.fields.getByName('attempts')) col.fields.add(new NumberField({ name: 'attempts' }))
    if (!col.fields.getByName('last_error')) col.fields.add(new TextField({ name: 'last_error' }))
    if (!col.fields.getByName('delivered_at'))
      col.fields.add(new DateField({ name: 'delivered_at' }))
    if (!col.fields.getByName('read_at')) col.fields.add(new DateField({ name: 'read_at' }))
    if (!col.fields.getByName('variacao_usada'))
      col.fields.add(new NumberField({ name: 'variacao_usada' }))

    app.save(col)
  },
  (app) => {},
)
