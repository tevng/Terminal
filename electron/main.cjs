const { app, nativeImage, BrowserWindow, ipcMain, dialog, session, clipboard, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const { pathToFileURL } = require('node:url');
const { Sessions, validateProfile } = require('./ssh.cjs');
const { LocalSessions, defaultLocalShell } = require('./local.cjs');
const { launchMode, userTasks } = require('./launch.cjs');
const { randomUUID } = require('node:crypto');
const { FileWindows } = require('./files-window.cjs');
const { ConfigStore } = require('./config.cjs');
const { defaultLocale, normalizeLocale, translate } = require('../i18n/index.cjs');
const {existsSync}=require('node:fs');
const legacyData=['Silk Terminal','silk-ssh-terminal'].map(name=>path.join(app.getPath('appData'),name)).find(existsSync);
app.setPath('userData',process.env.SILK_USER_DATA || legacyData || path.join(app.getPath('appData'),'Terminal'));
app.setName('Terminal');
if(process.platform==='win32')app.setAppUserModelId('local.terminal.ssh');
let win, ssh, local, files;
let cacheRoot, quitting = false, terminalReady = false;
const launchRequests = new Map();
const initialMode = launchMode(process.argv);
const primaryInstance = app.requestSingleInstanceLock({mode:initialMode});
if (!primaryInstance) app.exit(0);
app.on('second-instance', (_event, argv, _cwd, data) => {
  runtimeReady.then(() => data?.mode === 'files' || (!data?.mode && launchMode(argv) === 'files') ? files.open() : openTerminalWindow()).catch(console.error);
});
let locale = defaultLocale;
const t = (key, values) => translate(locale, key, values);
const authRequests=new Map();
function sendTerminal(payload) {
  if (win && !win.isDestroyed() && !win.webContents.isCrashed()) win.webContents.send('terminal:event', payload);
}
function requestAuth(details) {
  return new Promise((resolve,reject)=>{
    if(!win || win.isDestroyed())return reject(Error(t('auth.windowClosed')));
    const requestId=require('node:crypto').randomUUID();
    const timer=setTimeout(()=>{authRequests.delete(requestId);sendTerminal({id:details.id,type:'auth-cancel',requestId});reject(Error(t('auth.timedOut')));},120000);
    authRequests.set(requestId,{id:details.id,resolve,reject,timer});
    sendTerminal({...details,type:'auth',requestId});
  });
}
const keyGrants = new Set();
const configStore = new ConfigStore({ home: process.env.SILK_SSH_HOME || undefined, t });
const indexURL = pathToFileURL(path.join(__dirname, '../dist/index.html')).href;
const storePath = () => path.join(app.getPath('userData'), 'settings.json');
const hostsPath = () => path.join(app.getPath('userData'), 'known-hosts.json');
async function readJSON(file, fallback) { try { return JSON.parse(await fs.readFile(file, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return fallback; throw Error(t('settings.readFailed', { reason: e.message })); } }
async function writeJSON(file, data) { await fs.mkdir(path.dirname(file), { recursive: true }); await fs.writeFile(file + '.tmp', JSON.stringify(data, null, 2), { mode: 0o600 }); await fs.rename(file + '.tmp', file); }
function trusted(event) { if (!win || event.sender !== win.webContents || event.senderFrame?.url !== indexURL) throw Error(t('settings.untrustedIpc')); }
function handle(name, fn) { ipcMain.handle(name, (event, ...args) => { trusted(event); return fn(...args); }); }
function updateBadge(count, icon) {
  if (process.platform === 'win32') {
    if (win && !win.isDestroyed()) win.setOverlayIcon(count ? nativeImage.createFromDataURL(icon) : null,
      count ? t('terminal.unread', {count}) : '');
  } else app.setBadgeCount(count);
}
ipcMain.on('terminal:unread', (event, count, icon) => {
  if (!win || win.isDestroyed() || event.sender !== win.webContents || event.senderFrame?.url !== indexURL) return;
  if (!Number.isSafeInteger(count) || count < 0) return;
  if (count && process.platform === 'win32' && (typeof icon !== 'string' || icon.length > 32768 || !icon.startsWith('data:image/png;base64,'))) return;
  updateBadge(count, icon);
});
function checkSessionLimit() {
  if (ssh.items.size + local.items.size >= 24) throw Error(t('terminal.sessionLimit'));
}
function sessionManager(id) {
  return typeof id === 'string' && id.startsWith('local:') ? local : ssh;
}
let verification = Promise.resolve();
function verify(profile, fingerprint, parent = win) {
  const next = verification.then(async () => {
    if (!parent || parent.isDestroyed()) return false;
    const hosts = await readJSON(hostsPath(), {}), host = `[${profile.host}]:${profile.port}`;
    if (hosts[host] === fingerprint) return true;
    const changed = Boolean(hosts[host]);
    const result = await dialog.showMessageBox(parent, {
      type: changed ? 'warning' : 'question', title: t(changed ? 'ssh.hostChanged' : 'ssh.verifyHost'),
      message: `${host}\nSHA256:${Buffer.from(fingerprint, 'hex').toString('base64').replace(/=+$/, '')}`,
      detail: t(changed ? 'ssh.changedHostDetail' : 'ssh.firstHostDetail'),
      buttons: [t('ssh.cancelConnection'), t(changed ? 'ssh.updateHost' : 'ssh.trustHost')], defaultId: 0, cancelId: 0, noLink: true
    });
    if (result.response !== 1) return false;
    hosts[host] = fingerprint; await writeJSON(hostsPath(), hosts); return true;
  });
  verification = next.catch(() => {}); return next;
}
function reportWindowFocus() {
  if (win && !win.isDestroyed()) sendTerminal({type:'window-focus', focused:win.isFocused() && win.isVisible() && !win.isMinimized()});
}
async function openTerminalWindow() {
  if(win && !win.isDestroyed()){if(win.isMinimized())win.restore();win.show();win.focus();return;}
  terminalReady = false;
  win = new BrowserWindow({ width: 1360, height: 880, minWidth: 860, minHeight: 560, backgroundColor: '#101318', title: 'Terminal', icon:path.join(__dirname,'../dist/terminal.ico'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false } });
  win.setMenuBarVisibility(false);
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', event => event.preventDefault());
  const target = win;
  for (const event of ['focus','blur','minimize','restore','show','hide']) target.on(event, reportWindowFocus);
  const closeSessions = () => { updateBadge(0); local.closeAll(); ssh.closeAll(); };
  target.webContents.on('render-process-gone', closeSessions);
  target.on('closed', () => {closeSessions();terminalReady=false;launchRequests.clear();});
  await target.loadURL(indexURL);
}
function pendingLaunches() {
  return [...launchRequests].filter(([,request])=>!request.dispatched).map(([token,request]) => {request.dispatched=true;return {token,profile:{host:request.profile.host,port:request.profile.port,username:request.profile.username,auth:request.profile.auth,name:request.profile.host+' · '+request.folder,cwd:request.folder}};});
}
async function openDirectoryTerminal(profile, folder) {
  if(launchRequests.size>=24)throw Error(t('terminal.sessionLimit'));
  if(profile.auth==='key')keyGrants.add(profile.keyPath);
  const token=randomUUID();launchRequests.set(token,{profile,folder});
  await openTerminalWindow();
  if(terminalReady)for(const request of pendingLaunches())sendTerminal({type:'launch-directory',...request});
}
async function connectSSH(p, size, directory) {
  if(p?.auth==='config') {
    if(typeof p.host!=='string' || p.host.length>253)throw Error(t('ssh.invalidAlias'));
    await configStore.load();
    const plan=configStore.plan(p.host).map(hop=>({...hop,auth:'config',password:String(p.password||''),passphrase:String(p.passphrase||'')}));
    checkSessionLimit();return ssh.connect({...plan.at(-1),plan},size,false,directory);
  }
  checkSessionLimit();
  return ssh.connect({host:p.host,port:p.port,username:p.username,auth:p.auth,keyPath:p.keyPath,password:p.password,passphrase:p.passphrase},size,false,directory);
}
const runtimeReady = app.whenReady().then(async () => {
  const initialSettings = await readJSON(storePath(), {});
  locale = normalizeLocale(initialSettings.locale);
  cacheRoot = initialSettings.fileCacheRoot || path.join(app.getPath('userData'), 'file-cache');
  session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  handle('app:info', () => ({ version: app.getVersion(), defaultShell: defaultLocalShell() }));
  local = new LocalSessions({ send: sendTerminal, t });
  ssh = new Sessions({ send: payload => {
    if(payload.type==='closed')for(const [requestId,request]of authRequests)if(request.id===payload.id){clearTimeout(request.timer);authRequests.delete(requestId);request.reject(Error(t('auth.sessionClosed')));}
    sendTerminal(payload);
  }, verify,requestAuth,t,
    agent: process.env.SSH_AUTH_SOCK || (process.platform === 'win32' ? '\\\\.\\pipe\\openssh-ssh-agent' : undefined),
    readKey: async (file, fromConfig=false) => { if (!fromConfig && !keyGrants.has(file)) throw Error(t('ssh.keyPermission')); const stat = await fs.stat(file); if (!stat.isFile() || stat.size > 1024 * 1024) throw Error(t('ssh.invalidKey')); return fs.readFile(file); }
  });
  files = new FileWindows({ cacheRoot, configStore, verify, readSettings: () => readJSON(storePath(), {}), t, openTerminal: openDirectoryTerminal });
  handle('files:window', async (id,folder) => {
    if(id===undefined)return files.open();
    const session=ssh.items.get(id);if(!session?.ready||session.closed)throw Error(t('auth.sessionClosed'));
    if(folder!==undefined&&folder!==null&&(typeof folder!=='string'||!folder.startsWith('/')||folder.includes('\0')||Buffer.byteLength(folder)>8192))throw Error('Invalid remote directory');
    await files.openFromTerminal(id,structuredClone(session.connectionProfile),folder||'.');
  });
  handle('reader:open-link',async (id,value,base)=>{
    const link=require('./reader-links.cjs').readerLink(value);if(!link)throw Error(t('reader.blockedLink'));
    if(link.kind==='web')return shell.openExternal(link.url);
    const session=ssh.items.get(id);if(!session?.ready||session.closed)throw Error(t('reader.needSSH'));
    const profile=session.connectionProfile;
    if(link.host&&!['localhost',profile.host,profile.alias,profile.plan?.at(-1)?.alias].filter(Boolean).some(host=>host.toLowerCase()===link.host.toLowerCase()))throw Error(t('reader.wrongHost'));
    if(base!=null&&(typeof base!=='string'||!base.startsWith('/')||base.includes('\0')||base.length>8192))throw Error('Invalid remote base');
    const remote=link.path.startsWith('/')||link.path.startsWith('~/')?link.path:path.posix.join(base||'.',link.path);
    return files.openFromTerminal(id,structuredClone(profile),remote,'open-target');
  });
  handle('files:root', () => cacheRoot);
  handle('files:choose-root', async () => {
    const result = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'], defaultPath: cacheRoot });
    return result.canceled ? null : result.filePaths[0];
  });
  handle('config:list',()=>configStore.list());
  handle('input:restore-focus',async()=>{
    if(!win.isFocused())return false;
    const contents=win.webContents;
    // A DOM textarea may be focused while the Windows text input client still
    // carries the previous password field's IME-disabled state. Reattach the
    // native view after Blink has focused a regular text input.
    win.blurWebView();
    await new Promise(resolve=>setImmediate(resolve));
    if(win.isDestroyed() || !win.isFocused() || contents.isDestroyed())return false;
    win.focusOnWebView();return true;
  });
  handle('ssh:auth-response',(requestId,answers)=>{
    const request=authRequests.get(requestId);if(!request)return;
    if(answers!==null && (!Array.isArray(answers)||answers.length>16||answers.some(s=>typeof s!=='string'||s.length>4096)))throw Error(t('auth.invalidResponse'));
    clearTimeout(request.timer);authRequests.delete(requestId);
    if(answers===null)request.reject(Error(t('auth.cancelled')));else request.resolve(answers);
  });
  handle('ssh:connect', (p, size) => connectSSH(p, size));
  handle('terminal:ready', () => {terminalReady=true;reportWindowFocus();return pendingLaunches();});
  handle('terminal:connect-launch', (token,size) => {
    const request=launchRequests.get(token);if(!request)throw Error('Terminal launch request expired');
    launchRequests.delete(token);return connectSSH(request.profile,size,request.folder);
  });
  handle('local:start', (id, size) => {
    checkSessionLimit();
    local.start(id, size);
  });
  handle('terminal:close', id => sessionManager(id).close(id));
  for (const action of ['input', 'resize', 'ack']) {
    ipcMain.on(`terminal:${action}`, (event, id, ...args) => {
      try { trusted(event); sessionManager(id)[action](id, ...args); } catch {}
    });
  }
  handle('key:choose', async () => {
    const r = await dialog.showOpenDialog(win, { title: t('ssh.chooseKey'), properties: ['openFile'] });
    if (r.canceled) return null; keyGrants.add(r.filePaths[0]); return r.filePaths[0];
  });
  handle('clipboard:read', async () => { const text=await clipboard.readText(); if (Buffer.byteLength(text)>1024*1024) throw Error(t('clipboard.pasteLimit')); return text; });
  handle('clipboard:write', async text => { if (typeof text !== 'string' || Buffer.byteLength(text)>1024*1024) throw Error(t('clipboard.copyLimit')); await clipboard.writeText(text); });
  handle('settings:load', async () => {
    const data = await readJSON(storePath(), { profiles: [], appearance: {} });
    locale = normalizeLocale(data.locale);
    return { ...data, locale };
  });
  let saving = Promise.resolve();
  handle('settings:save', data => {
    if (!data || !Array.isArray(data.profiles) || data.profiles.length > 100) throw Error(t('settings.invalid'));
    const profiles = data.profiles.map(p => ({ ...validateProfile(p, t), name: String(p.name || '').slice(0, 80), auth: ['key', 'agent', 'password','config'].includes(p.auth) ? p.auth : 'key' }));
    const appearance = data.appearance || {};
    if (JSON.stringify(appearance).length > 20000) throw Error(t('settings.tooLarge'));
    const nextLocale = normalizeLocale(data.locale);
    saving = saving.catch(() => {}).then(async () => {
      const fileCacheRoot = typeof data.fileCacheRoot === 'string' && path.isAbsolute(data.fileCacheRoot) ? data.fileCacheRoot : cacheRoot;
      await writeJSON(storePath(), { profiles, appearance, locale: nextLocale, fileCacheRoot });
      locale = nextLocale;
      if(process.platform==='win32'&&!process.env.SILK_USER_DATA)app.setUserTasks(userTasks(process.execPath,app.getAppPath(),app.isPackaged,t));
    });
    return saving;
  });
  if(process.platform==='win32' && !process.env.SILK_USER_DATA)app.setUserTasks(userTasks(process.execPath,app.getAppPath(),app.isPackaged,t));
  if(initialMode==='files')await files.open();else await openTerminalWindow();
});
app.on('window-all-closed', () => app.quit());

app.on('before-quit', event => {
  if (quitting || !files) return;
  event.preventDefault();
  local?.closeAll(); ssh?.closeAll();
  files.cleanup().then(() => { quitting = true; app.quit(); }, async error => {
    await dialog.showMessageBox({ type: 'error', message: 'Terminal cache cleanup failed', detail: error.message });
    quitting = true; app.quit();
  });
});
