const { _electron: electron } = require('playwright');
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');

async function main() {
  const root = path.resolve(__dirname, '..');
  await fs.mkdir('test-results', {recursive:true});
  const data = await fs.mkdtemp(path.join(root,'test-results','unread-'));
  await fs.mkdir(path.join(data,'.ssh'));
  await fs.writeFile(path.join(data,'.ssh','config'),'');
  const env = {...process.env, SILK_USER_DATA:data, SILK_SSH_HOME:data};
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await electron.launch({executablePath:env.SILK_TEST_EXE || undefined, args:env.SILK_TEST_EXE ? [] : [root], env});
  try {
    const page = await app.firstWindow();
    await page.locator('#welcome h1').waitFor();
    await app.evaluate(({BrowserWindow,ipcMain}) => {
      const w = global.testWin = BrowserWindow.getAllWindows()[0];
      w.focus();
      global.ids = [];
      ipcMain.on('terminal:resize', (_,id) => { if (!ids.includes(id)) ids.push(id); });
      if (process.platform === 'win32') {
        const overlay = w.setOverlayIcon.bind(w);
        w.setOverlayIcon = (image, description) => {
          overlay(image,description);
          global.lastIcon = [image?.getSize().width || 0,description];
        };
      }
    });
    for (let i=0;i<3;i++) {
      await page.locator('#new-local').click();
      for(let j=0;j<80 && await app.evaluate(()=>ids.length)<=i;j++) await page.waitForTimeout(50);
      assert.equal(await app.evaluate(()=>ids.length),i+1);
    }
    const send = (index,data) => app.evaluate((_,{index,data})=>{
      testWin.webContents.send('terminal:event',{type:'data',id:ids[index],data,seq:0});
    },{index,data});
    async function check(expected,total) {
      for(let i=0;i<100;i++) {
        const seen = await page.locator('.tab-unread').allTextContents();
        const icon = await app.evaluate(()=>global.lastIcon);
        if(JSON.stringify(seen)===JSON.stringify(expected) && (process.platform!=='win32' ||
          JSON.stringify(icon)===JSON.stringify(total?[64,'Unread notifications: '+total]:[0,'']))) return;
        if(i===99) assert.fail(JSON.stringify({expected,total,seen,icon}));
        await page.waitForTimeout(60);
      }
    }
    await page.waitForFunction(()=>document.hasFocus());
    await send(0,'logs\x1b]9;4;1;20\x07\x07\x1b]9;done\x07');
    await send(1,'\x1b]777;notify;title;message\x1b\\');
    await send(2,'\x07');
    await check(['2','1',''],3);
    await page.locator('#tabs').screenshot({path:'test-results/unread.png'});
    await page.locator('.tab-unread').first().click();
    await check(['','1',''],1);
    await app.evaluate(()=>testWin.minimize());
    for(let i=0;i<40 && !(await app.evaluate(()=>testWin.isMinimized()));i++) await page.waitForTimeout(50);
    assert.equal(await app.evaluate(()=>testWin.isMinimized()),true);
    await send(0,'\x07'.repeat(100));
    await check(['99+','1',''],101);
    await app.evaluate(()=>{testWin.restore();testWin.focus();});
    await check(['','1',''],1);
    page.once('dialog',d=>d.accept());
    await page.locator('.tab-close').nth(1).click();
    await check(['',''],0);
    console.log('Unread counters and native overlay passed.');
  } finally { await app.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
