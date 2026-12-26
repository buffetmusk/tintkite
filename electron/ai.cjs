/* The two official ways in:
   1. MCP. The person's own Claude, ChatGPT/Codex or Gemini app connects to this local server and works on its own plan.
   2. Sign in with ChatGPT, OpenAI's programme that lets open-source and personal local apps use the person's plan.
   3. Claude Code, if the person has it: Tintkite runs it for them so the chat stays in the app (claude.cjs).
   Tintkite never asks for, sees or reuses a Claude or Google login: neither company allows that. */
const { app, ipcMain, safeStorage, shell } = require('electron')
const claude = require('./claude.cjs')
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto')
const PORT = Number(process.env.TINTKITE_PORT) || 47615, AUTH = process.env.TINTKITE_AUTH_URL || 'https://auth.openai.com', API = process.env.TINTKITE_API_URL || 'https://api.openai.com/v1', RESOURCE = 'https://api.openai.com/v1'
let vault = null, key = '', win = null, tools = [], client = '', failed = ''
const file = () => path.join(app.getPath('userData'), 'connections.bin')
/* Sign-ins and keys are locked with the computer's own password S(). It may stop to ask the person, so it is opened only when
   something in it is needed, never while the app is starting. */
const S = () => { if (!vault) try { vault = JSON.parse(safeStorage.decryptString(fs.readFileSync(file()))) } catch { vault = {} } return vault }
const save = () => { if (safeStorage.isEncryptionAvailable()) fs.writeFileSync(file(), safeStorage.encryptString(JSON.stringify(S())), { mode: 0o600 }) }
/* The code another app on this computer shows to use the design tools. It opens nothing else. */
const pass = () => { const f = path.join(app.getPath('userData'), 'local-key'); try { key = fs.readFileSync(f, 'utf8') } catch {} if (key.length < 32) { key = b64(crypto.randomBytes(24)); fs.writeFileSync(f, key, { mode: 0o600 }) } }
const status = () => win && !win.isDestroyed() && win.webContents.send('ai:status')
const waiting = new Map(); let seq = 0
const callApp = (name, args) => new Promise(res => {
  if (!win || win.isDestroyed()) return res({ text: 'Tintkite has no open window', error: true })
  const id = ++seq, t = setTimeout(() => { waiting.delete(id); res({ text: 'Tintkite took too long to answer', error: true }) }, 60000); waiting.set(id, r => { clearTimeout(t); waiting.delete(id); res(r) }); win.webContents.send('ai:call', id, name, args)
})
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y) }
async function rpc(m) {
  const ok = result => ({ jsonrpc: '2.0', id: m.id, result }), no = (code, message) => ({ jsonrpc: '2.0', id: m.id ?? null, error: { code, message } })
  if (!m || m.jsonrpc !== '2.0' || typeof m.method !== 'string') return no(-32600, 'Invalid request')
  if (m.id === undefined) return null
  if (m.method === 'initialize') { client = String(m.params?.clientInfo?.title || m.params?.clientInfo?.name || 'Your AI app').slice(0, 40); status(); return ok({ protocolVersion: ['2024-11-05', '2025-03-26', '2025-06-18', '2025-11-25'].includes(m.params?.protocolVersion) ? m.params.protocolVersion : '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'tintkite', title: 'Tintkite', version: app.getVersion() }, instructions: tools.guide }) }
  if (m.method === 'ping') return ok({})
  if (m.method === 'tools/list') return ok({ tools: tools.list ?? [] })
  if (m.method === 'tools/call') { const r = await callApp(m.params?.name, m.params?.arguments ?? {}); return ok({ isError: !!r.error, content: [{ type: 'text', text: String(r.text) }, ...(r.image ? [{ type: 'image', data: r.image.split(',')[1], mimeType: 'image/jpeg' }] : [])] }) }
  return no(-32601, 'Method not found')
}
function serve() {
  const s = http.createServer((q, r) => {
    const end = (c, b) => { r.writeHead(c, { 'Content-Type': 'application/json' }); r.end(b === undefined ? '' : JSON.stringify(b)) }
    // Web pages send an Origin header; a real client app does not. The Host check stops DNS rebinding.
    if (q.headers.origin || q.headers.host !== `127.0.0.1:${PORT}`) return end(403, { error: 'Not allowed' })
    if (q.url !== '/mcp') return end(404, { error: 'Not found' })
    if (!same(q.headers.authorization ?? '', 'Bearer ' + key)) return end(401, { error: 'Copy the connection command from Tintkite again' })
    if (q.method !== 'POST') return end(405, { error: 'Use POST' })
    let b = '', n = 0; q.setEncoding('utf8'); q.on('data', d => { n += d.length; if (n > 4e6) { end(413, { error: 'Too large' }); q.destroy() } else b += d })
    q.on('end', async () => { let m; try { m = JSON.parse(b) } catch { return end(400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }) } const list = Array.isArray(m), out = (await Promise.all((list ? m : [m]).map(rpc))).filter(Boolean); out.length ? end(200, list ? out : out[0]) : end(202) })
  })
  s.on('error', e => { failed = e.code === 'EADDRINUSE' ? 'Another app is using the port Tintkite needs.' : e.message; status() }); s.listen(PORT, '127.0.0.1')
}
/* ---- Sign in with ChatGPT ---- */
const b64 = b => Buffer.from(b).toString('base64url')
async function token(form) { const r = await fetch(AUTH + '/api/accounts/oauth/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ ...form, resource: RESOURCE }) }), j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error('ChatGPT sign-in failed' + (j.error ? `: ${j.error}` : '')), { code: j.error }); return j }
async function verify(jwt, aud, nonce) {
  const [h, p, s] = jwt.split('.'), head = JSON.parse(Buffer.from(h, 'base64url')), body = JSON.parse(Buffer.from(p, 'base64url')), { keys } = await (await fetch(AUTH + '/.well-known/jwks.json')).json(), jwk = keys.find(k => k.kid === head.kid)
  if (head.alg !== 'RS256' || !jwk || !crypto.verify('RSA-SHA256', Buffer.from(h + '.' + p), crypto.createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(s, 'base64url'))) throw new Error('ChatGPT sign-in could not be verified')
  if (body.iss !== 'https://auth.openai.com' || ![].concat(body.aud).includes(aud) || body.exp * 1000 < Date.now() || body.nonce !== nonce) throw new Error('ChatGPT sign-in could not be verified'); return body
}
let pending = null
async function signIn() {
  pending?.close(); S().host ??= 'urn:uuid:' + crypto.randomUUID(); save()
  const state = b64(crypto.randomBytes(24)), nonce = b64(crypto.randomBytes(24)), verifier = b64(crypto.randomBytes(48)), old = S().clientId
  const srv = http.createServer(); pending = srv; await new Promise((r, x) => { srv.once('error', x); srv.listen(0, '127.0.0.1', r) }); const uri = `http://127.0.0.1:${srv.address().port}/auth/callback`
  const back = new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('The sign-in was not finished')), 300000); srv.on('close', () => { clearTimeout(t); rej(new Error('The sign-in was not finished')) })
    srv.on('request', (q, r) => { const u = new URL(q.url, uri); if (u.pathname !== '/auth/callback' || !same(u.searchParams.get('state') ?? '', state)) { r.writeHead(400); return r.end() } r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', Connection: 'close' }); r.end('<!doctype html><title>Tintkite</title><body style="font:18px system-ui;display:grid;place-items:center;height:90vh">You can go back to Tintkite now.'); u.searchParams.get('error') ? rej(new Error('ChatGPT was not connected')) : res(u.searchParams) })
  })
  try {
    const u = new URL(AUTH + '/api/accounts/authorize'); u.search = new URLSearchParams({ client_id: old ?? 'dynamic_agent_client', ...(old ? {} : { agent_name_hint: 'Tintkite' }), ext_agent_host_id: S().host, scope: 'openid profile email offline_access resource.invoke chatgpt.tokens.use.direct', resource: RESOURCE, response_type: 'code', redirect_uri: uri, state, nonce, code_challenge_method: 'S256', code_challenge: b64(crypto.createHash('sha256').update(verifier).digest()) })
    if (process.env.TINTKITE_AUTH_URL) fetch(u).catch(() => {}); else await shell.openExternal(u.toString())
    const q = await back, id = q.get('client_id') ?? old; if (!id || (old && id !== old)) throw new Error('ChatGPT sign-in could not be verified'); S().clientId = id; save()
    const j = await token({ grant_type: 'authorization_code', client_id: id, code: q.get('code'), code_verifier: verifier, redirect_uri: uri }), who = await verify(j.id_token, id, nonce)
    if (!String(j.scope ?? q.get('scope') ?? '').split(' ').includes('chatgpt.tokens.use.direct')) throw new Error('Allow plan usage to design with ChatGPT')
    S().chatgpt = { access: j.access_token, refresh: j.refresh_token, until: Date.now() + (j.expires_in ?? 3600) * 1000, name: who.email ?? who.name ?? 'Signed in' }; delete S().model; offered = null; save(); return S().chatgpt.name
  } finally { pending = null; srv.close(); srv.closeAllConnections() }
}
let refreshing = null
async function access() {
  if (!S().chatgpt) throw new Error('Sign in to ChatGPT first')
  if (S().chatgpt.until - Date.now() < 60000) await (refreshing ??= token({ grant_type: 'refresh_token', client_id: S().clientId, refresh_token: S().chatgpt.refresh }).then(j => { Object.assign(S().chatgpt, { access: j.access_token, refresh: j.refresh_token ?? S().chatgpt.refresh, until: Date.now() + (j.expires_in ?? 3600) * 1000 }); save() }, e => { if (e.code === 'invalid_grant') { delete S().chatgpt; save(); throw new Error('Sign in to ChatGPT again') } throw e }).finally(() => { refreshing = null }))
  return S().chatgpt.access
}
/* The models this ChatGPT account may use, best first, as OpenAI lists them. Asked for again after each start and sign-in, never guessed. */
let offered = null
async function models(headers) {
  const r = await fetch(API + '/models', { headers }), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error?.message || 'ChatGPT did not answer. Try again.')
  const l = (j.models ?? []).filter(m => m.visibility === 'list').map(m => m.slug).filter(Boolean); if (!l.length) throw new Error('This ChatGPT account has no models to design with'); return l
}
const refused = e => /model_not_found|model.{0,60}not supported/i.test(e ?? '')
async function respond(body) {
  const headers = { Authorization: 'Bearer ' + (await access()), 'Content-Type': 'application/json' }; offered ??= await models(headers)
  for (;;) { const model = offered[0], r = await ask({ ...body, model }, headers); if (!refused(r.error)) return r; if (offered?.[0] === model) offered.shift(); if (!offered?.length) { offered = null; return r } }
}
async function ask(body, headers) {
  const r = await fetch(API + '/responses', { method: 'POST', headers, body: JSON.stringify({ ...body, store: false, stream: true }) })
  if (!r.ok) { const j = await r.json().catch(() => ({})); return { status: r.status, error: [j.error?.code, j.error?.message].filter(Boolean).join(': ') || 'ChatGPT returned an error' } }
  let buf = '', out = null; const items = [], dec = new TextDecoder()
  for await (const c of r.body) { buf += dec.decode(c, { stream: true }).replace(/\r/g, ''); let i; while ((i = buf.indexOf('\n\n')) >= 0) { const d = buf.slice(0, i).split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).trim()).join('\n'); buf = buf.slice(i + 2); if (!d || d === '[DONE]') continue; const e = JSON.parse(d); if (e.type === 'response.output_item.done') items.push(e.item); if (e.type === 'response.completed') out = e.response; if (e.type === 'response.failed' || e.type === 'response.incomplete' || e.type === 'error') { const x = e.response?.error ?? e.error ?? e; return { error: [x.code, x.message].filter(Boolean).join(': ') || 'ChatGPT stopped early' } } } }
  return out ? { status: 'completed', output: out.output?.length ? out.output : items } : { error: 'ChatGPT stopped early' }
}
async function signOut() { const c = S().chatgpt, id = S().clientId; delete S().chatgpt; offered = null; save(); if (!c) return ''; try { const d = await (await fetch(AUTH + '/.well-known/openid-configuration')).json(), r = await fetch(d.revocation_endpoint, { method: 'POST', body: new URLSearchParams({ token: c.refresh, token_type_hint: 'refresh_token', client_id: id }) }); if (!r.ok) throw 0; return '' } catch { return 'Signed out here. You can also remove Tintkite in ChatGPT settings.' } }
exports.start = () => {
  pass(); serve()
  // Only Tintkite's own page may use these channels.
  const mine = e => e.senderFrame?.url?.startsWith('canwow://app/'), on = (n, f) => ipcMain.handle(n, (e, ...a) => { if (!mine(e)) throw new Error('Not allowed'); return f(...a) })
  ipcMain.on('ai:tools', (e, t) => { if (mine(e)) tools = t }); ipcMain.on('ai:result', (e, id, r) => { if (mine(e)) waiting.get(id)?.(r) })
  on('ai:info', () => ({ url: `http://127.0.0.1:${PORT}/mcp`, token: key, error: failed, client, chatgpt: S().chatgpt?.name ?? '' })); on('ai:signin', signIn); on('ai:signout', signOut); on('ai:claude', claude.state); on('ai:claude-signin', claude.signIn); on('ai:claude-stop', claude.stop)
  on('ai:claude-send', q => claude.send({ content: q.content, session: q.session, guide: String(tools.guide) }, `http://127.0.0.1:${PORT}/mcp`, key))
  on('ai:respond', b => respond(b).catch(e => ({ error: e.message }))); on('ai:getkey', p => S().keys?.[p] ?? ''); on('ai:setkey', (p, k) => { S().keys = { ...S().keys, [p]: k || undefined }; save() })
}
exports.attach = w => { win = w }
