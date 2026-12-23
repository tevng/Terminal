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
 const commands=[];const clients=[];const server=new Server({hostKeys:[key]},c=>{clients.push(c);c.on('error',()=>{});c.on('authentication',ctx=>ctx.method==='password'&&ctx.password==='secret'?ctx.accept():ctx.reject(['password']));c.on('ready',()=>c.on('session',accept=>{const s=accept();attachSftp(s,remote,{readDelay:10});s.on('pty',a=>a());s.on('env',a=>a?.());s.on('shell',a=>{const ch=a();ch.on('data',data=>commands.push(data.toString()));ch.write('FILES_FIXTURE\r\n');});}));});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const sshHome=path.join(fixture,'ssh-home');await fs.mkdir(path.join(sshHome,'.ssh'),{recursive:true});await fs.writeFile(path.join(sshHome,'.ssh','config'),`Host file-fixture\n HostName 127.0.0.1\n User test\n Port ${server.address().port}\n IdentityAgent none\n IdentityFile none\n`);let app;const errors=[];
 try {
  const env={...process.env,SILK_USER_DATA:userData,SILK_SSH_HOME:sshHome};delete env.ELECTRON_RUN_AS_NODE;
  app=await electron.launch({executablePath:process.env.SILK_TEST_EXE||undefined,args:process.env.SILK_TEST_EXE?[]:[root],env,timeout:60000});
  await app.evaluate(({dialog,shell})=>{dialog.showMessageBox=async()=>({response:1});globalThis.opened=[];shell.openPath=async p=>{globalThis.opened.push(p);return '';};});
  const terminal=await app.firstWindow();await terminal.locator('#welcome h1').waitFor();
  const windowPromise=app.waitForEvent('window');await terminal.locator('#files-open').click();const page=await windowPromise;page.on('pageerror',e=>errors.push(e.message));
  await page.locator('#empty-connect').waitFor();
  async function connect(fromConfig=false){await page.locator('#new-file-tab').click();if(fromConfig){await page.locator('#saved-profile').selectOption('config:file-fixture');await page.locator('#connect-submit').click();await page.locator('#auth-fields input').fill('secret');await page.locator('#auth-form button[type=submit]').click();await page.locator('.file-entry[data-name="hello.txt"]').first().waitFor();return;}await page.locator('#host').fill('127.0.0.1');await page.locator('#port').fill(String(server.address().port));await page.locator('#username').fill('test');await page.locator('#auth').selectOption('password');await page.locator('#password').fill('secret');await page.locator('#connect-submit').click();await page.locator('.file-entry[data-name="hello.txt"]').first().waitFor();}
  await connect();
  for(const name of ['main.py','app.ts','photo.png','README.md','data.json','backup.zip'])await fs.writeFile(path.join(remote,name),'ICON');
  await page.locator('#files-refresh').click();await page.locator('.file-entry[data-name="main.py"]').waitFor();
  for(const theme of ['material','vscode','seti']){
    await page.locator('#files-icon-theme').selectOption(theme);
    assert.equal(await page.locator('.file-entry[data-name="main.py"] .file-icon').getAttribute('data-icon-theme'),theme);
    if(theme==='seti')assert.ok(await page.evaluate(async()=>{await document.fonts.ready;return (await document.fonts.load('24px TerminalSeti')).length>0;}));
    else await page.waitForFunction(()=>[...document.querySelectorAll('.file-icon img')].every(image=>image.complete&&image.naturalWidth>0));
    assert.equal(await page.locator('.file-entry[data-name="main.py"] .file-icon').getAttribute('data-icon-kind'),'python');
    await page.screenshot({path:path.join(results,'icons-'+theme+'.png')});
  }
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('file-view')).iconTheme),'seti');
  await page.locator('#files-icon-theme').selectOption('material');
  assert.equal(await page.locator('.file-tab').count(),1);assert.equal(await terminal.locator('#tabs .tab').count(),0);
  await page.locator('.file-entry[data-name="folder"]').click({button:'right'});await page.locator('#files-menu button').filter({hasText:/^Open Terminal here$/}).click();
  await terminal.waitForFunction(()=>document.querySelector('#connection-state').textContent.includes('Connected'));assert.equal(await terminal.locator('#tabs .tab').count(),1);
  for(let i=0;i<100&&!commands.join('').includes("cd -- '/folder'");i++)await page.waitForTimeout(20);assert.ok(commands.join('').includes("cd -- '/folder'\r"));
  await fs.writeFile(path.join(remote,'.hidden'),'HIDDEN');await fs.writeFile(path.join(remote,'zeta.txt'),'Z');await fs.writeFile(path.join(remote,'alpha.txt'),'A');await page.locator('#files-refresh').click();
  await page.locator('.file-entry[data-name="alpha.txt"]').waitFor();assert.equal(await page.locator('.file-entry[data-name=".hidden"]').count(),0);
  await page.locator('#files-hidden').check();await page.locator('.file-entry[data-name=".hidden"]').waitFor();await page.locator('#files-hidden').uncheck();
  await page.locator('#files-direction').click();let names=await page.locator('.file-column').first().locator('.file-name').allTextContents();assert.equal(names[0],'folder');assert.ok(names.indexOf('zeta.txt')<names.indexOf('alpha.txt'));
  await page.locator('#files-direction').click();await page.locator('#files-sort').selectOption('created');await page.waitForFunction(()=>document.querySelector('#files-status').textContent==='Done');assert.ok(await page.locator('#creation-note').innerText());await page.locator('#files-sort').selectOption('name');
  await page.locator('.file-entry[data-name="folder"]').click();await page.locator('.file-entry[data-name="inner.txt"]').waitFor();assert.equal(await page.locator('.file-column').count(),2);assert.equal(await page.locator('.file-entry[data-name="folder"].ancestor').count(),1);
  await page.locator('.file-entry[data-name="inner.txt"]').dblclick();await page.waitForFunction(()=>document.querySelector('#files-status').textContent==='Done');
  const opened=await app.evaluate(()=>globalThis.opened);assert.equal(opened.length,1);assert.equal(await fs.readFile(opened[0],'utf8'),'INNER');
  await page.locator('.file-entry[data-name="hello.txt"]').click({button:'right'});await page.locator('#files-menu button').filter({hasText:/^Copy$/}).click();
  await page.locator('.file-column').nth(1).locator('.column-entries').click({button:'right',position:{x:10,y:140}});await page.locator('#files-menu button').filter({hasText:/^Paste$/}).click();await page.locator('.file-column').nth(1).locator('.file-entry[data-name="hello.txt"]').waitFor();assert.equal(await fs.readFile(path.join(remote,'folder','hello.txt'),'utf8'),'OPEN_ME');
  await app.evaluate(({dialog},local)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[local]});},local);
  await page.locator('#files-upload').click();await page.locator('.file-entry[data-name="upload.txt"]').waitFor();assert.equal(await fs.readFile(path.join(remote,'folder','upload.txt'),'utf8'),'UPLOADED');await page.locator('.transfer-item[data-operation="upload"][data-state="completed"]').waitFor();assert.equal(await page.locator('.transfer-item[data-operation="upload"] progress').last().getAttribute('value'),'100');
  await app.evaluate(({dialog})=>{globalThis.conflictChoice=0;dialog.showMessageBox=async(_win,options)=>options.buttons?.[0]==='Replace'?{response:globalThis.conflictChoice,checkboxChecked:true}:{response:1};});
  await fs.writeFile(local,'REPLACED');await page.locator('#files-upload').click();await page.waitForFunction(()=>document.querySelector('#files-status').textContent==='Done');assert.equal(await fs.readFile(path.join(remote,'folder','upload.txt'),'utf8'),'REPLACED');
  await app.evaluate(()=>{globalThis.conflictChoice=1;});await fs.writeFile(local,'SKIPPED');await page.locator('#files-upload').click();await page.waitForFunction(()=>document.querySelector('#files-status').textContent==='Done');assert.equal(await fs.readFile(path.join(remote,'folder','upload.txt'),'utf8'),'REPLACED');
  await app.evaluate(()=>{globalThis.conflictChoice=2;});await page.locator('#files-upload').click();await page.waitForFunction(()=>document.querySelector('#files-status').textContent.includes('cancelled'));assert.equal(await fs.readFile(path.join(remote,'folder','upload.txt'),'utf8'),'REPLACED');
  await app.evaluate(()=>{globalThis.conflictChoice=0;});await fs.writeFile(local,'UPLOADED');await page.locator('#files-upload').click();await page.waitForFunction(()=>document.querySelector('#files-status').textContent==='Done');
  const batchFiles=[path.join(fixture,'batch-a.txt'),path.join(fixture,'batch-b.txt')];for(const file of batchFiles){await fs.writeFile(file,'BATCH_NEW');await fs.writeFile(path.join(remote,'folder',path.basename(file)),'OLD');}
  await app.evaluate(({dialog},paths)=>{globalThis.conflictPrompts=0;dialog.showOpenDialog=async()=>({canceled:false,filePaths:paths});dialog.showMessageBox=async(_win,options)=>{if(options.buttons?.[0]==='Replace'){globalThis.conflictPrompts++;return {response:0,checkboxChecked:true};}return {response:1};};},batchFiles);
  await page.locator('#files-upload').click();await page.waitForFunction(()=>document.querySelector('#files-status').textContent==='Done');assert.equal(await app.evaluate(()=>globalThis.conflictPrompts),1);for(const file of batchFiles)assert.equal(await fs.readFile(path.join(remote,'folder',path.basename(file)),'utf8'),'BATCH_NEW');
  await page.locator('.file-entry[data-name="upload.txt"]').click();await page.waitForFunction(()=>document.querySelector('#files-status').textContent.includes('Ready to drag'));
  await app.evaluate(({BrowserWindow})=>{globalThis.dragged=null;BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/browser.html')).webContents.startDrag=value=>{globalThis.dragged=value.files;};});
  await page.locator('.file-entry[data-name="upload.txt"]').dispatchEvent('dragstart');for(let i=0;i<100&&!await app.evaluate(()=>globalThis.dragged);i++)await page.waitForTimeout(20);const dragged=await app.evaluate(()=>globalThis.dragged);assert.equal(await fs.readFile(dragged[0],'utf8'),'UPLOADED');
  await app.evaluate(({dialog},download)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[download]});},download);
  await page.locator('#files-download').click();await page.waitForFunction(()=>document.querySelector('#files-status').textContent==='Done');assert.equal(await fs.readFile(path.join(download,'upload.txt'),'utf8'),'UPLOADED');await page.locator('.transfer-item[data-operation="download"][data-state="completed"]').waitFor();
  await page.locator('#files-download').click();await page.locator('.transfer-item[data-operation="download"][data-state="failed"]').waitFor();
  await fs.writeFile(path.join(remote,'folder','large.bin'),Buffer.alloc(2*1024*1024,65));await page.locator('#files-refresh').click();await page.locator('.file-entry[data-name="large.bin"]').waitFor();
  await page.locator('.file-entry[data-name="large.bin"]').click({button:'right'});await page.locator('#files-download').click();await page.locator('.transfer-item[data-operation="download"][data-state="transferring"]').waitFor();
  await page.waitForFunction(()=>[...document.querySelectorAll('.transfer-item[data-state=transferring] progress')].some(p=>p.value>0&&p.value<100));
  const inFlight=await page.locator('.transfer-item[data-operation="download"][data-state="transferring"] progress').getAttribute('value');assert.ok(Number(inFlight)<100);
  await page.screenshot({path:path.join(results,'transfers-progress.png')});await page.waitForFunction(()=>![...document.querySelectorAll('.transfer-item')].some(e=>['scanning','transferring'].includes(e.dataset.state)));assert.equal((await fs.stat(path.join(download,'large.bin'))).size,2*1024*1024);
  const dropFile=path.join(fixture,'dropped.txt');await fs.writeFile(dropFile,'DROPPED');await page.evaluate(()=>{const i=document.createElement('input');i.type='file';i.id='drop-fixture';i.hidden=true;document.body.append(i);});
  const cdp=await page.context().newCDPSession(page);const doc=await cdp.send('DOM.getDocument');const node=await cdp.send('DOM.querySelector',{nodeId:doc.root.nodeId,selector:'#drop-fixture'});await cdp.send('DOM.setFileInputFiles',{nodeId:node.nodeId,files:[dropFile]});
  await page.evaluate(()=>{const transfer=new DataTransfer();transfer.items.add(document.querySelector('#drop-fixture').files[0]);document.querySelectorAll('.file-column')[1].dispatchEvent(new DragEvent('drop',{bubbles:true,dataTransfer:transfer}));});await page.locator('.file-entry[data-name="dropped.txt"]').waitFor();assert.equal(await fs.readFile(path.join(remote,'folder','dropped.txt'),'utf8'),'DROPPED');
  await page.locator('.file-entry[data-name="dropped.txt"]').click({button:'right'});await page.locator('#files-menu button').filter({hasText:/^Cut$/}).click();await page.locator('.file-column').first().locator('.column-entries').click({button:'right',position:{x:10,y:180}});await page.locator('#files-menu button').filter({hasText:/^Paste$/}).click();await page.locator('.file-column').first().locator('.file-entry[data-name="dropped.txt"]').waitFor();await assert.rejects(fs.stat(path.join(remote,'folder','dropped.txt')));
  await page.locator('.file-entry[data-name="dropped.txt"]').click({button:'right'});await page.locator('#files-menu button').filter({hasText:/^Rename$/}).click();await page.locator('#file-input-dialog input').fill('renamed.txt');await page.locator('#file-input-dialog button[type=submit]').click();await page.locator('.file-entry[data-name="renamed.txt"]').waitFor();
  await page.locator('.file-entry[data-name="renamed.txt"]').click({button:'right'});await page.locator('#files-menu button').filter({hasText:/^Delete$/}).click();await page.locator('#file-delete-dialog').waitFor();assert.equal(await page.locator('#file-delete-dialog input').count(),0);await page.locator('#file-delete-cancel').click();assert.equal(await fs.readFile(path.join(remote,'renamed.txt'),'utf8'),'DROPPED');
  await page.locator('.file-entry[data-name="renamed.txt"]').click({button:'right'});await page.locator('#files-menu button').filter({hasText:/^Delete$/}).click();await page.locator('#file-delete-confirm').click();await page.waitForFunction(()=>document.querySelector('#files-status').textContent==='Done');await assert.rejects(fs.stat(path.join(remote,'renamed.txt')));
  await connect(true);assert.equal(await page.locator('.file-tab').count(),2);assert.equal(await page.locator('.file-column').count(),1);
  await page.locator('.file-tab-label').first().click();assert.equal(await page.locator('.file-column').count(),2);
  await page.screenshot({path:path.join(results,'remote-files-columns.png')});
  await terminal.close();assert.equal(app.windows().length,1);await page.locator('#files-refresh').click();await page.locator('.file-entry[data-name="hello.txt"]').first().waitFor();
  const specialName="quote' 中文 $(touch SHOULD_NOT_RUN)";await fs.mkdir(path.join(remote,specialName));await page.locator('#files-refresh').click();
  const special=page.locator('.file-entry').filter({has:page.locator('.file-name',{hasText:specialName})});await special.waitFor();
  const terminalPromise=app.waitForEvent('window');await special.click({button:'right'});await page.locator('#files-menu button').filter({hasText:/^Open Terminal here$/}).click();const recreated=await terminalPromise;
  await recreated.waitForFunction(()=>document.querySelector('#connection-state').textContent.includes('Connected'));assert.equal(await recreated.locator('#tabs .tab').count(),1);
  const expected=require('../electron/launch.cjs').directoryCommand('/'+specialName);for(let i=0;i<100&&!commands.join('').includes(expected);i++)await page.waitForTimeout(20);assert.ok(commands.join('').includes(expected));
  await recreated.close();
  await page.locator('.file-tab').first().locator('button').last().click();assert.equal(await page.locator('.file-tab').count(),1);await page.locator('#files-refresh').click();await page.locator('.file-entry[data-name="hello.txt"]').waitFor();
  await page.locator('#transfer-clear').click();assert.equal(await page.locator('#transfer-panel').isHidden(),true);assert.deepEqual(errors,[]);await app.close();app=null;assert.deepEqual(await fs.readdir(cache),[]);
  console.log('Independent file UI passed: own SFTP connections and tabs, terminal window closure, column hierarchy, hidden files, sorting, open, upload/download, local file drop, native drag contract, copy/cut/paste, rename, cache cleanup.');
 } catch(e) {if(app){await (app.windows().find(w=>w.url().endsWith('/browser.html'))||await app.firstWindow()).screenshot({path:path.join(results,'files-failure.png')});}throw e;}
 finally {if(app)await app.close();clients.forEach(c=>c.end());server.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
