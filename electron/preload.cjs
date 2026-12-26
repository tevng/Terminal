const { contextBridge, ipcRenderer } = require('electron');
function setUnread(count) {
  if (!Number.isSafeInteger(count) || count < 0) return;
  let icon = null;
  if (count && process.platform === 'win32') {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#cf2546';
    ctx.beginPath();
    ctx.arc(32, 32, 31, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'white';
    ctx.font = 'bold ' + (count > 99 ? 32 : count > 9 ? 42 : 50) + 'px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    const text = count > 99 ? '99+' : String(count);
    const metrics = ctx.measureText(text);
    ctx.fillText(text, 32, 32 + (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2, 56);
    icon = canvas.toDataURL();
  }
  ipcRenderer.send('terminal:unread', count, icon);
}
contextBridge.exposeInMainWorld('silk', {
  setUnread,
  openReaderLink:(id,value,base)=>ipcRenderer.invoke('reader:open-link',id,value,base),
  filesWindow: (id,folder) => ipcRenderer.invoke('files:window',id,folder),
  filesRoot: () => ipcRenderer.invoke('files:root'),
  filesChooseRoot: () => ipcRenderer.invoke('files:choose-root'),
  terminalReady: () => ipcRenderer.invoke('terminal:ready'),
  connectLaunch: (token,size) => ipcRenderer.invoke('terminal:connect-launch',token,size),
  appInfo: () => ipcRenderer.invoke('app:info'),
  connect: (profile, size) => ipcRenderer.invoke('ssh:connect', profile, size),
  startLocal: (id, size) => ipcRenderer.invoke('local:start', id, size),
  answerAuth: (requestId, answers) => ipcRenderer.invoke('ssh:auth-response',requestId,answers),
  restoreInputFocus: () => ipcRenderer.invoke('input:restore-focus'),
  close: id => ipcRenderer.invoke('terminal:close', id),
  input: (id, data, binary) => ipcRenderer.send('terminal:input', id, data, binary),
  resize: (id, cols, rows) => ipcRenderer.send('terminal:resize', id, cols, rows),
  ack: (id, seq) => ipcRenderer.send('terminal:ack', id, seq),
  chooseKey: () => ipcRenderer.invoke('key:choose'),
  listConfig: () => ipcRenderer.invoke('config:list'),
  readClipboard: () => ipcRenderer.invoke('clipboard:read'),
  writeClipboard: text => ipcRenderer.invoke('clipboard:write', text),
  loadSettings: () => ipcRenderer.invoke('settings:load'),
  saveSettings: data => ipcRenderer.invoke('settings:save', data),
  onEvent: fn => { const listener = (_event, payload) => fn(payload); ipcRenderer.on('terminal:event', listener); return () => ipcRenderer.removeListener('terminal:event', listener); }
});
