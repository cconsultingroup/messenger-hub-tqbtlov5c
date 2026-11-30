onRecordUpdate((e) => {
  throw new ForbiddenError('Eventos de auditoria não podem ser alterados.')
}, 'hub_audit_events')
