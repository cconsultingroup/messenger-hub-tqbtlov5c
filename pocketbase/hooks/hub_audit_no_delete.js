onRecordDelete((e) => {
  throw new ForbiddenError('Eventos de auditoria não podem ser excluídos.')
}, 'hub_audit_events')
