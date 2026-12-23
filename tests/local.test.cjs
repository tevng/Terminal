const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { accessSync, constants } = require('node:fs');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const test = require('node:test');
const { LocalSessions, localCommand, defaultLocalShell } = require('../electron/local.cjs');
const { cjkSample } = require('../i18n/samples.json');

const sessionId = () => `local:${randomUUID()}`;
const size = { cols: 80, rows: 24 };

function hasBash() {
  if (process.platform !== 'linux') return false;
  return (process.env.PATH || '/usr/bin:/bin').split(path.delimiter).some(directory => {
    if (!path.isAbsolute(directory)) return false;
    try { accessSync(path.join(directory, 'bash'), constants.X_OK); return true; } catch { return false; }
  });
}

async function waitFor(predicate, description) {
  for (let tries = 0; tries < 150; tries++) {
    if (predicate()) return;
    await delay(20);
  }
  assert.fail(description);
}

test('local sessions reject malformed IDs and sizes', () => {
  const manager = new LocalSessions({ send() {} });
  assert.throws(() => manager.start(sessionId(), { cols: 0, rows: 24 }), /Invalid terminal dimensions/);
  assert.throws(() => manager.start(sessionId(), '/bin/sh', size), /Invalid terminal dimensions/);
  assert.throws(() => manager.start('unknown', size), /Invalid local session ID/);
  assert.equal(manager.items.size, 0);
});

test('local shell follows the platform: Windows CMD, Linux Bash, macOS Zsh',()=>{
  assert.equal(defaultLocalShell('win32'),'cmd');assert.equal(defaultLocalShell('linux'),'bash');assert.equal(defaultLocalShell('darwin'),'zsh');
  assert.deepEqual(localCommand({platform:'win32',env:{SystemRoot:'D:\\Windows'},isExecutable:file=>file.endsWith('cmd.exe')}),{file:'D:\\Windows\\System32\\cmd.exe',args:[]});
  assert.throws(()=>localCommand({platform:'win32',env:{},isExecutable:file=>file.endsWith('bash.exe')||file.endsWith('wsl.exe')}),/CMD was not found/);
  for(const [platform,shell,args]of [['linux','bash',['-i']],['darwin','zsh',['-l','-i']]]){
    const options={platform,env:{PATH:'relative:/opt/bin:/bin'}};
    assert.deepEqual(localCommand({...options,isExecutable:file=>file==='/bin/'+shell}),{file:'/bin/'+shell,args});
    assert.throws(()=>localCommand({...options,isExecutable:()=>false}),/was not found/);
  }
});

test('local Bash: interactive PTY, output acknowledgments, resize and exit', { skip: !hasBash(), timeout: 15000 }, async t => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'terminal-local-'));
  const originalHome = process.env.HOME;
  process.env.HOME = home;
  const id = sessionId(), events = [];
  let output = '', acknowledge = false;
  const manager = new LocalSessions({ send(event) {
    events.push(event);
    if (event.type === 'data') {
      output += event.data;
      if (acknowledge) setImmediate(() => manager.ack(event.id, event.seq));
    }
  } });
  t.after(async () => {
    manager.closeAll();
    if (originalHome === undefined) delete process.env.HOME;
    else process.env.HOME = originalHome;
    await fs.rm(home, { recursive: true, force: true });
  });
  await fs.writeFile(path.join(home, '.bashrc'), `PS1=''; printf 'INIT_%s\n' "\${BASH_VERSION:+bash}"\n`);
  manager.start(id, size);
  assert.equal(events[0].type, 'ready');
  assert.throws(() => manager.start(id, size), /Invalid local session ID/);
  await waitFor(() => events.some(event => event.type === 'data'), 'shell produced no initial output');
  const first = events.find(event => event.type === 'data');
  manager.input(id, `test -t 0 && test -t 1 && test -t 2 && test "$PWD" = "$HOME" && printf 'PTY_%s %s ${cjkSample} 🚀\\n' OK "$TERM"\r`);
  manager.ack(id, first.seq + 1);
  await delay(50);
  assert.equal(events.filter(event => event.type === 'data').length, 1);
  acknowledge = true;
  manager.ack(id, first.seq);
  await waitFor(() => output.includes(`PTY_OK xterm-256color ${cjkSample} 🚀`), 'shell lacks the expected PTY or environment');
  assert.match(output, /INIT_bash/);

  manager.resize(id, 119, 43);
  manager.input(id, 'stty size\r');
  await waitFor(() => output.includes('43 119'), 'PTY size was not updated');
  manager.input(id, `sh -c 'printf "RUN_%s\\n" WAIT; exec sleep 30'\r`);
  await waitFor(() => output.includes('RUN_WAIT'), 'foreground job did not start');
  manager.input(id, '\x03');
  manager.input(id, "printf 'EXIT_%s\\n' OK; exit 0\r");
  await waitFor(() => events.some(event => event.type === 'closed'), 'shell was not interrupted or did not exit');
  assert.match(output, /EXIT_OK/);
  manager.close(id);
  assert.equal(manager.items.size, 0);
  assert.equal(events.filter(event => event.type === 'closed').length, 1);

  manager.start(id, size);
  const pty = manager.items.get(id).pty;
  const exited = new Promise(resolve => pty.onExit(resolve));
  manager.close(id);
  await exited;
  assert.equal(manager.items.size, 0);
  assert.equal(events.filter(event => event.type === 'closed').length, 2);
});
