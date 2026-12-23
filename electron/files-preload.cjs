const { contextBridge, ipcRenderer, webUtils } = require('electron');
const invoke=(action,...args)=>ipcRenderer.invoke('browser:'+action,...args);
contextBridge.exposeInMainWorld('silk',{
 openTerminal:(id,folder)=>invoke('open-terminal',id,folder),
 ready:()=>invoke('ready'),connectLaunch:token=>invoke('connect-launch',token),
 info:()=>invoke('info'),connect:p=>invoke('connect',p),close:id=>invoke('close',id),answerAuth:(id,answers)=>invoke('auth',id,answers),chooseKey:()=>invoke('key'),
 resolveTarget:(id,value)=>invoke('resolve-target',id,value),
 filesList:(id,p,created)=>invoke('list',id,p,created===true),filesCache:(id,p)=>invoke('cache',id,p),filesOpen:token=>invoke('open',token),filesChooseUpload:folder=>invoke('choose-upload',folder===true),
 filesUpload:(id,paths,folder)=>invoke('upload',id,paths,folder),filesDownload:(id,paths)=>invoke('download',id,paths),filesMutate:(id,action,source,target)=>invoke('mutate',id,action,source,target),
 filesDropped:files=>{const paths=files.map(file=>webUtils.getPathForFile(file)).filter(Boolean);ipcRenderer.send('browser:drop',paths);return paths;},filesDrag:tokens=>ipcRenderer.send('browser:drag',tokens),
 onEvent:fn=>{const listener=(_e,event)=>fn(event);ipcRenderer.on('browser:event',listener);return()=>ipcRenderer.removeListener('browser:event',listener);}
});
