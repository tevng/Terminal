const {_electron:electron}=require('playwright');
const {spawn}=require('node:child_process');
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
async function main(){
 const root=path.resolve(__dirname,'..'),data=await fs.mkdtemp(path.join(root,'test-results','launch-'));await fs.mkdir(path.join(data,'.ssh'));await fs.writeFile(path.join(data,'.ssh','config'),'');
 const env={...process.env,SILK_USER_DATA:data,SILK_SSH_HOME:data};delete env.ELECTRON_RUN_AS_NODE;
 const exe=process.env.SILK_TEST_EXE||require('electron'),base=process.env.SILK_TEST_EXE?[]:[root];let app;
 try{
  app=await electron.launch({executablePath:exe,args:[...base,'--files'],env,timeout:30000});const files=await app.firstWindow();await files.locator('#empty-connect').waitFor();assert.equal(app.windows().length,1);assert.ok(files.url().endsWith('/browser.html'));
  async function launch(mode){const child=spawn(exe,[...base,mode],{env,windowsHide:true,stdio:'ignore'});const code=await new Promise((resolve,reject)=>{child.on('error',reject);child.on('exit',resolve);});assert.equal(code,0);}
  const terminalPromise=app.waitForEvent('window');await launch('--terminal');const terminal=await terminalPromise;await terminal.locator('#welcome h1').waitFor();assert.equal(app.windows().length,2);
  await files.evaluate(()=>window.silk);await launch('--files');assert.equal(app.windows().length,2);
  await files.close();const newFilesPromise=app.waitForEvent('window');await terminal.locator('#files-open').click();const reopened=await newFilesPromise;await reopened.locator('#empty-connect').waitFor();assert.equal(app.windows().length,2);
  await terminal.close();await launch('--terminal');for(let i=0;i<100&&app.windows().length<2;i++)await new Promise(r=>setTimeout(r,20));assert.equal(app.windows().length,2);
  console.log('Launch UI passed: files-only cold start, real second-process routing, existing-window reuse, Terminal file entry and terminal recreation.');
 }finally{if(app)await app.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
