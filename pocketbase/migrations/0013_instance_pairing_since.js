// Conexões: campo de controle do ciclo de pareamento (QR Code) por instância.
// Guarda o instante em que o QR foi gerado para o servidor cronometrar a simulação
// (pareando → conectado). Idempotente: só adiciona se ainda não existir.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('instances')
    if (!col.fields.getByName('pairing_since')) {
      col.fields.add(new DateField({ name: 'pairing_since' }))
      app.save(col)
    }
  },
  (app) => {
    const col = app.findCollectionByNameOrId('instances')
    if (col.fields.getByName('pairing_since')) {
      col.fields.removeByName('pairing_since')
      app.save(col)
    }
  },
)
