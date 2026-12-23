const { BrowserWindow, ipcMain, dialog, shell, nativeImage } = require('electron');
const fs = require('node:fs/promises'), path = require('node:path');
const { pathToFileURL } = require('node:url');
const { Sessions } = require('./ssh.cjs');
const { FileService } = require('./files.cjs');
class FileWindows {
  constructor(options) {
    Object.assign(this, options); this.pending = new Map(); this.grants = new Set(); this.keys = new Set(); this.retired = new Set(); this.profiles = new Map(); this.launches = new Map(); this.sources = new Map(); this.browserReady = false;
    this.url = pathToFileURL(path.join(__dirname, '../dist/browser.html')).href;
    const trusted = e => { if (!this.win || this.win.isDestroyed() || e.sender !== this.win.webContents || e.senderFrame?.url !== this.url) throw Error('Untrusted file window'); };
    const handle = (name, fn) => ipcMain.handle('browser:' + name, (event, ...args) => { trusted(event); return fn(...args); });
    handle('ready',()=>{this.browserReady=true;return this.takeLaunches();});
    handle('connect-launch',async token=>{
      const request=this.launches.get(token);if(!request)throw Error('File launch request expired');
      this.launches.delete(token);
      const id=await this.sessions.connect(request.profile,{cols:80,rows:24},true);
      this.profiles.set(id,request.profile);this.sources.set(request.source,id);
      return {id,folder:request.folder,action:request.action};
    });
    handle('info', async () => ({ settings: await this.readSettings(), config: await this.configStore.list() }));
    handle('connect', async p => {
      if (!p || typeof p.host !== 'string') throw Error('Invalid host');
      if (p.auth === 'config') {
        await this.configStore.load(); const plan = this.configStore.plan(p.host).map(hop => ({...hop,auth:'config',password:String(p.password || ''),passphrase:String(p.passphrase || '')}));
        const id=await this.sessions.connect({...plan.at(-1),plan}, {cols:80,rows:24}, true);this.profiles.set(id,{...p});return id;
      }
      const profile={host:p.host,port:p.port,username:p.username,auth:p.auth,password:p.password,keyPath:p.keyPath,passphrase:p.passphrase};const id=await this.sessions.connect(profile, {cols:80,rows:24}, true);this.profiles.set(id,profile);return id;
    });
    handle('open-terminal',async (id,folder)=>{const profile=this.profiles.get(id);if(!profile||!this.sessions.items.has(id))throw Error('Connection closed');const sftp=await this.service.sftp(id);const canonical=await require('./files.cjs').call(sftp,'realpath',require('./files.cjs').remotePath(folder));if(!(await require('./files.cjs').call(sftp,'stat',canonical)).isDirectory())throw Error('Choose a folder');await this.openTerminal({...profile},canonical);});
    handle('close', id => this.sessions.close(id));
    handle('auth', (id, answers) => {
      const item=this.pending.get(id);if(!item)return;
      if(answers!==null && (!Array.isArray(answers)||answers.length>16||answers.some(a=>typeof a!=='string'||a.length>4096)))throw Error('Invalid authentication response');
      clearTimeout(item.timer);this.pending.delete(id);answers===null?item.reject(Error('Authentication cancelled')):item.resolve(answers);
    });
    handle('key', async () => {const r=await dialog.showOpenDialog(this.win,{properties:['openFile']});if(r.canceled)return null;this.keys.add(r.filePaths[0]);return r.filePaths[0];});
    handle('list',(id,p,created)=>this.service.track(()=>this.service.list(id,p,created===true)));
    handle('resolve-target',async (id,value)=>{
      const {call,remotePath}=require('./files.cjs'),sftp=await this.service.sftp(id);let remote=value;remotePath(remote);
      if(remote.startsWith('~/'))remote=path.posix.join(await call(sftp,'realpath','.'),remote.slice(2));
      const canonical=await call(sftp,'realpath',remotePath(remote)),stat=await call(sftp,'stat',canonical);return {path:canonical,directory:stat.isDirectory()};
    });
    handle('cache',(id,p)=>this.service.track(async()=>({token:(await this.service.cache(id,p)).token})));
    handle('open',token=>shell.openPath(this.service.cached(token)));
    handle('choose-upload',async folder=>{const r=await dialog.showOpenDialog(this.win,{properties:[folder?'openDirectory':'openFile','multiSelections']});if(r.canceled)return [];r.filePaths.forEach(p=>this.grants.add(p));return r.filePaths;});
    handle('upload',(id,paths,folder)=>this.service.track(async()=>{
      if(!Array.isArray(paths)||paths.length>1000||paths.some(p=>!this.grants.has(p)))throw Error('Choose files first');
      let batchChoice;
      const decide=async conflict=>{
        if(batchChoice)return batchChoice;
        const result=await dialog.showMessageBox(this.win,{type:'question',title:this.t('files.replaceTitle'),message:this.t('files.replaceMessage'),detail:conflict.target,buttons:[this.t('files.replace'),this.t('files.skip'),this.t('files.cancel')],defaultId:1,cancelId:2,noLink:true,checkboxLabel:this.t('files.applyBatch'),checkboxChecked:false});
        const choice=['replace','skip','cancel'][result.response]||'cancel';if(result.checkboxChecked&&choice!=='cancel')batchChoice=choice;return choice;
      };
      if(paths.length)await this.service.uploadBatch(id,paths,folder,decide);
    }));
    handle('download',(id,paths)=>this.service.track(async()=>{
      if(!Array.isArray(paths)||paths.length>1000)throw Error('Invalid selection');
      const r=await dialog.showOpenDialog(this.win,{properties:['openDirectory','createDirectory']});if(r.canceled)return;
      for(const remote of paths){const name=path.posix.basename(remote);if(!name||['.','..'].includes(name)||/[<>:"\\|?*]/.test(name))throw Error('Invalid local file name');}
      if(paths.length)await this.service.downloadBatch(id,paths,r.filePaths[0]);
    }));
    handle('mutate',(id,action,source,target)=>this.service.track(()=>this.service.mutate(id,action,source,target)));
    ipcMain.on('browser:drop',(event,paths)=>{trusted(event);if(Array.isArray(paths)&&paths.length<=1000)for(const p of paths)if(typeof p==='string'&&path.isAbsolute(p))this.grants.add(p);});
    ipcMain.on('browser:drag',(event,tokens)=>{try{trusted(event);if(!Array.isArray(tokens)||!tokens.length||tokens.length>1000)return;event.sender.startDrag({files:tokens.map(token=>this.service.cached(token)),icon:nativeImage.createFromPath(path.join(__dirname,'../dist/terminal.png')).resize({width:32,height:32})});}catch(error){this.send({type:'error',message:error.message});}});
  }
  send(event) {if(this.win&&!this.win.isDestroyed())this.win.webContents.send('browser:event',event);}
  takeLaunches(){return [...this.launches].filter(([,request])=>!request.dispatched).map(([token,request])=>{request.dispatched=true;const p=request.profile;return {token,label:p.alias||p.host};});}
  async openFromTerminal(source,profile,folder,action){
    await this.open();
    const existing=this.sources.get(source);
    if(existing&&this.sessions.items.has(existing)){this.send({type:'focus-directory',id:existing,folder,action});return;}
    const pending=[...this.launches.values()].find(request=>request.source===source);
    if(pending){pending.folder=folder;pending.action=action;return;}
    if(this.launches.size+this.sessions.items.size>=24)throw Error('Too many file connections');
    if(profile.auth==='key')this.keys.add(profile.keyPath);
    const token=require('node:crypto').randomUUID();this.launches.set(token,{source,profile,folder,action});
    if(this.browserReady)for(const request of this.takeLaunches())this.send({type:'launch-connection',...request});
  }
  async open() {
    if(this.win&&!this.win.isDestroyed()){if(this.win.isMinimized())this.win.restore();this.win.show();this.win.focus();return;}
    this.browserReady=false;
    const win=this.win=new BrowserWindow({width:1280,height:820,minWidth:850,minHeight:520,title:'Terminal · Files',backgroundColor:'#171d25',icon:path.join(__dirname,'../dist/terminal.ico'),webPreferences:{preload:path.join(__dirname,'files-preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false}});
    win.setMenuBarVisibility(false);win.webContents.setWindowOpenHandler(()=>({action:'deny'}));win.webContents.on('will-navigate',e=>e.preventDefault());
    const sessions=this.sessions=new Sessions({send:event=>{this.send(event);if(event.type==='closed'){this.profiles.delete(event.id);for(const [source,id]of this.sources)if(id===event.id)this.sources.delete(source);}if(event.type==='closed')for(const [key,item]of this.pending)if(item.session===event.id){clearTimeout(item.timer);item.reject(Error('Connection closed'));this.pending.delete(key);}},t:this.t,verify:(p,hash)=>this.verify(p,hash,win),agent:process.env.SSH_AUTH_SOCK||(process.platform==='win32'?'\\\\.\\pipe\\openssh-ssh-agent':undefined),readKey:async(file,fromConfig)=>{if(!fromConfig&&!this.keys.has(file))throw Error('Choose key first');const stat=await fs.stat(file);if(!stat.isFile()||stat.size>1048576)throw Error('Invalid key');return fs.readFile(file);},requestAuth:details=>new Promise((resolve,reject)=>{const requestId=require('node:crypto').randomUUID();const timer=setTimeout(()=>{this.pending.delete(requestId);reject(Error('Authentication timed out'));this.send({type:'auth-cancel',requestId});},120000);this.pending.set(requestId,{resolve,reject,timer,session:details.id});this.send({...details,type:'auth',requestId});})});
    const service=this.service=new FileService(sessions,this.cacheRoot,event=>{if(this.win===win)this.send(event);});
    win.webContents.on('render-process-gone',()=>sessions.closeAll());
    win.on('closed',()=>{sessions.closeAll();this.win=null;this.browserReady=false;this.launches.clear();this.sources.clear();const task=service.cleanup();this.retired.add(task);task.finally(()=>this.retired.delete(task)).catch(()=>{});});
    await win.loadURL(this.url);
  }
  async cleanup() {this.sessions?.closeAll();await Promise.all([...this.retired,this.service?.cleanup()]);}
}
module.exports={FileWindows};
