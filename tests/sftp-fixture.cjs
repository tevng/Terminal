const fs = require('node:fs');
const path = require('node:path');
const { utils } = require('ssh2');
const { STATUS_CODE: S, OPEN_MODE: O } = utils.sftp;
function attachSftp(session, root, options = {}) {
  session.on('exec', (_accept, reject) => reject());
  session.on('sftp', accept => {
    const s = accept(), handles = new Map(); let next = 0;
    const local = remote => {
      const p = path.resolve(root, '.' + path.posix.resolve('/', remote));
      if (p !== root && !p.startsWith(root + path.sep)) throw Error('Outside fixture'); return p;
    };
    const fail = (id, e) => s.status(id, e.code === 'ENOENT' ? S.NO_SUCH_FILE : S.FAILURE, e.message);
    const handler = (name, fn) => s.on(name, (id, ...args) => { try { fn(id, ...args); } catch (e) { fail(id, e); } });
    const handle = value => { const token = Buffer.alloc(4); token.writeUInt32BE(++next); handles.set(next, value); return token; };
    const get = token => handles.get(token.readUInt32BE());
    const attrs = stat => ({ mode: stat.mode, size: stat.size, uid: 0, gid: 0, atime: Math.floor(stat.atimeMs/1000), mtime: Math.floor(stat.mtimeMs/1000) });
    handler('REALPATH', (id, p) => s.name(id, [{filename:path.posix.resolve('/', p), longname:'', attrs:{}}]));
    for (const method of ['STAT','LSTAT']) handler(method, (id,p) => s.attrs(id, attrs(fs[method === 'STAT' ? 'statSync' : 'lstatSync'](local(p)))));
    handler('OPENDIR', (id,p) => { const names=fs.readdirSync(local(p)); s.handle(id,handle({p,names})); });
    handler('READDIR',(id,h)=>{const item=get(h); if(!item.names.length)return s.status(id,S.EOF); const names=item.names.splice(0); s.name(id,names.map(name=>({filename:name,longname:name,attrs:attrs(fs.lstatSync(path.join(local(item.p),name)))})));});
    handler('OPEN',(id,p,flags)=>{let mode=(flags&O.WRITE)?((flags&O.EXCL)?'wx':'w'):'r'; s.handle(id,handle({fd:fs.openSync(local(p),mode)}));});
    handler('READ',(id,h,offset,length)=>{const b=Buffer.alloc(length),n=fs.readSync(get(h).fd,b,0,length,offset);if(n){if(options.readDelay)setTimeout(()=>{if(!s.destroyed)s.data(id,b.subarray(0,n));},options.readDelay);else s.data(id,b.subarray(0,n));}else s.status(id,S.EOF);});
    handler('WRITE',(id,h,offset,data)=>{fs.writeSync(get(h).fd,data,0,data.length,offset);s.status(id,S.OK);});
    handler('FSTAT',(id,h)=>s.attrs(id,attrs(fs.fstatSync(get(h).fd))));
    handler('CLOSE',(id,h)=>{const item=get(h);if(item.fd!==undefined)fs.closeSync(item.fd);handles.delete(h.readUInt32BE());s.status(id,S.OK);});
    handler('MKDIR',(id,p)=>{fs.mkdirSync(local(p));s.status(id,S.OK);});
    handler('RMDIR',(id,p)=>{fs.rmdirSync(local(p));s.status(id,S.OK);});
    handler('REMOVE',(id,p)=>{fs.unlinkSync(local(p));s.status(id,S.OK);});
    handler('RENAME',(id,a,b)=>{if(fs.existsSync(local(b)))throw Error('Exists');fs.renameSync(local(a),local(b));s.status(id,S.OK);});
    s.on('close',()=>{for(const item of handles.values())if(item.fd!==undefined)try{fs.closeSync(item.fd);}catch{}});
  });
}
module.exports={attachSftp};
