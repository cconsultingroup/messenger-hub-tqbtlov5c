// Hook TEMPORÁRIO de verificação em runtime — apagado antes do commit.
// Simula o app: autentica um usuário real, chama GET /backend/v1/hub/instances
// com o Bearer token e devolve o status + resposta.
routerAdd('GET', '/backend/v1/_selftest_instances', (e) => {
  const out = {}
  try {
    const users = $app.findRecordsByFilter('users', '', 'created', 5, 0, {})
    if (!users.length) return e.json(200, { error: 'sem usuários' })
    const u = users[0]
    const token = u.newAuthToken()
    const base = 'http://127.0.0.1:8090'
    const res = $http.send({
      url: base + '/backend/v1/hub/instances',
      method: 'GET',
      headers: { Authorization: 'Bearer ' + token },
    })
    out.instancesStatus = res.status
    out.code = res.status === 0 ? String(res.error || '') : ''
    out.body = res.status === 200 ? res.json : String(res.error || res.body || '')
  } catch (err) {
    out.err = String((err && err.message) || err)
  }
  return e.json(200, out)
})
