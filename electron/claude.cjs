/* Claude on the person's own plan, inside Tintkite's chat. Tintkite runs the Claude Code they installed, unmodified, and hands it
   Tintkite's design tools and nothing else: no files, no commands, no other connections. Signing in happens in Anthropic's own
   window. Tintkite never sees the login. */
const { app, shell } = require('electron')
const { execFile, spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path')
const win = process.platform === 'win32', home = os.homedir()
const PLACES = win ? [path.join(home, '.local', 'bin', 'claude.exe'), path.join(process.env.LOCALAPPDATA ?? home, 'Microsoft', 'WinGet', 'Links', 'claude.exe')] : [path.join(home, '.local/bin/claude'), '/opt/homebrew/bin/claude', '/usr/local/bin/claude', path.join(home, '.claude/local/claude')]
const find = () => (process.env.TINTKITE_CLAUDE ? [process.env.TINTKITE_CLAUDE] : [...PLACES, ...(process.env.PATH ?? '').split(path.delimiter).map(d => path.join(d, win ? 'claude.exe' : 'claude'))]).find(f => { try { return fs.statSync(f).isFile() } catch { return false } })
const ask = (args, timeout) => new Promise(r => { const f = find(); if (!f) return r(null); execFile(f, args, { cwd: app.getPath('userData'), timeout, windowsHide: true }, (e, out) => r({ ok: !e, out: String(out) })) })
exports.state = async () => { if (!find()) return 'missing'; const r = await ask(['auth', 'status'], 15000); try { return JSON.parse(r.out).loggedIn ? 'ready' : 'signedout' } catch { return 'signedout' } }
exports.signIn = async () => { if (!find()) { await shell.openExternal('https://claude.com/product/claude-code'); return 'missing' } await ask(['auth', 'login'], 300000); return exports.state() }
let job = null
exports.stop = () => job?.kill()
exports.send = ({ content, session, guide }, url, token) => new Promise(res => {
  const f = find(); if (!f) return res({ error: 'Claude Code is not installed.' }); job?.kill()
  // The connection secret goes in a private file, not on the command line where other programs could read it.
  const dir = app.getPath('userData'), cfg = path.join(dir, 'claude-tools.json'); fs.writeFileSync(cfg, JSON.stringify({ mcpServers: { tintkite: { type: 'http', url, headers: { Authorization: 'Bearer ' + token } } } }), { mode: 0o600 })
  const p = (job = spawn(f, ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--tools', '', '--strict-mcp-config', '--mcp-config', cfg, '--allowedTools', 'mcp__tintkite', '--setting-sources', '', '--system-prompt', guide, ...(session ? ['--resume', session] : [])], { cwd: dir, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] }))
  let buf = '', err = '', id = session, end = null; const line = l => { try { const m = JSON.parse(l); if (m.session_id) id = m.session_id; if (m.type === 'result') end = m } catch {} }
  p.stdout.setEncoding('utf8').on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { line(buf.slice(0, i)); buf = buf.slice(i + 1) } }); p.stderr.on('data', d => { err = (err + d).slice(-2000) }); p.stdin.on('error', () => {}); p.stdin.end(JSON.stringify({ type: 'user', message: { role: 'user', content } }) + '\n')
  p.on('error', e => res({ error: e.message })); p.on('close', () => { if (job === p) job = null; if (buf) line(buf); end && !end.is_error ? res({ text: end.result, session: id }) : res({ error: String(end?.result || err.trim() || 'Claude stopped early.').slice(0, 300), session: id }) })
})
app.on('will-quit', () => job?.kill())
