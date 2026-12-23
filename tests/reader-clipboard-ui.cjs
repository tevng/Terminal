const {_electron:electron}=require('playwright');
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const {Server}=require('ssh2');
const {generateKeyPairSync}=require('node:crypto');
const {cjkSample}=require('../i18n/samples.json');
async function main(){
 const root=path.resolve(__dirname,'..'),data=await fs.mkdtemp(path.join(root,'test-results','reader-copy-'));await fs.mkdir(path.join(data,'.ssh'));await fs.writeFile(path.join(data,'.ssh','config'),'');
 const clients=[],key=generateKeyPairSync('rsa',{modulusLength:2048}).privateKey.export({type:'pkcs1',format:'pem'});
 const server=new Server({hostKeys:[key]},client=>{clients.push(client);client.on('error',()=>{});client.on('authentication',ctx=>ctx.method==='password'&&ctx.password==='reader-secret'?ctx.accept():ctx.reject(['password']));client.on('ready',()=>client.on('session',accept=>{const channel=accept();channel.on('pty',accept=>accept());channel.on('env',accept=>accept?.());channel.on('shell',accept=>{const stream=accept();stream.on('data',()=>{});stream.write('Reader clipboard fixture\r\n');});}));});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const env={...process.env,SILK_USER_DATA:data,SILK_SSH_HOME:data};delete env.ELECTRON_RUN_AS_NODE;let app;
 const paragraph='READER_COPY '+cjkSample+' emoji 🚀';const code='echo '+cjkSample+'\nprintf hello';const source='# Reader\n\n'+paragraph+'\n\n```sh\n'+code+'\n```\n\nBefore $\\alpha+1$ after';
 try{
  app=await electron.launch({executablePath:process.env.SILK_TEST_EXE||undefined,args:process.env.SILK_TEST_EXE?[]:[root],env,timeout:30000});
  await app.evaluate(async({app,clipboard,ClipboardItem,ipcMain,dialog})=>{
   dialog.showMessageBox=async()=>({response:1});
   globalThis.__readerClipboardBackup=await Promise.all((await clipboard.read()).filter(item=>item.types.length).map(async item=>new ClipboardItem(Object.fromEntries(await Promise.all(item.types.map(async type=>[type,await item.getType(type)]))))));
   globalThis.__readerCopyWrites=new Set();const write=clipboard.writeText.bind(clipboard);clipboard.writeText=async text=>{globalThis.__readerCopyWrites.add(text);return write(text);};
   globalThis.__readerTerminalInput=[];ipcMain.on('terminal:input',(_event,_id,data)=>globalThis.__readerTerminalInput.push(data));
  });
  const page=await app.firstWindow();await page.locator('#welcome h1').waitFor();await page.locator('#new-tab').click();await page.locator('#host').fill('127.0.0.1');await page.locator('#port').fill(String(server.address().port));await page.locator('#username').fill('test');await page.locator('#auth').selectOption('password');await page.locator('#password').fill('reader-secret');await page.locator('#connect-submit').click();await page.waitForFunction(()=>document.querySelector('#connection-state').textContent.includes('Connected'));
  await page.locator('#markdown-open').click();await page.locator('#markdown-edit').click();await page.locator('#markdown-source').fill(source);await page.locator('#markdown-content pre code').waitFor();await page.waitForFunction(()=>document.querySelectorAll('#markdown-content .katex').length===1);
  const read=()=>app.evaluate(({clipboard})=>clipboard.readText());
  async function waitText(text){for(let i=0;i<100;i++){if(await read()===text)return;await page.waitForTimeout(20);}assert.equal(await read(),text);}
  async function select(selector){await page.locator(selector).first().evaluate(node=>{const range=document.createRange();range.selectNodeContents(node);const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);});}
  await select('#markdown-content p');await page.keyboard.press('Control+c');await waitText(paragraph);
  await select('#markdown-content pre code');await page.keyboard.press('Control+Shift+c');await waitText(code);
  await select('#markdown-content p');await page.locator('#markdown-content p').first().click({button:'right'});await waitText(paragraph);
  await select('#markdown-content p');await page.locator('#copy-output').click();await waitText(paragraph);
  await page.locator('#markdown-source').evaluate(input=>{getSelection().removeAllRanges();input.focus();input.setSelectionRange(2,8);});await page.keyboard.press('Control+c');await waitText(source.slice(2,8));
  await page.locator('#markdown-copy-source').click();await waitText(source);
  await page.locator('#markdown-content').evaluate(node=>{getSelection().removeAllRanges();node.focus();});await page.locator('#markdown-copy-text').click();const text=await read();assert.ok(text.includes(paragraph));assert.ok(text.includes(code));
  await page.locator('#markdown-content p').last().evaluate(node=>{const range=document.createRange();range.setStart(node.firstChild,0);range.setEnd(node.firstChild,6);getSelection().removeAllRanges();getSelection().addRange(range);});await page.keyboard.press('Control+c');await waitText('Before');
  assert.equal(await app.evaluate(()=>globalThis.__readerTerminalInput.includes('\x03')),false,'reader copy never sends SIGINT to the terminal');
  await page.locator('.terminal-host .xterm-screen').click();await page.keyboard.press('Control+c');for(let i=0;i<100&&!await app.evaluate(()=>globalThis.__readerTerminalInput.includes('\x03'));i++)await page.waitForTimeout(20);assert.equal(await app.evaluate(()=>globalThis.__readerTerminalInput.includes('\x03')),true,'returning to the terminal restores SIGINT even after reader selection');
  await page.screenshot({path:path.join(root,'test-results','reader-copy.png')});console.log('Reader clipboard passed: Ctrl+C, Ctrl+Shift+C, right click, toolbar, source selection, full text/source, Chinese, emoji, code, math-adjacent text and terminal isolation.');
 }finally{if(app){await app.evaluate(async({clipboard})=>{if(globalThis.__readerCopyWrites?.has(await clipboard.readText())){if(globalThis.__readerClipboardBackup?.length)await clipboard.write(globalThis.__readerClipboardBackup);else clipboard.clear();}}).catch(()=>{});await app.close();}clients.forEach(client=>client.end());server.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
