// Collects the licence text of every package that ships inside Tintkite into public/licenses.txt.
import { execFileSync } from 'child_process'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'fs'
const dirs = [...new Set(execFileSync('npm', ['ls', '--omit=dev', '--all', '--parseable'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split('\n').slice(1))], out = [], kinds = {}, missing = []
for (const d of dirs.sort()) {
  if (!existsSync(d + '/package.json')) continue
  const p = JSON.parse(readFileSync(d + '/package.json', 'utf8')), lic = typeof p.license === 'string' ? p.license : p.license?.type ?? p.licenses?.[0]?.type ?? 'UNKNOWN', f = readdirSync(d).filter(n => /^(licen[cs]e|copying|notice)/i.test(n))
  ;(kinds[lic] ??= []).push(p.name); if (!f.length) missing.push(p.name + ' ' + lic)
  out.push(`${p.name} ${p.version}\nLicence: ${lic}\n\n${f.map(n => { try { return readFileSync(d + '/' + n, 'utf8').trim() } catch { return '' } }).join('\n\n')}`)
}
writeFileSync('public/licenses.txt', `Tintkite is MIT licensed. It includes these open-source packages.\n\n${out.join('\n\n' + '-'.repeat(72) + '\n\n')}\n`)
for (const [k, v] of Object.entries(kinds)) console.log(k, v.length, /^(MIT|ISC|Apache-2.0|BSD|0BSD|OFL)/.test(k) ? '' : v.join(', ')); console.log('no licence file:', missing.join('; '))
