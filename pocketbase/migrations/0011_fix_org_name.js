// Corrige a capitalização do nome da organização do Hub.
// Idempotente: atualiza apenas registros cujo name difira (case-sensitive) de
// "C Consulting Group"; no-op em banco vazio e seguro de rodar novamente.
migrate(
  (app) => {
    const CORRECT = 'C Consulting Group'

    const orgs = app.findRecordsByFilter('hub_organizations', "name != '" + CORRECT + "'", '', 0, 0)
    for (const org of orgs) {
      org.set('name', CORRECT)
      app.save(org)
    }

    if (orgs.length) {
      console.log(
        '0011_fix_org_name: ' +
          orgs.length +
          ' organização(ões) renomeada(s) para "' +
          CORRECT +
          '".',
      )
    } else {
      console.log('0011_fix_org_name: nenhuma organização precisou ser corrigida — nada a fazer.')
    }
  },
  (app) => {
    // Reverte para a grafia original conhecida, se houver registro já corrigido.
    try {
      const org = app.findFirstRecordByData('hub_organizations', 'name', 'C Consulting Group')
      org.set('name', 'C Consulting gROUP')
      app.save(org)
    } catch (_) {}
  },
)
