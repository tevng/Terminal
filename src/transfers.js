export function installTransfers(api,t,labelForSession) {
 const panel=document.getElementById('transfer-panel'),list=document.getElementById('transfer-list'),count=document.getElementById('transfer-count');
 const transfers=new Map();
 function remove(id){const item=transfers.get(id);if(!item)return;clearTimeout(item.expiry);item.node.remove();transfers.delete(id);updateCount();}
 document.getElementById('transfer-toggle').onclick=()=>{list.hidden=!list.hidden;};
 document.getElementById('transfer-clear').onclick=()=>{for(const [id,item]of transfers)if(['completed','failed'].includes(item.event.state)){remove(id);}updateCount();};
 function updateCount(){count.textContent=String(transfers.size);panel.hidden=!transfers.size;}
 api.onEvent(event=>{
  if(event.type!=='transfer')return;
  let item=transfers.get(event.transferId);
  if(!item){
   const node=document.createElement('div');node.className='transfer-item';node.dataset.transferId=event.transferId;
   const heading=document.createElement('div');heading.className='transfer-heading';
   const name=document.createElement('strong'),state=document.createElement('span');heading.append(name,state);
   const file=document.createElement('div');file.className='transfer-file';
   const bar=document.createElement('progress');bar.max=100;bar.setAttribute('aria-label',t('transfer.progress'));
   const details=document.createElement('div');details.className='transfer-details';node.append(heading,file,bar,details);list.prepend(node);
   item={node,name,state,file,bar,details,event};transfers.set(event.transferId,item);
  }
  clearTimeout(item.expiry);
  item.event=event;item.node.dataset.state=event.state;item.node.dataset.operation=event.operation;
  item.name.textContent=t('transfer.'+event.operation)+' · '+labelForSession(event.id);
  item.file.textContent=event.current||t('transfer.scanning');item.file.title=event.current||'';
  if(event.state==='scanning')item.bar.removeAttribute('value');else item.bar.value=event.percent;
  item.state.textContent=event.state==='transferring'?event.percent+'%':t('transfer.'+event.state);
  item.details.textContent=event.state==='failed'?t({EEXIST:'transfer.exists',ENOSPC:'transfer.noSpace',EACCES:'transfer.permission',EPERM:'transfer.permission'}[event.errorCode]||'transfer.error',{message:event.error}):t('transfer.details',{bytes:formatBytes(event.bytes),total:formatBytes(event.totalBytes),files:event.files,count:event.totalFiles});
  if(event.skippedFiles)item.details.textContent+=' · '+t('transfer.skipped',{count:event.skippedFiles});
  item.details.title=item.details.textContent;
  if(['completed','failed'].includes(event.state))item.expiry=setTimeout(()=>remove(event.transferId),10000);
  // Keep a bounded history while preserving every running transfer.
  if(transfers.size>60)for(const [id,value]of transfers){if(transfers.size<=60)break;if(['completed','failed'].includes(value.event.state)){remove(id);}}
  updateCount();
 });
}
export function formatBytes(bytes){const units=['B','KB','MB','GB','TB'];let index=0;while(bytes>=1024&&index<units.length-1){bytes/=1024;index++;}return (index?bytes.toFixed(1):bytes)+' '+units[index];}
