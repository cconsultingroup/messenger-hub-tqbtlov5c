// Corretiva 2 do Inbox: o preenchimento de "sent_at" da corretiva anterior rodou
// antes do Go processar os lotes do seed, e gravou os offsets com todos os
// timestamps ainda iguais. Refaz o preenchimento lendo o banco APÓS o apply,
// agora com offsets espaçados (m*60000 + i*1000, garantidamente distintos).
// Idempotente: uma mensagem com sent_at preenchido não é tocada de novo.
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

const SEED = [
  {
    phone: '+5581998123401',
    messages: [
      ['in', 'text', 'Olá! Preciso de ajuda com um contrato de locação que venceu.', '', 52],
      [
        'out',
        'text',
        'Olá, Ana! Claro, sou o time de atendimento jurídico da C Consulting Group. O contrato da sua empresa venceu ontem, correto?',
        '',
        50,
      ],
      ['in', 'text', 'Isso, venceu dia 30. Quero renovar por mais 24 meses.', '', 44],
      [
        'out',
        'document',
        'Segue o minuta de aditivo contratual para sua análise.',
        'aditivo-contratual-v2.pdf',
        40,
      ],
      ['in', 'text', 'Recebido, obrigada! Vou revisar com o Dr. Ferreira hoje.', '', 36],
      ['out', 'text', 'Perfeito. Qualquer dúvida, me chame por aqui. 👍', '', 12],
    ],
  },
  {
    phone: '+5581997654302',
    messages: [
      ['in', 'text', 'Bom dia, não recebi o relatório de fevereiro.', '', 300],
      [
        'out',
        'text',
        'Bom dia, Bruno! Verifico aqui e te envio em seguida — a competência de fevereiro saiu hoje.',
        '',
        280,
      ],
      [
        'out',
        'document',
        'Relatório mensal de fevereiro, como combinado.',
        'relatorio-fev-2026.pdf',
        260,
      ],
      ['in', 'text', 'Perfeito, obrigado. E o balanço trimestral?', '', 240],
      [
        'out',
        'text',
        'O balanço fechamos até dia 15. Assim que estiver pronto, envio aqui.',
        '',
        180,
      ],
      ['in', 'text', 'Ok, ficarei no aguardo. Obrigado!', '', 95],
    ],
  },
  {
    phone: '+5581993210906',
    messages: [
      ['out', 'text', 'Fábio, sua fatura de março vence em 3 dias. Deseja o código PIX?', '', 60],
      ['in', 'text', 'Oi! Sim, pode mandar.', '', 30],
      ['out', 'text', 'Segue o PIX: 00020126…6304A1B2. Valido até amanhã às 23h59.', '', 20],
      ['in', 'audio', '', 'audio-voz-atendimento.ogg', 15],
    ],
  },
  {
    phone: '+5581981098718',
    messages: [
      ['in', 'text', 'Boa tarde, anexo o comprovante do pagamento da consultoria.', '', 48],
      [
        'out',
        'image',
        'Comprovante recebido — já registro na sua conta. Obrigado!',
        'comprovante-pagamento.png',
        44,
      ],
    ],
  },
  {
    phone: '+5581980987619',
    messages: [
      ['in', 'text', 'Boa tarde, o contrato da Brito Contábil foi renovado?', '', 600],
      [
        'out',
        'text',
        'Boa tarde, Sônia! Sim, já está ativo com a nova vigência. Envio o contrato assinado hoje.',
        '',
        580,
      ],
      ['in', 'text', 'Ótimo, obrigada pela agilidade!', '', 560],
      [
        'out',
        'text',
        'Eu que agradeço. Encerro o atendimento aqui — qualquer dúvida, me chame.',
        '',
        540,
      ],
    ],
  },
  {
    phone: '+5581990987609',
    messages: [
      ['in', 'text', 'Olá! Gostaria de saber sobre os serviços de consultoria do Hub.', '', 30],
      [
        'out',
        'video',
        'Segue vídeo de 2 min com uma visão geral de como o Hub funciona.',
        'visao-geral-hub.mp4',
        10,
      ],
    ],
  },
]

migrate(
  (app) => {
    const nowMs = Date.now()
    let filled = 0
    for (const seed of SEED) {
      const contact = findOne(app, 'contacts', 'phone', seed.phone)
      if (!contact) continue
      const conv = findOne(app, 'conversations', 'contact', contact.id)
      if (!conv) continue

      const msgs = app.findRecordsByFilter(
        'messages',
        "conversation = '" + conv.id + "'",
        'created',
        0,
        0,
      )
      if (!msgs.length) continue

      let lastAtMs = 0
      msgs.forEach((r, i) => {
        const m = seed.messages[i]
        if (!m) return
        if (r.getDateTime('sent_at') && r.getDateTime('sent_at').string() !== '') return
        const at = nowMs - m[4] * 60000 + i // i garante timestamps distintos por lote
        r.set('sent_at', pbDate(new Date(at)))
        app.save(r)
        filled++
        lastAtMs = at
      })

      const last = seed.messages[seed.messages.length - 1]
      const lastOffset = last[4]
      const cur = conv.getDateTime('last_message_at')
      const needsFix =
        !cur ||
        cur.string() === '' ||
        Math.abs(cur.string().slice(0, 16) === pbDate(new Date(lastAtMs)).slice(0, 16))
      if (needsFix) {
        conv.set('last_message_at', pbDate(new Date(nowMs - lastOffset * 60000)))
        app.save(conv)
      }
    }
    if (filled) console.log('inbox sent_at corrective filled=' + filled)
  },
  (app) => {},
)
