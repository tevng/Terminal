const {randomUUID}=require('node:crypto');
const {Transform}=require('node:stream');
class TransferProgress {
  constructor(session,operation,send){this.transferId=randomUUID();this.id=session;this.operation=operation;this.send=send;this.totalBytes=0;this.bytes=0;this.totalFiles=0;this.files=0;this.current='';this.state='scanning';this.last=0;this.emit(true);}
  snapshot(){return {type:'transfer',transferId:this.transferId,id:this.id,operation:this.operation,state:this.state,totalBytes:this.totalBytes,bytes:this.bytes,totalFiles:this.totalFiles,skippedFiles:this.skippedFiles||0,files:this.files,current:this.current,error:this.error||'',errorCode:this.errorCode||'',percent:this.state==='completed'?100:this.totalBytes?Math.min(99,Math.floor(this.bytes/this.totalBytes*100)):0};}
  emit(force=false){const now=Date.now();if(force||now-this.last>=100){this.last=now;this.send(this.snapshot());}}
  startFile(name){const first=this.state==='scanning';this.current=name;this.state='transferring';this.emit(first);}
  meter(){return new Transform({transform:(chunk,_encoding,done)=>{this.bytes+=chunk.length;this.emit();done(null,chunk);}});}
  finishFile(){this.files++;this.emit();}
  complete(){this.state='completed';this.emit(true);}
  fail(error){this.state='failed';this.error=error.message;this.errorCode=error.code;this.emit(true);}
}
module.exports={TransferProgress};
