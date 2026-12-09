// Dados de exemplo do Hub (fase 1) e perfil Admin do usuário de marketing.
// Idempotente: cada registro só é criado se ainda não existir.
function findOne(app, collection, field, value) {
  try {
    return app.findFirstRecordByData(collection, field, value)
  } catch (_) {
    return null
  }
}

function pbDate(d) {
  return d.toISOString().replace('T', ' ').replace('Z', '.000Z')
}

migrate(
  (app) => {
    // Usuário de marketing é Admin.
    try {
      const admin = app.findAuthRecordByEmail('users', 'marketing@cconsultingroup.com.br')
      if (admin.getString('profile') !== 'Admin') {
        admin.set('profile', 'Admin')
        app.save(admin)
      }
    } catch (_) {}

    let owner = null
    try {
      owner = app.findAuthRecordByEmail('users', 'marketing@cconsultingroup.com.br')
    } catch (_) {}

    // Etiquetas
    const tagDefs = [
      { name: 'Cliente', color: '#1fa971' },
      { name: 'Prospect', color: '#2a72d8' },
      { name: 'Vencimento', color: '#c98a14' },
      { name: 'Financeiro', color: '#6b46e5' },
    ]
    const tagIds = {}
    const tagsCol = app.findCollectionByNameOrId('tags')
    for (const t of tagDefs) {
      let rec = findOne(app, 'tags', 'name', t.name)
      if (!rec) {
        rec = new Record(tagsCol)
        rec.set('name', t.name)
        rec.set('color', t.color)
        app.save(rec)
      }
      tagIds[t.name] = rec.id
    }

    // Contatos (telefones já em E.164)
    const contactDefs = [
      [
        'Ana Paula Ferreira',
        '+5581998123401',
        'ana.ferreira@ferreiraadv.com.br',
        'Ferreira & Advogados',
        '123.456.789-09',
        'manual',
        ['Cliente', 'Vencimento'],
        true,
      ],
      [
        'Bruno Albuquerque',
        '+5581997654302',
        'bruno@albuquerqueconta.com.br',
        'Albuquerque Contabilidade',
        '12.345.678/0001-90',
        'csv',
        ['Cliente', 'Financeiro'],
        true,
      ],
      [
        'Carla Mendes',
        '+5581996543203',
        'carla.mendes@gmail.com',
        '',
        '987.654.321-00',
        'manual',
        ['Prospect'],
        false,
      ],
      [
        'Daniel Rocha',
        '+5581995432104',
        'daniel@rochaimoveis.com.br',
        'Rocha Imóveis',
        '23.456.789/0001-01',
        'csv',
        ['Cliente'],
        true,
      ],
      [
        'Elisa Figueiredo',
        '+5581994321005',
        'elisa.figueiredo@outlook.com',
        '',
        '111.222.333-44',
        'manual',
        ['Prospect', 'Vencimento'],
        true,
      ],
      [
        'Fábio Nunes',
        '+5581993210906',
        'fabio@nunesengenharia.com.br',
        'Nunes Engenharia',
        '34.567.890/0001-12',
        'api',
        ['Cliente', 'Financeiro'],
        true,
      ],
      [
        'Gabriela Lima',
        '+5581992109807',
        'gabriela.lima@limaconsult.com.br',
        'Lima Consultoria',
        '45.678.901/0001-23',
        'csv',
        ['Cliente'],
        true,
      ],
      [
        'Henrique Souza',
        '+5581991098708',
        'henrique.souza@souzatransportes.com.br',
        'Souza Transportes',
        '56.789.012/0001-34',
        'manual',
        ['Cliente', 'Vencimento'],
        false,
      ],
      [
        'Isabela Cavalcanti',
        '+5581990987609',
        'isabela@cavalcantimed.com.br',
        'Cavalcanti Clínica',
        '67.890.123/0001-45',
        'whatsapp',
        ['Prospect'],
        true,
      ],
      [
        'João Victor Pereira',
        '+5581989876510',
        'joao.pereira@gmail.com',
        '',
        '222.333.444-55',
        'manual',
        ['Cliente', 'Financeiro'],
        true,
      ],
      [
        'Karina Teixeira',
        '+5581988765411',
        'karina@teixeiradistribuidora.com.br',
        'Teixeira Distribuidora',
        '78.901.234/0001-56',
        'csv',
        ['Financeiro', 'Vencimento'],
        true,
      ],
      [
        'Lucas Andrade',
        '+5581987654312',
        'lucas.andrade@andradeadv.com.br',
        'Andrade Advocacia',
        '89.012.345/0001-67',
        'manual',
        ['Cliente'],
        true,
      ],
      [
        'Mariana Costa',
        '+5581986543213',
        'mariana.costa@costaarquitetura.com.br',
        'Costa Arquitetura',
        '90.123.456/0001-78',
        'api',
        ['Prospect'],
        false,
      ],
      [
        'Nelson Barros',
        '+5581985432114',
        'nelson.barros@barrosagro.com.br',
        'Barros Agro',
        '01.234.567/0001-89',
        'csv',
        ['Cliente', 'Vencimento'],
        true,
      ],
      [
        'Olívia Martins',
        '+5581984321015',
        'olivia@martinsbeauty.com.br',
        'Martins Beauty',
        '12.345.670/0001-01',
        'whatsapp',
        ['Prospect'],
        true,
      ],
      [
        'Paulo Henrique Dias',
        '+5581983210916',
        'paulo.dias@diasfarmacia.com.br',
        'Dias Farmácia',
        '23.456.781/0001-12',
        'manual',
        ['Cliente', 'Financeiro'],
        true,
      ],
      [
        'Quésia Oliveira',
        '+5581982109817',
        'quesia.oliveira@oliveiraeventos.com.br',
        'Oliveira Eventos',
        '34.567.892/0001-23',
        'csv',
        ['Vencimento'],
        false,
      ],
      [
        'Rafael Santana',
        '+5581981098718',
        'rafael@santanatech.com.br',
        'Santana Tech',
        '45.678.903/0001-34',
        'api',
        ['Prospect', 'Financeiro'],
        true,
      ],
      [
        'Sônia Brito',
        '+5581980987619',
        'sonia.brito@britocontabil.com.br',
        'Brito Contábil',
        '56.789.014/0001-45',
        'manual',
        ['Cliente'],
        true,
      ],
      [
        'Tiago Moraes',
        '+5581979876520',
        'tiago.moraes@moraesrestaurante.com.br',
        'Moraes Restaurante',
        '67.890.125/0001-56',
        'csv',
        ['Cliente', 'Vencimento'],
        true,
      ],
    ]
    const contactsCol = app.findCollectionByNameOrId('contacts')
    const contactTagsCol = app.findCollectionByNameOrId('contact_tags')
    const contactIds = {}
    const now = new Date()
    contactDefs.forEach((c, i) => {
      let rec = findOne(app, 'contacts', 'phone', c[1])
      if (!rec) {
        rec = new Record(contactsCol)
        rec.set('name', c[0])
        rec.set('phone', c[1])
        rec.set('email', c[2])
        rec.set('company', c[3])
        rec.set('document', c[4])
        rec.set('source', c[5])
        rec.set('opt_in', c[7])
        rec.set('custom_fields', { cidade: 'Recife' })
        rec.set('last_contact_at', pbDate(new Date(now.getTime() - (i + 1) * 86400000 * 1.5)))
        if (owner) rec.set('owner', owner.id)
        app.save(rec)
        for (const tagName of c[6]) {
          const link = new Record(contactTagsCol)
          link.set('contact', rec.id)
          link.set('tag', tagIds[tagName])
          app.save(link)
        }
      }
      contactIds[c[1]] = rec.id
    })

    // Listas: estática (clientes selecionados) e dinâmica (filtro salvo por etiqueta)
    const listsCol = app.findCollectionByNameOrId('lists')
    const listMembersCol = app.findCollectionByNameOrId('list_members')
    let staticList = findOne(app, 'lists', 'name', 'Clientes com vencimento próximo')
    if (!staticList) {
      staticList = new Record(listsCol)
      staticList.set('name', 'Clientes com vencimento próximo')
      staticList.set('kind', 'static')
      staticList.set('description', 'Seleção manual de clientes para lembretes de vencimento.')
      app.save(staticList)
      for (const phone of [
        '+5581998123401',
        '+5581994321005',
        '+5581988765411',
        '+5581985432114',
      ]) {
        const m = new Record(listMembersCol)
        m.set('list', staticList.id)
        m.set('contact', contactIds[phone])
        app.save(m)
      }
    }
    let dynList = findOne(app, 'lists', 'name', 'Financeiro — filtro salvo')
    if (!dynList) {
      dynList = new Record(listsCol)
      dynList.set('name', 'Financeiro — filtro salvo')
      dynList.set('kind', 'dynamic')
      dynList.set('description', 'Contatos com a etiqueta Financeiro e opt-in ativo.')
      dynList.set('filter', { search: '', tag: 'Financeiro', source: '', optIn: 'yes' })
      app.save(dynList)
    }

    // Instâncias de exemplo
    const instancesCol = app.findCollectionByNameOrId('instances')
    if (!findOne(app, 'instances', 'name', 'Atendimento Jurídico (Cloud API)')) {
      const cloud = new Record(instancesCol)
      cloud.set('name', 'Atendimento Jurídico (Cloud API)')
      cloud.set('provider', 'cloud_api')
      cloud.set('status', 'connected')
      cloud.set('phone', '+558133334444')
      cloud.set('last_checked_at', pbDate(now))
      app.save(cloud)
    }
    if (!findOne(app, 'instances', 'name', 'Cobrança Contábil (Evolution API)')) {
      const evo = new Record(instancesCol)
      evo.set('name', 'Cobrança Contábil (Evolution API)')
      evo.set('provider', 'evolution_api')
      evo.set('status', 'needs_attention')
      evo.set('phone', '+558135556666')
      evo.set('evolution_instance', 'cobranca-contabil')
      evo.set('last_checked_at', pbDate(now))
      app.save(evo)
    }

    // Métricas diárias (últimos 30 dias, em UTC)
    const statsCol = app.findCollectionByNameOrId('message_daily_stats')
    for (let i = 0; i < 30; i++) {
      const d = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (29 - i)),
      )
      const day = pbDate(d).slice(0, 10) + ' 00:00:00.000Z'
      if (findOne(app, 'message_daily_stats', 'day', day)) continue
      const received = 25 + ((i * 23) % 40)
      const sent = 40 + ((i * 37) % 50)
      const rec = new Record(statsCol)
      rec.set('day', day)
      rec.set('sent', sent)
      rec.set('received', received)
      rec.set('replied', Math.round(received * (0.45 + ((i * 7) % 20) / 100)))
      app.save(rec)
    }
  },
  (app) => {},
)
