// PSM Tasks for Windows: a desktop window onto the team's PSM Tasks server.
// - The pages and data come from the server, so app changes reach everyone as soon as they are deployed there.
// - This desktop shell updates itself from GitHub Releases (electron-updater).
// - Closing the window keeps it in the tray, so reminders and interview alerts still ring.
const { app, BrowserWindow, Tray, Menu, Notification, ipcMain, shell, dialog, nativeImage } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const ICON = path.join(__dirname, 'build', 'icon.png');
const SETTINGS = () => path.join(app.getPath('userData'), 'settings.json');
const DEFAULTS = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'app-config.json'), 'utf8')); } catch { return {}; } })();

function readSettings() {
  try { return { ...DEFAULTS, ...JSON.parse(fs.readFileSync(SETTINGS(), 'utf8')) }; } catch { return { ...DEFAULTS }; }
}
function writeSettings(s) {
  fs.mkdirSync(path.dirname(SETTINGS()), { recursive: true });
  fs.writeFileSync(SETTINGS(), JSON.stringify(s, null, 2));
}
// the server's address changed: apps that saved the old one move to the new one
const MOVED = { 'https://arung.tailaa5aa0.ts.net': 'https://nxtwaveintensive.tailaa5aa0.ts.net' };
const serverUrl = () => { const u = String(readSettings().serverUrl || process.env.PSM_SERVER_URL || '').replace(/\/+$/, ''); return MOVED[u.toLowerCase()] || u; };

let win = null, tray = null, quitting = false, toldAboutTray = false;

// one copy only: opening the shortcut again brings the window back
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => showWindow());
app.setAppUserModelId('com.psm.tasks'); // Windows notifications show the app name and icon

function showWindow() {
  if (!win) return createWindow();
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function loadSetup(error = '') {
  win.loadFile(path.join(__dirname, 'setup.html'), { query: { url: serverUrl(), error } });
}

function loadApp() {
  const url = serverUrl();
  if (!url) return loadSetup();
  win.loadURL(url).catch(() => {});
}

function createWindow() {
  win = new BrowserWindow({
    width: 1320, height: 880, minWidth: 380, minHeight: 560,
    title: 'PSM Tasks', icon: ICON, backgroundColor: '#0e1a2e', show: false, autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, backgroundThrottling: false },
  });
  win.once('ready-to-show', () => win.show());

  // Server not reachable (PC off, no internet, wrong address): show the setup page with the reason and a retry.
  win.webContents.on('did-fail-load', (e, code, desc, url, isMain) => {
    if (isMain && code !== -3 && !String(url).startsWith('file:')) loadSetup(`Could not reach ${serverUrl()} (${desc}).`);
  });

  // Links to other sites (Notion, Google Docs, WhatsApp) open in the normal browser; the app's own pages stay here.
  win.webContents.setWindowOpenHandler(({ url }) => {
    const own = serverUrl() && url.startsWith(serverUrl());
    if (own) return { action: 'allow', overrideBrowserWindowOptions: { icon: ICON, autoHideMenuBar: true } };
    shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (serverUrl() && !url.startsWith(serverUrl()) && !url.startsWith('file:')) { e.preventDefault(); shell.openExternal(url); }
  });

  // Closing hides to the tray so reminders keep coming; quit from the tray menu.
  win.on('close', (e) => {
    if (quitting) return;
    e.preventDefault();
    win.hide();
    if (!toldAboutTray) {
      toldAboutTray = true;
      new Notification({ title: 'PSM Tasks is still running', body: 'Reminders and interview alerts keep coming. Open it again from the tray icon, or quit from there.', icon: ICON }).show();
    }
  });

  loadApp();
}

function createTray() {
  const img = nativeImage.createFromPath(ICON).resize({ width: process.platform === 'darwin' ? 18 : 16, height: process.platform === 'darwin' ? 18 : 16 });
  tray = new Tray(img);
  tray.setToolTip('PSM Tasks');
  tray.on('click', showWindow);
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open PSM Tasks', click: showWindow },
    { label: 'Reload', click: () => { showWindow(); loadApp(); } },
    { label: 'Change server address', click: () => { showWindow(); loadSetup(); } },
    { label: 'Check for updates', click: () => checkUpdates(true) },
    { type: 'separator' },
    { label: `Version ${app.getVersion()}`, enabled: false },
    { label: 'Quit', click: () => { quitting = true; app.quit(); } },
  ]));
}

