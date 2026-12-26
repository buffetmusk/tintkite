// The real desktop shell: loads, saves across a restart, finds a photo, removes its background.
import { _electron } from 'playwright'
import assert from 'assert/strict'
import { fileURLToPath } from 'url'
import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
const dir = mkdtempSync(tmpdir() + '/tintkite-'), shots = fileURLToPath(new URL('./shots/', import.meta.url))
const open = async () => { const a = await _electron.launch({ args: ['.', '--user-data-dir=' + dir], env: { ...process.env, TINTKITE_HIDDEN: '1', TINTKITE_PORT: '47993' } }), p = await a.firstWindow(); p.on('console', m => m.type() === 'error' && console.log('console:', m.text().slice(0, 300))); await p.getByRole('button', { name: 'New design' }).waitFor(); return [a, p] }
let [a, p] = await open()
await p.getByRole('button', { name: 'New design' }).click(); await p.getByRole('button', { name: 'Square post' }).click(); await p.locator('.insp').waitFor()
await p.getByRole('button', { name: 'Media' }).click(); await p.getByLabel('Search free photos').fill('dog portrait'); await p.keyboard.press('Enter'); await p.locator('.photos img').first().waitFor({ timeout: 25000 })
await p.waitForTimeout(1500); await p.locator('.photos button:visible').first().click(); await p.waitForFunction(() => tintkite.objects.length === 1, null, { timeout: 30000 }); console.log('PASS photo search'); await p.screenshot({ path: shots + 'desk-photo.png' })
const t = Date.now(); await p.getByRole('button', { name: 'Remove background' }).click(); await p.getByRole('button', { name: 'Add page' }).click(); // leaving the page must not lose the result
 await p.waitForFunction(() => /removed|internet/.test(document.querySelector('.toast').textContent), null, { timeout: 280000 })
const msg = await p.locator('.toast').textContent(); await p.screenshot({ path: shots + 'desk-cut.png' }); console.log(msg, Date.now() - t + 'ms'); assert.match(msg, /^Background removed/); const clear = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 100; const g = c.getContext('2d'); g.drawImage(tintkite.objects[0]._originalElement, 0, 0, 100, 100); const d = g.getImageData(0, 0, 100, 100).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] < 30) n++; return n / 100 }); assert.ok(clear > 5, 'cleared ' + clear + '%'); console.log('PASS cut-out, ' + clear + '% cleared')
await p.getByRole('button', { name: 'All designs' }).click(); await p.locator('.home').waitFor(); await a.close(); [a, p] = await open(); await p.getByRole('heading', { name: 'Yours' }).waitFor(); console.log('PASS survives restart'); await a.close()
