const { app, BrowserWindow, Menu, ipcMain, protocol, net, shell, session } = require('electron')
const fs = require('fs'), path = require('path'), { pathToFileURL } = require('url')
// The address keeps the app's first name: saved designs are filed under it, so changing it would hide them.
// A real origin (not file://) gives the page secure-context features: video encoding, GPU, storage.
protocol.registerSchemesAsPrivileged([{ scheme: 'canwow', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }])
const ai = require('./ai.cjs')
const root = path.join(__dirname, '..', 'dist')
/* Files the person opened with Tintkite from Finder or File Explorer. The page asks for them when it is ready. */
const TYPES = /\.(tintkite|canwow|daub|pdf|svg|png|jpe?g|webp|gif|avif|bmp|mp4|mov|webm|mkv|m4v)$/i; let files = []
const add = list => { files.push(...list.filter(f => TYPES.test(f) && fs.existsSync(f))); const w = BrowserWindow.getAllWindows()[0]; if (!files.length) return; if (w) { w.webContents.send('files:new'); if (!process.env.TINTKITE_HIDDEN) { if (w.isMinimized()) w.restore(); w.focus() } } else if (app.isReady()) open() }
app.on('open-file', (e, f) => { e.preventDefault(); add([f]) })
ipcMain.handle('files:take', async e => {
  if (!e.senderFrame?.url?.startsWith('canwow://app/')) throw new Error('Not allowed')
  const list = files; files = []; return Promise.all(list.map(async f => ({ name: path.basename(f), data: await fs.promises.readFile(f) })))
})
function open() {
  const w = new BrowserWindow({ show: !process.env.TINTKITE_HIDDEN, width: 1360, height: 860, minWidth: 420, minHeight: 600, autoHideMenuBar: true, backgroundColor: '#FFF4E3', webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, preload: path.join(__dirname, 'preload.cjs') } })
  w.webContents.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) shell.openExternal(url); return { action: 'deny' } })
  w.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('canwow://app/')) e.preventDefault() })
  w.webContents.once('did-finish-load', () => setTimeout(() => !w.isDestroyed() && w.setBackgroundColor('#ffffff'), 1500)); ai.attach(w); w.loadURL('canwow://app/index.html'); return w
}
if (!app.requestSingleInstanceLock()) app.quit()
else if (app.getPath('userData') === path.join(app.getPath('appData'), app.name)) require('./move.cjs').move(path.join(app.getPath('appData'), 'Canwow'), app.getPath('userData'))
app.on('second-instance', (_e, argv, cwd) => { add(argv.slice(1).map(a => path.resolve(cwd, a))); const w = BrowserWindow.getAllWindows()[0]; if (w) { if (w.isMinimized()) w.restore(); w.focus() } })
app.whenReady().then(() => {
  // The Mac menu bar is always visible, so it holds only what a person needs, not Electron's developer items.
  if (process.platform === 'darwin') Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]))
  protocol.handle('canwow', r => {
    const f = path.normalize(path.join(root, decodeURIComponent(new URL(r.url).pathname)))
    return f.startsWith(root + path.sep) ? net.fetch(pathToFileURL(f).toString()) : new Response('', { status: 404 })
  })
  session.defaultSession.setPermissionRequestHandler((_w, p, ok) => ok(['fullscreen', 'clipboard-sanitized-write', 'persistent-storage'].includes(p)))
  ai.start(); require('./link.cjs').start(); files.push(...process.argv.slice(1).map(a => path.resolve(a)).filter(f => TYPES.test(f) && fs.existsSync(f))); open(); app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) open() })
})
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
