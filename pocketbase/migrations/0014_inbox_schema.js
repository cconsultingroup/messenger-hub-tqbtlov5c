// Inbox (fase 3.4): conversas, mensagens e notas internas.
// Idempotente: cada coleção só é criada se ainda não existir; o seed só popula
// conversas cujo contato ainda não tenha nenhuma.
function exists(app, name) {
  try {
    app.findCollectionByNameOrId(name)
    return true
  } catch (_) {
    return false
  }
}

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

const SIGNED_IN = "@request.auth.id != ''"

migrate(
  (app) => {
    const orgsCol = app.findCollectionByNameOrId('hub_organizations')
    const instCol = app.findCollectionByNameOrId('instances')
    const contactsCol = app.findCollectionByNameOrId('contacts')
    const usersCol = app.findCollectionByNameOrId('users')

    // ---- conversations -----------------------------------------------------
    if (!exists(app, 'conversations')) {
      app.save(
        new Collection({
          name: 'conversations',
          type: 'base',
          listRule: SIGNED_IN,
          viewRule: SIGNED_IN,
          createRule: null,
          updateRule: SIGNED_IN,
          deleteRule: null,
          fields: [
            {
              name: 'organization',
              type: 'relation',
              collectionId: orgsCol.id,
              required: true,
              maxSelect: 1,
            },
            {
              name: 'contact',
              type: 'relation',
              collectionId: contactsCol.id,
              required: true,
              maxSelect: 1,
              cascadeDelete: true,
            },
            {
              name: 'instance',
              type: 'relation',
              collectionId: instCol.id,
              maxSelect: 1,
            },
            {
              name: 'status',
              type: 'select',
              values: ['open', 'pending', 'resolved'],
              maxSelect: 1,
              required: true,
            },
            {
              name: 'assignee',
              type: 'relation',
              collectionId: usersCol.id,
              maxSelect: 1,
              cascadeDelete: false,
            },
            { name: 'last_message_preview', type: 'text', max: 300 },
            { name: 'last_message_at', type: 'date' },
            { name: 'last_message_from_customer', type: 'bool' },
            { name: 'unread', type: 'number', min: 0 },
            { name: 'channel', type: 'select', values: ['whatsapp'], maxSelect: 1 },
            { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
            { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
          ],
          indexes: [
            'CREATE UNIQUE INDEX idx_conversations_contact ON conversations (contact)',
            'CREATE INDEX idx_conversations_org_last ON conversations (organization, last_message_at)',
          ],
        }),
      )
    }

    const convCol = app.findCollectionByNameOrId('conversations')

    // ---- messages ----------------------------------------------------------
    if (!exists(app, 'messages')) {
      app.save(
        new Collection({
          name: 'messages',
          type: 'base',
          listRule: SIGNED_IN,
          viewRule: SIGNED_IN,
          createRule: null,
          updateRule: null,
          deleteRule: null,
          fields: [
            {
              name: 'conversation',
              type: 'relation',
              collectionId: convCol.id,
              required: true,
              maxSelect: 1,
              cascadeDelete: true,
            },
            {
              name: 'direction',
              type: 'select',
              values: ['in', 'out'],
              maxSelect: 1,
              required: true,
            },
            {
              name: 'kind',
              type: 'select',
              values: ['text', 'image', 'document', 'audio', 'video'],
              maxSelect: 1,
              required: true,
            },
            { name: 'body', type: 'text', max: 4000 },
            { name: 'media_url', type: 'url', max: 500 },
            { name: 'media_name', type: 'text', max: 200 },
            { name: 'status', type: 'select', values: ['sent', 'failed'], maxSelect: 1 },
            { name: 'simulated', type: 'bool' },
            { name: 'author_id', type: 'text', max: 20 },
            { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          ],
          indexes: ['CREATE INDEX idx_messages_conversation ON messages (conversation, created)'],
        }),
      )
    }

    // ---- internal_notes ----------------------------------------------------
    if (!exists(app, 'internal_notes')) {
      app.save(
        new Collection({
          name: 'internal_notes',
          type: 'base',
          listRule: SIGNED_IN,
          viewRule: SIGNED_IN,
          createRule: SIGNED_IN,
          updateRule: null,
          deleteRule: null,
          fields: [
            {
              name: 'conversation',
              type: 'relation',
              collectionId: convCol.id,
              required: true,
              maxSelect: 1,
              cascadeDelete: true,
            },
            { name: 'body', type: 'text', required: true, max: 2000 },
            { name: 'author_id', type: 'text', max: 20 },
            { name: 'author_name', type: 'text', max: 160 },
            { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          ],
          indexes: [
            'CREATE INDEX idx_internal_notes_conversation ON internal_notes (conversation, created)',
          ],
        }),
      )
    }

    // ---- seed: conversas plausíveis com histórico ---------------------------
    const org = app.findFirstRecordByData('hub_organizations', 'name', 'C Consulting Group')
    if (!org) return

    const convSeed = [
      {
        // Jurídico — Cloud API conectada
        phone: '+5581998123401',
        instance: 'Atendimento Jurídico (Cloud API)',
        status: 'open',
        channel: 'whatsapp',
        minutesAgo: 8,
        messages: [
          ['in', 'text', 'Olá! Preciso de ajuda com um contrato de locação que venceu.', 52],
          [
            'out',
            'text',
            'Olá, Ana! Claro, sou o time de atendimento jurídico da C Consulting Group. O contrato da sua empresa venceu ontem, correto?',
            50,
          ],
          ['in', 'text', 'Isso, venceu dia 30. Quero renovar por mais 24 meses.', 44],
          [
            'out',
            'document',
            'Segue o minuta de aditivo contratual para sua análise.',
            40,
            'aditivo-contratual-v2.pdf',
          ],
          ['in', 'text', 'Recebido, obrigada! Vou revisar com o Dr. Ferreira hoje.', 36],
          ['out', 'text', 'Perfeito. Qualquer dúvida, me chame por aqui. 👍', 12],
        ],
      },
      {
        // Contábil — Evolution API
        phone: '+5581997654302',
        instance: 'Cobrança Contábil (Evolution API)',
        status: 'pending',
        channel: 'whatsapp',
        minutesAgo: 95,
        messages: [
          ['in', 'text', 'Bom dia, não recebi o relatório de fevereiro.', 300],
          [
            'out',
            'text',
            'Bom dia, Bruno! Verifico aqui e te envio em seguida — a competência de fevereiro saiu hoje.',
            280,
          ],
          [
            'out',
            'document',
            'Relatório mensal de fevereiro, como combinado.',
            260,
            'relatorio-fev-2026.pdf',
          ],
          ['in', 'text', 'Perfeito, obrigado. E o balanço trimestral?', 240],
          [
            'out',
            'text',
            'O balanço fechamos até dia 15. Assim que estiver pronto, envio aqui.',
            180,
          ],
          ['in', 'text', 'Ok, ficarei no aguardo. Obrigado!', 95],
        ],
      },
      {
        // Cobrança / vencimento
        phone: '+5581993210906',
        instance: 'Cobrança Contábil (Evolution API)',
        status: 'open',
        channel: 'whatsapp',
        minutesAgo: 15,
        messages: [
          ['out', 'text', 'Fábio, sua fatura de março vence em 3 dias. Deseja o código PIX?', 60],
          ['in', 'text', 'Oi! Sim, pode mandar.', 30],
          ['out', 'text', 'Segue o PIX: 00020126…6304A1B2. Valido até amanhã às 23h59.', 20],
          ['in', 'audio', '', 15, 'audio-voz-atendimento.ogg'],
        ],
      },
      {
        // Financeiro — imagem anexada
        phone: '+5581981098718',
        instance: 'Atendimento Jurídico (Cloud API)',
        status: 'open',
        channel: 'whatsapp',
        minutesAgo: 42,
        messages: [
          ['in', 'text', 'Boa tarde, anexo o comprovante do pagamento da consultoria.', 48],
          [
            'out',
            'image',
            'Comprovante recebido — já registro na sua conta. Obrigado!',
            44,
            'comprovante-pagamento.png',
          ],
        ],
      },
      {
        // Resolvida
        phone: '+5581980987619',
        instance: 'Atendimento Jurídico (Cloud API)',
        status: 'resolved',
        channel: 'whatsapp',
        minutesAgo: 240,
        messages: [
          ['in', 'text', 'Boa tarde, o contrato da Brito Contábil foi renovado?', 600],
          [
            'out',
            'text',
            'Boa tarde, Sônia! Sim, já está ativo com a nova vigência. Envio o contrato assinado hoje.',
            580,
          ],
          ['in', 'text', 'Ótimo, obrigada pela agilidade!', 560],
          [
            'out',
            'text',
            'Eu que agradeço. Encerro o atendimento aqui — qualquer dúvida, me chame.',
            540,
          ],
        ],
      },
      {
        // Vídeo (instância simulada)
        phone: '+5581990987609',
        instance: 'Atendimento Jurídico (Cloud API)',
        status: 'open',
        channel: 'whatsapp',
        minutesAgo: 6,
        messages: [
          ['in', 'text', 'Olá! Gostaria de saber sobre os serviços de consultoria do Hub.', 30],
          [
            'out',
            'video',
            'Segue vídeo de 2 min com uma visão geral de como o Hub funciona.',
            10,
            'visao-geral-hub.mp4',
          ],
        ],
      },
    ]

    for (const seed of convSeed) {
      const contact = findOne(app, 'contacts', 'phone', seed.phone)
      if (!contact) continue
      if (findOne(app, 'conversations', 'contact', contact.id)) continue // já tem conversa

      const nowMs = Date.now()
      const last = seed.messages[seed.messages.length - 1]
      const lastAt = pbDate(new Date(nowMs - last[3] * 60000))

      const conv = new Record(convCol)
      conv.set('organization', org.id)
      conv.set('contact', contact.id)
      const inst = findOne(app, 'instances', 'name', seed.instance)
      if (inst) conv.set('instance', inst.id)
      conv.set('status', seed.status)
      conv.set('channel', seed.channel)
      conv.set('unread', last[0] === 'in' ? 1 : 0)
      conv.set('last_message_from_customer', last[0] === 'in')
      conv.set('last_message_at', lastAt)
      const kind = last[1]
      const preview =
        kind === 'text'
          ? last[2].slice(0, 120)
          : kind === 'image'
            ? '📷 ' + last[4]
            : kind === 'document'
              ? '📎 ' + last[4]
              : kind === 'audio'
                ? '🎤 ' + last[4]
                : '🎥 ' + last[4]
      conv.set('last_message_preview', preview)
      app.save(conv)

      const msgCol = app.findCollectionByNameOrId('messages')
      for (const m of seed.messages) {
        const rec = new Record(msgCol)
        rec.set('conversation', conv.id)
        rec.set('direction', m[0])
        rec.set('kind', m[1])
        rec.set('body', m[1] === 'text' ? m[2] : '')
        if (m[1] !== 'text') {
          rec.set('media_name', m[4] || '')
          rec.set('media_url', 'https://exemplo.local/media/' + (m[4] || 'arquivo'))
        }
        rec.set('status', 'sent')
        rec.set('simulated', true)
        rec.set('created', pbDate(new Date(nowMs - m[3] * 60000)))
        app.save(rec)
      }
    }
  },
  (app) => {
    for (const name of ['internal_notes', 'messages', 'conversations']) {
      try {
        app.delete(app.findCollectionByNameOrId(name))
      } catch (_) {}
    }
  },
)
