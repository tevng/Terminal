const { accessSync, constants, statSync } = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { dimensions } = require('./ssh.cjs');
const { english } = require('../i18n/index.cjs');

const windows = process.platform === 'win32';

function executable(file) {
  try {
    accessSync(file, constants.X_OK);
    return statSync(file).isFile();
  } catch {
    return false;
  }
}

function defaultLocalShell(platform=process.platform) {
  return platform==='win32'?'cmd':platform==='darwin'?'zsh':'bash';
}
function localCommand({platform=process.platform,env=process.env,isExecutable=executable,t=english}={}) {
  const shell=defaultLocalShell(platform);
  if(platform==='win32'){
    const file=path.win32.join(env.SystemRoot||'C:\\Windows','System32','cmd.exe');
    if(!isExecutable(file))throw Error(t('local.missingCmd'));
    return {file,args:[]};
  }
  const directories=(env.PATH||'/usr/bin:/bin').split(path.posix.delimiter);
  const file=directories.filter(directory=>path.posix.isAbsolute(directory)).map(directory=>path.posix.join(directory,shell)).find(isExecutable);
  if(!file)throw Error(t('local.missingShell',{shell}));
  return {file,args:platform==='darwin'?['-l','-i']:['-i']};
}

class LocalSessions {
  constructor({ send, t = english }) {
    this.items = new Map();
    this.send = send;
    this.t = t;
  }

  start(id, size) {
    if (typeof id !== 'string' || !/^local:[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id) || this.items.has(id)) {
      throw Error(this.t('local.invalidId'));
    }
    const { cols, rows } = dimensions(size?.cols, size?.rows, this.t);
    const { file, args } = localCommand({ t: this.t });
    const name = 'xterm-256color';
    const env = { ...process.env, TERM: name, COLORTERM: 'truecolor', TERM_PROGRAM: 'SilkTerminal' };
    if(!windows)env.SHELL=file;
    const pty = require('node-pty').spawn(file, args, { name, cols, rows, cwd: os.homedir(), env });
    const session = { pty, pending: 0, seq: 0, exited: false };
    this.items.set(id, session);

    pty.onData(data => {
      if (this.items.get(id) !== session) return;
      pty.pause();
      session.pending = ++session.seq;
      this.send({ id, type: 'data', data, seq: session.pending });
    });
    pty.onExit(({ exitCode }) => {
      session.exited = true;
      if (this.items.get(id) !== session) return;
      if (Number.isInteger(exitCode) && exitCode !== 0) {
        this.send({ id, type: 'notice', message: this.t('local.exit', { shell: defaultLocalShell(), code: exitCode }) });
      }
      if (!session.pending) this.close(id);
    });
    pty.on('error', error => {
      if (error.code === 'EIO' || error.code === 'EAGAIN' || this.items.get(id) !== session) return;
      this.send({ id, type: 'error', message: error.message });
      this.close(id);
    });
    this.send({ id, type: 'ready' });
  }

  ack(id, seq) {
    const session = this.items.get(id);
    if (!session?.pending || seq !== session.pending) return;
    session.pending = 0;
    if (session.exited) this.close(id);
    else session.pty.resume();
  }

  input(id, data, binary = false) {
    if (typeof data !== 'string' || Buffer.byteLength(data) > 1024 * 1024) throw Error(this.t('terminal.inputLimit'));
    const session = this.items.get(id);
    if (!session || session.exited) return;
    session.pty.write(binary === true ? Buffer.from(data, 'latin1') : data);
  }

  resize(id, cols, rows) {
    dimensions(cols, rows, this.t);
    const session = this.items.get(id);
    if (session && !session.exited) session.pty.resize(cols, rows);
  }

  close(id) {
    const session = this.items.get(id);
    if (!session) return;
    this.items.delete(id);
    if (!session.exited) {
      session.pty.resume();
      session.pty.destroy();
    }
    this.send({ id, type: 'closed' });
  }

  closeAll() {
    for (const id of this.items.keys()) this.close(id);
  }
}

module.exports = { LocalSessions, localCommand, defaultLocalShell };
