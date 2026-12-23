function reportedDirectory(value,code=7){
 try {
  let folder;
  if(code===7){const url=new URL(value);if(url.protocol!=='file:'||url.username||url.password||url.search||url.hash)return null;folder=decodeURIComponent(url.pathname);}
  else if(code===1337&&value.startsWith('CurrentDir='))folder=value.slice(11);
  if(typeof folder!=='string'||!folder.startsWith('/')||folder.includes('\0')||new TextEncoder().encode(folder).length>8192)return null;
  return folder;
 }catch{return null;}
}
module.exports={reportedDirectory};
