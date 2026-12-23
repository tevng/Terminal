const { _electron: electron } = require('playwright');
const assert = require('node:assert/strict');
const { Server } = require('ssh2');
const { generateKeyPairSync } = require('node:crypto');
const fs = require('node:fs/promises'), path = require('node:path');
const { attachSftp } = require('./sftp-fixture.cjs');
async function main() {
 const root=path.resolve(__dirname,'..'), results=path.join(root,'test-results');
 const fixture=await fs.mkdtemp(path.join(results,'files-ui-'));
 const remote=path.join(fixture,'remote'), userData=path.join(fixture,'profile'),cache=path.join(fixture,'cache'),download=path.join(fixture,'downloads');
 await fs.mkdir(remote);await fs.mkdir(userData);await fs.mkdir(download);
 await fs.writeFile(path.join(remote,'hello.txt'),'OPEN_ME');await fs.mkdir(path.join(remote,'folder'));await fs.writeFile(path.join(remote,'folder','inner.txt'),'INNER');
 const local=path.join(fixture,'upload.txt');await fs.writeFile(local,'UPLOADED');
 await fs.writeFile(path.join(userData,'settings.json'),JSON.stringify({profiles:[],appearance:{renderer:'dom'},fileCacheRoot:cache}));
 const key=generateKeyPairSync('rsa',{modulusLength:2048}).privateKey.export({type:'pkcs1',format:'pem'});
 const channels=[];const commands=[];const clients=[];const server=new Server({hostKeys:[key]},c=>{clients.push(c);c.on('error',()=>{});c.on('authentication',ctx=>ctx.method==='password'&&ctx.password==='secret'?ctx.accept():ctx.reject(['password']));c.on('ready',()=>c.on('session',accept=>{const s=accept();attachSftp(s,remote,{readDelay:10});s.on('pty',a=>a());s.on('env',a=>a?.());s.on('shell',a=>{const ch=a();channels.push(ch);ch.on('data',data=>commands.push(data.toString()));ch.write('FILES_FIXTURE\r\n');});}));});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const sshHome=path.join(fixture,'ssh-home');await fs.mkdir(path.join(sshHome,'.ssh'),{recursive:true});await fs.writeFile(path.join(sshHome,'.ssh','config'),`Host file-fixture\n HostName 127.0.0.1\n User test\n Port ${server.address().port}\n IdentityAgent none\n IdentityFile none\n`);let app;const errors=[];
 try {
  const env={...process.env,SILK_USER_DATA:userData,SILK_SSH_HOME:sshHome};delete env.ELECTRON_RUN_AS_NODE;
  app=await electron.launch({executablePath:process.env.SILK_TEST_EXE||undefined,args:process.env.SILK_TEST_EXE?[]:[root],env,timeout:60000});
  await app.evaluate(({dialog,shell})=>{dialog.showMessageBox=async()=>({response:1});globalThis.opened=[];shell.openPath=async p=>{globalThis.opened.push(p);return '';};});
  const terminal=await app.firstWindow();await terminal.locator('#welcome h1').waitFor();
  await terminal.locator('#new-tab').click();await terminal.locator('#host').fill('127.0.0.1');await terminal.locator('#port').fill(String(server.address().port));await terminal.locator('#username').fill('test');await terminal.locator('#auth').selectOption('password');await terminal.locator('#password').fill('secret');await terminal.locator('#connect-submit').click();
  await terminal.waitForFunction(()=>document.querySelector('#connection-state').textContent.includes('Connected'));
  channels[0].write('\x1b]7;file://fixture/folder\x07');await terminal.waitForTimeout(80);
  const opened=app.waitForEvent('window');await terminal.locator('#files-open').click();const browser=await opened;await browser.locator('.file-entry[data-name="inner.txt"]').waitFor();assert.equal(await browser.locator('#files-path').inputValue(),'/folder');assert.equal(await browser.locator('.file-tab').count(),1);assert.equal(await browser.locator('#auth-dialog').isVisible(),false);
  await terminal.locator('#files-open').click();await browser.waitForTimeout(60);assert.equal(await browser.locator('.file-tab').count(),1);
  channels[0].write('\x1b]1337;CurrentDir=/\x1b\\');await terminal.waitForTimeout(80);await terminal.locator('#files-open').click();await browser.locator('.file-entry[data-name="hello.txt"]').waitFor();assert.equal(await browser.locator('#files-path').inputValue(),'/');
  channels[0].write('\x1b]7;file://fixture/no-such-folder\x07');await terminal.waitForTimeout(80);await terminal.locator('#files-open').click();await browser.waitForFunction(()=>document.querySelector('#files-status').textContent.includes('default directory'));
  const nested='space 中文';await fs.mkdir(path.join(remote,'folder',nested));channels[0].write('\x1b]7;file://fixture/folder/'+encodeURIComponent(nested)+'\x07');await terminal.waitForTimeout(80);await terminal.locator('#files-open').click();await browser.waitForFunction(path=>document.querySelector('#files-path').value===path,'/folder/'+nested);
  await terminal.locator('#new-tab').click();await terminal.locator('#host').fill('file-fixture');await terminal.locator('#auth').selectOption('config');await terminal.locator('#connect-submit').click();await terminal.locator('#auth-fields input').fill('secret');await terminal.locator('#auth-form button[type=submit]').click();await terminal.waitForFunction(()=>document.querySelector('#connection-state').textContent.includes('Connected'));
  await terminal.locator('#files-open').click();await browser.waitForFunction(()=>document.querySelectorAll('.file-tab').length===2);await browser.locator('.file-entry[data-name="hello.txt"]').waitFor();assert.equal(await browser.locator('#auth-dialog').isVisible(),false);
  await app.evaluate(({shell})=>{globalThis.__webLinks=[];globalThis.__remoteOpens=[];shell.openExternal=async value=>{globalThis.__webLinks.push(value);};shell.openPath=async value=>{globalThis.__remoteOpens.push(value);return '';};});
  await terminal.locator('#markdown-open').click();await terminal.locator('#markdown-edit').click();await terminal.locator('#markdown-source').fill('[Web](https://example.com/docs?q=1)\n\n[Remote file](/folder/inner.txt) [Remote dir](/folder/) [Relative](hello.txt)\n\n`/folder/inner.txt`\n\n[Blocked](javascript:alert(1))');
  await terminal.locator('#markdown-content a').filter({hasText:/^Web$/}).waitFor();await terminal.locator('#markdown-content a').filter({hasText:/^Web$/}).click();assert.deepEqual(await app.evaluate(()=>globalThis.__webLinks),['https://example.com/docs?q=1']);assert.ok(terminal.url().endsWith('/index.html'));
  await terminal.locator('#markdown-content a').filter({hasText:/^Remote file$/}).click();for(let i=0;i<100&&!(await app.evaluate(()=>globalThis.__remoteOpens.length));i++)await browser.waitForTimeout(20);let openedFile=await app.evaluate(()=>globalThis.__remoteOpens.at(-1));assert.equal(await fs.readFile(openedFile,'utf8'),'INNER');
  await terminal.locator('#markdown-content a').filter({hasText:/^Remote dir$/}).click();await browser.waitForFunction(()=>document.querySelector('#files-path').value==='/folder');
  await terminal.locator('#markdown-content a').filter({hasText:/^Relative$/}).click();for(let i=0;i<100&&(await app.evaluate(()=>globalThis.__remoteOpens.length))<2;i++)await browser.waitForTimeout(20);openedFile=await app.evaluate(()=>globalThis.__remoteOpens.at(-1));assert.equal(await fs.readFile(openedFile,'utf8'),'OPEN_ME');
  assert.equal(await terminal.locator('#markdown-content a').filter({hasText:/^Blocked$/}).getAttribute('href'),null);assert.equal(await terminal.locator('#markdown-content a[data-reader-link] code').count(),1);
  assert.equal(commands.length,0,'directory lookup must not type commands into the active shell');
  await terminal.close();await browser.locator('#files-refresh').click();assert.equal(await browser.locator('.file-tab').count(),2);
  await browser.waitForTimeout(100);await browser.locator('#transfer-clear').click();await browser.clock.install();
  await app.evaluate(({BrowserWindow})=>{const w=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/browser.html'));for(let i=0;i<5;i++)w.webContents.send('browser:event',{type:'transfer',id:'fixture',transferId:'cache-test-'+i,operation:['cache','upload','download'][i%3],state:'completed',bytes:10,totalBytes:10,files:1,totalFiles:1,current:'/file-'+i,percent:100});});
  await browser.locator('.transfer-item').first().waitFor();assert.equal(await browser.locator('.transfer-item').count(),5);const dimensions=await browser.locator('#transfer-list').evaluate(e=>({height:e.clientHeight,rows:[...e.children].map(n=>n.getBoundingClientRect().height)}));assert.ok(dimensions.height<=184);assert.ok(dimensions.rows.every(h=>h===52));
  await browser.clock.fastForward(9999);assert.equal(await browser.locator('.transfer-item').count(),5);await browser.clock.fastForward(1);assert.equal(await browser.locator('.transfer-item').count(),0);assert.equal(await browser.locator('#transfer-panel').isHidden(),true);
  console.log('Remote locate passed: automatic server connection, OSC 7/1337 directory changes, reuse, fallback, independent lifetime; cache progress expires in 10 seconds with three visible rows.');
 }finally{if(app)await app.close();clients.forEach(c=>c.end());server.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
