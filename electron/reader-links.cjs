const scheme=/^[a-z][a-z0-9+.-]*:/i;
function readerLink(value){
 if(typeof value!=='string'||!value.trim()||value.length>8192||/[\x00-\x1f\x7f]/.test(value))return null;
 value=value.trim();
 try{
  if(/^https?:/i.test(value)){const url=new URL(value);if(!['http:','https:'].includes(url.protocol)||url.username||url.password)return null;return {kind:'web',url:url.href};}
  if(/^(file|sftp):/i.test(value)){const url=new URL(value);if(url.username||url.password||url.search||url.hash)return null;const pathname=decodeURIComponent(url.pathname);if(pathname.includes('\0')||!pathname.startsWith('/'))return null;return {kind:'remote',path:pathname,host:url.hostname};}
  if(scheme.test(value)||value.startsWith('//')||value.startsWith('#'))return null;
  const pathname=decodeURIComponent(value);if(pathname.includes('\0')||pathname.includes('\\'))return null;
  return {kind:'remote',path:pathname};
 }catch{return null;}
}
module.exports={readerLink};
