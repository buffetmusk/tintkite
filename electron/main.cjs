const { app, BrowserWindow, Menu, protocol, net, shell, session } = require('electron')
const path = require('path'), { pathToFileURL } = require('url')
// A real origin (not file://) gives the page secure-context features: video encoding, GPU, storage.
protocol.registerSchemesAsPrivileged([{ scheme: 'canwow', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }])
const ai = require('./ai.cjs')
const root = path.join(__dirname, '..', 'dist')
function open() {
  const w = new BrowserWindow({ show: !process.env.CANWOW_HIDDEN, width: 1360, height: 860, minWidth: 420, minHeight: 600, autoHideMenuBar: true, backgroundColor: '#ffffff', webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, preload: path.join(__dirname, 'preload.cjs') } })
  w.webContents.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) shell.openExternal(url); return { action: 'deny' } })
  w.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('canwow://app/')) e.preventDefault() })
  ai.attach(w); w.loadURL('canwow://app/index.html'); return w
}
if (!app.requestSingleInstanceLock()) app.quit()
app.on('second-instance', () => { const w = BrowserWindow.getAllWindows()[0]; if (w) { if (w.isMinimized()) w.restore(); w.focus() } })
app.whenReady().then(() => {
  // The Mac menu bar is always visible, so it holds only what a person needs, not Electron's developer items.
  if (process.platform === 'darwin') Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]))
  protocol.handle('canwow', r => {
    const f = path.normalize(path.join(root, decodeURIComponent(new URL(r.url).pathname)))
    return f.startsWith(root + path.sep) ? net.fetch(pathToFileURL(f).toString()) : new Response('', { status: 404 })
  })
  session.defaultSession.setPermissionRequestHandler((_w, p, ok) => ok(['fullscreen', 'clipboard-sanitized-write', 'persistent-storage'].includes(p)))
  ai.start(); open(); app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) open() })
})
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
