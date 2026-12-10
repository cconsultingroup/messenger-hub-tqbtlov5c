// Corretiva 3 do Inbox: em migrações JSVM deste ambiente, Record.set de campo
// date com string NÃO persiste (last_checked_at, last_contact_at e
// last_message_at do seed 0007/0014 amanheceram vazios). Grava sent_at e
// last_message_at com new DateTime(...), que persiste. Idempotente: só toca em
// linha com sent_at/last_message_at zerado ("0001-01-01…" ou vazio).
function findOne(app, collection, field, value) {
  try {
    return app.findFirstRecordByData(collection, field, value)
  } catch (_) {
    return null
  }
}

function isEmptyDate(v) {
  return !v || v === '' || String(v).indexOf('0001-01-01') === 0
}

function dateOf(d) {
  const s = d.toISOString()
  return {
    year: () => Number(s.slice(0, 4)),
    month: () => Number(s.slice(5, 7)),
    day: () => Number(s.slice(8, 10)),
    hour: () => Number(s.slice(11, 13)),
    minute: () => Number(s.slice(14, 16)),
    second: () => Number(s.slice(17, 19)),
  }
}

const SEED = [
  {
    phone: '+5581998123401',
    messages: [
      ['in', 'text', 'Olá! Preciso de ajuda com um contrato de locação que venceu.', 52],
      [
        'out',
        'text',
        'Olá, Ana! Claro, sou o time de atendimento jurídico da C Consulting Group. O contrato da sua empresa venceu ontem, correto?',
        50,
      ],
      ['in', 'text', 'Isso, venceu dia 30. Quero renovar por mais 24 meses.', 44],
      ['out', 'document', 'Segue o minuta de aditivo contratual para sua análise.', 40],
      ['in', 'text', 'Recebido, obrigada! Vou revisar com o Dr. Ferreira hoje.', 36],
      ['out', 'text', 'Perfeito. Qualquer dúvida, me chame por aqui. 👍', 12],
    ],
  },
  {
    phone: '+5581997654302',
    messages: [
      ['in', 'text', 'Bom dia, não recebi o relatório de fevereiro.', 300],
      [
        'out',
        'text',
        'Bom dia, Bruno! Verifico aqui e te envio em seguida — a competência de fevereiro saiu hoje.',
        280,
      ],
      ['out', 'document', 'Relatório mensal de fevereiro, como combinado.', 260],
      ['in', 'text', 'Perfeito, obrigado. E o balanço trimestral?', 240],
      ['out', 'text', 'O balanço fechamos até dia 15. Assim que estiver pronto, envio aqui.', 180],
      ['in', 'text', 'Ok, ficarei no aguardo. Obrigado!', 95],
    ],
  },
  {
    phone: '+5581993210906',
    messages: [
      ['out', 'text', 'Fábio, sua fatura de março vence em 3 dias. Deseja o código PIX?', 60],
      ['in', 'text', 'Oi! Sim, pode mandar.', 30],
      ['out', 'text', 'Segue o PIX: 00020126…6304A1B2. Valido até amanhã às 23h59.', 20],
      ['in', 'audio', '', 15],
    ],
  },
  {
    phone: '+5581981098718',
    messages: [
      ['in', 'text', 'Boa tarde, anexo o comprovante do pagamento da consultoria.', 48],
      ['out', 'image', 'Comprovante recebido — já registro na sua conta. Obrigado!', 44],
    ],
  },
  {
    phone: '+5581980987619',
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
    phone: '+5581990987609',
    messages: [
      ['in', 'text', 'Olá! Gostaria de saber sobre os serviços de consultoria do Hub.', 30],
      ['out', 'video', 'Segue vídeo de 2 min com uma visão geral de como o Hub funciona.', 10],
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

      // created é idêntico no seed do lote; ordenar por id restaura a ordem de inserção
      const msgs = app.findRecordsByFilter(
        'messages',
        "conversation = '" + conv.id + "'",
        '-id',
        0,
        0,
      )

      let lastAtMs = 0
      msgs.forEach((r, i) => {
        const m = seed.messages[i]
        if (!m) return
        if (!isEmptyDate(r.getString('sent_at'))) return
        const atMs = nowMs - m[3] * 60000 - i
        r.set('sent_at', dateOf(new Date(atMs)))
        app.save(r)
        filled++
        lastAtMs = atMs
      })

      if (isEmptyDate(conv.getString('last_message_at'))) {
        const last = seed.messages[seed.messages.length - 1]
        conv.set('last_message_at', dateOf(new Date(nowMs - last[3] * 60000)))
        app.save(conv)
      }
      if (lastAtMs) filled++
    }
    if (filled) console.log('inbox sent_at corrective-3 filled=' + filled)
  },
  (app) => {},
)
