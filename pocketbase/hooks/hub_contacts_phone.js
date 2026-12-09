// Regra do Hub: todo telefone de contato é salvo em E.164 com DDI 55.
// Mantém a mesma lógica de src/lib/hub/phone.ts (o servidor não importa código do app).
// IMPORTANTE: a JSVM do PocketBase executa callbacks em um pool separado — nenhuma
// função/variável de nível superior pode ser referenciada dentro de um callback,
// então toda a lógica fica inline no corpo de cada um.

onRecordCreateRequest((e) => {
  let d = String(e.record.getString('phone') || '').replace(/\D/g, '')
  if (d.startsWith('00')) d = d.slice(2)
  if (d.startsWith('55') && (d.length === 12 || d.length === 13)) d = d.slice(2)
  d = d.replace(/^0+/, '')
  const invalid = d.length !== 10 && d.length !== 11
  if (invalid || !/^[1-9]{2}/.test(d) || (d.length === 11 && d[2] !== '9')) {
    throw new BadRequestError('Telefone inválido. Informe DDD e número.')
  }
  e.record.set('phone', '+55' + d)
  e.next()
}, 'contacts')

onRecordUpdateRequest((e) => {
  let d = String(e.record.getString('phone') || '').replace(/\D/g, '')
  if (d.startsWith('00')) d = d.slice(2)
  if (d.startsWith('55') && (d.length === 12 || d.length === 13)) d = d.slice(2)
  d = d.replace(/^0+/, '')
  const invalid = d.length !== 10 && d.length !== 11
  if (invalid || !/^[1-9]{2}/.test(d) || (d.length === 11 && d[2] !== '9')) {
    throw new BadRequestError('Telefone inválido. Informe DDD e número.')
  }
  e.record.set('phone', '+55' + d)
  e.next()
}, 'contacts')
