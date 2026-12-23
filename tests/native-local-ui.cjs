const {_electron:electron}=require('playwright');
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
async function main(){
 const root=path.resolve(__dirname,'..'),data=await fs.mkdtemp(path.join(root,'test-results','native-local-'));await fs.mkdir(path.join(data,'.ssh'));await fs.writeFile(path.join(data,'.ssh','config'),'');
 const env={...process.env,SILK_USER_DATA:data,SILK_SSH_HOME:data};delete env.ELECTRON_RUN_AS_NODE;let app;
 const shell=process.platform==='win32'?'CMD':process.platform==='darwin'?'Zsh':'Bash';
 try{
  app=await electron.launch({executablePath:process.env.SILK_TEST_EXE||undefined,args:process.env.SILK_TEST_EXE?[]:[root],env,timeout:30000});const page=await app.firstWindow();await page.locator('#welcome h1').waitFor();
  await page.locator('#new-local').click();await page.waitForFunction(shell=>document.querySelector('#connection-state').textContent==='● Local '+shell,shell);
  await page.locator('#markdown-open').click();for(let i=0;i<100;i++){await page.locator('#markdown-refresh').click();if((await page.locator('#markdown-source').inputValue()).trim())break;await page.waitForTimeout(50);}await page.locator('#markdown-close').click();
  const command=process.platform==='win32'?'echo NATIVE_SHELL:%COMSPEC%':'printf "NATIVE_SHELL:%s\\n" "${ZSH_VERSION:+Zsh}${BASH_VERSION:+Bash}"';
  await page.locator('.xterm-helper-textarea').focus();await page.keyboard.insertText(command);await page.keyboard.press('Enter');await page.locator('#markdown-open').click();
  const expected=process.platform==='win32'?/NATIVE_SHELL:[A-Z]:\\[^\r\n]*cmd\.exe/i:new RegExp('NATIVE_SHELL:'+shell);let text='';
  for(let i=0;i<100;i++){await page.locator('#markdown-refresh').click();text=await page.locator('#markdown-source').inputValue();if(expected.test(text))break;await page.waitForTimeout(100);}
  assert.match(text,expected);await page.screenshot({path:path.join(root,'test-results','native-local.png')});
  await page.locator('#markdown-close').click();await page.locator('.xterm-helper-textarea').focus();await page.keyboard.insertText('exit');await page.keyboard.press('Enter');await page.waitForFunction(()=>document.querySelectorAll('#tabs .tab').length===0);
  console.log('Native '+shell+' desktop test passed: platform label, command execution, expanded shell identity, output and exit.');
 }finally{if(app)await app.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
