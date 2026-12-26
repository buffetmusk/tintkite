/* Opens a web address the person typed in the chat, so the assistant can read it. No cookies, no scripts, public sites only:
   a page must not be able to bounce Tintkite onto a router or another program on this computer. */
const { ipcMain } = require('electron'), dns = require('dns').promises, net = require('net')
const local = ip => { if (ip.startsWith('::ffff:')) ip = ip.slice(7); if (net.isIPv6(ip)) return !/^[23]/.test(ip); const [a, b] = ip.split('.').map(Number); return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)) }
const allowed = async u => { if (!/^https?:$/.test(u.protocol)) return false; const h = u.hostname.replace(/^\[|\]$/g, ''), l = net.isIP(h) ? [{ address: h }] : await dns.lookup(h, { all: true }); return l.length > 0 && l.every(x => !local(x.address)) }
async function open(address) {
  let u = new URL(address), stop = AbortSignal.timeout(15000)
  for (let hop = 0; hop < 6; hop++) {
    if (!(await allowed(u)) && process.env.TINTKITE_LINK_TEST !== u.origin) throw new Error('That is not a public web address')
    const r = await fetch(u, { redirect: 'manual', signal: stop, headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Tintkite)', Accept: 'text/html,image/*,*/*' } }), to = r.headers.get('location')
    if (r.status >= 300 && r.status < 400 && to) { await r.body?.cancel(); u = new URL(to, u); continue }
    if (!r.ok) throw new Error('That page did not open')
    const parts = []; let n = 0; for await (const c of r.body) { n += c.length; if (n > 15e6) throw new Error('That file is too large'); parts.push(c) }
    return { type: (r.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase(), data: new Uint8Array(Buffer.concat(parts)), url: u.href }
  }
  throw new Error('That page did not open')
}
exports.start = () => ipcMain.handle('link', (e, u) => { if (!e.senderFrame?.url?.startsWith('canwow://app/')) throw new Error('Not allowed'); return open(String(u)).catch(x => ({ error: /^That/.test(x.message) ? x.message : 'That page did not open' })) })
