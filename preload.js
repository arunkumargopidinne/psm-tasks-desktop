// Bridge between the PSM Tasks pages and Windows (notifications, focus, server address). Nothing else is exposed.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('psmDesktop', {
  isDesktop: true,
  notify: (n) => ipcRenderer.send('psm:notify', { title: n?.title, body: n?.body, url: n?.url }),
  focus: () => ipcRenderer.send('psm:focus'),
  getServer: () => ipcRenderer.invoke('psm:get-server'),
  setServer: (url) => ipcRenderer.invoke('psm:set-server', url),
  retry: () => ipcRenderer.send('psm:retry'),
  onNavigate: (cb) => ipcRenderer.on('psm:navigate', (e, url) => cb(url)),
});
