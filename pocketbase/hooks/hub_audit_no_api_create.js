// Server routes append with $app.save; even a superuser must not forge events via the records API.
onRecordCreateRequest((e) => {
  throw new ForbiddenError('Eventos são criados somente pelas rotas de servidor.')
}, 'hub_audit_events')
