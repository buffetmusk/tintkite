const { contextBridge, ipcRenderer: ipc } = require('electron')
contextBridge.exposeInMainWorld('tintkiteDesktop', { link: u => ipc.invoke('link', u), files: { take: () => ipc.invoke('files:take'), onNew: f => ipc.on('files:new', () => f()) }, ai: {
  info: () => ipc.invoke('ai:info'), tools: t => ipc.send('ai:tools', t), signIn: () => ipc.invoke('ai:signin'), signOut: () => ipc.invoke('ai:signout'), respond: b => ipc.invoke('ai:respond', b),
  claude: () => ipc.invoke('ai:claude'), claudeSignIn: () => ipc.invoke('ai:claude-signin'), claudeSend: q => ipc.invoke('ai:claude-send', q), claudeStop: () => ipc.invoke('ai:claude-stop'),
  getKey: p => ipc.invoke('ai:getkey', p), setKey: (p, k) => ipc.invoke('ai:setkey', p, k), onStatus: f => ipc.on('ai:status', () => f()),
  onCall: f => ipc.on('ai:call', async (_e, id, name, args) => { let r; try { r = await f(name, args) } catch (x) { r = { text: String(x && x.message), error: true } } ipc.send('ai:result', id, r) }),
} })