// ---------- messages from the pages (preload.js) ----------
ipcMain.handle('psm:get-server', () => serverUrl());
ipcMain.handle('psm:set-server', async (e, url) => {
  let u = String(url || '').trim();
  if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
  try {
    const res = await fetch(`${u.replace(/\/+$/, '')}/api/version`, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    await res.json();
  } catch (err) {
    return { ok: false, error: `That address did not answer as a PSM Tasks server (${err.message}).` };
  }
  writeSettings({ ...readSettings(), serverUrl: u.replace(/\/+$/, '') });
  loadApp();
  return { ok: true };
});
ipcMain.on('psm:retry', () => loadApp());
// A reminder / interview alert arrived: Windows notification; clicking it opens that page.
ipcMain.on('psm:notify', (e, { title, body, url }) => {
  const n = new Notification({ title: String(title || 'PSM Tasks'), body: String(body || '').slice(0, 300), icon: ICON });
  n.on('click', () => { showWindow(); if (url) win.webContents.send('psm:navigate', url); });
  n.show();
  if (win && !win.isFocused()) win.flashFrame(true);
});
ipcMain.on('psm:focus', () => showWindow());

// ---------- self-update from GitHub Releases ----------
let updater = null;
function checkUpdates(manual = false) {
  // macOS lets an app replace itself only when it is signed with a paid Apple Developer ID; the free Mac build
  // does not self-update (its pages still update from the server). New versions: download the .dmg again.
  if (process.platform === 'darwin') {
    if (manual) {
      dialog.showMessageBox({ message: 'On Mac, download the newest .dmg from the PSM Tasks download page to update the app window.', detail: 'Everything inside the app (pages and features) already updates by itself.', buttons: ['Open download page', 'OK'] })
        .then((r) => r.response === 0 && shell.openExternal('https://github.com/arunkumargopidinne/psm-tasks-desktop/releases/latest'));
    }
    return;
  }
  if (!app.isPackaged) {
    if (manual) dialog.showMessageBox({ message: 'Updates are checked only in the installed app.' });
    return;
  }
  if (!updater) {
    updater = require('electron-updater').autoUpdater;
    updater.autoDownload = true;
    updater.autoInstallOnAppQuit = true;
    updater.on('update-downloaded', async (info) => {
      const r = await dialog.showMessageBox({
        type: 'info', buttons: ['Restart now', 'Later'], defaultId: 0, cancelId: 1,
        title: 'PSM Tasks update', message: `PSM Tasks ${info.version} is ready.`, detail: 'Restart to finish updating (takes a few seconds). If you choose Later, it installs when you quit.',
      });
      if (r.response === 0) { quitting = true; updater.quitAndInstall(true, true); }
    });
    if (manual) {
      updater.on('update-not-available', () => dialog.showMessageBox({ message: `You have the latest version (${app.getVersion()}).` }));
      updater.on('error', (err) => dialog.showMessageBox({ type: 'warning', message: 'Could not check for updates.', detail: String(err?.message || err) }));
    }
  }
  updater.checkForUpdates().catch(() => {});
}

app.whenReady().then(() => {
  createTray();
  createWindow();
  setTimeout(() => checkUpdates(false), 10_000);
  setInterval(() => checkUpdates(false), 4 * 3600_000);
  // smoke test for the build: PSM_SMOKE=1 prints what loaded, then quits
  if (process.env.PSM_SMOKE) {
    win.webContents.once('did-finish-load', async () => {
      const title = await win.webContents.executeJavaScript('document.title + " | desktop=" + !!window.psmDesktop').catch((e) => String(e));
      console.log(`SMOKE loaded ${win.webContents.getURL()} -> ${title}`);
      quitting = true;
      app.quit();
    });
  }
});
app.on('before-quit', () => { quitting = true; });
// Mac: clicking the Dock icon brings the window back (it is hidden when closed)
app.on('activate', () => showWindow());
app.on('window-all-closed', (e) => e.preventDefault?.());
