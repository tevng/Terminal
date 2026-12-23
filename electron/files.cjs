const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { pipeline } = require('node:stream/promises');
const posix = path.posix;
const {publishUpload} = require('./upload-replace.cjs');
const { TransferProgress } = require('./transfer-progress.cjs');
const { creationTimes } = require('./creation-times.cjs');
const call = (sftp, method, ...args) => new Promise((resolve, reject) => sftp[method](...args, (error, value) => error ? reject(error) : resolve(value)));
function remotePath(value) {
  if (typeof value !== 'string' || !value || value.length > 8192 || value.includes('\0')) throw Error('Invalid remote path');
  return posix.normalize(value);
}
function safeName(value) {
  if (typeof value !== 'string' || !value || value === '.' || value === '..' || /[\\/\0]/.test(value)) throw Error('Invalid file name');
  return value;
}
class FileService {
  constructor(sessions, root, send = () => {}) {
    this.send = send;
    this.sessions = sessions; this.root = root; this.id = randomUUID(); this.pending = new Set(); this.closed = false; this.downloads = new Map();
    this.dir = null; this.db = null; this.channels = new Map();
  }
  async sftp(id) {
    const session = this.sessions.items.get(id);
    if (!session || session.closed || !session.ready && !session.channel) throw Error('SSH connection is not ready');
    if (!this.channels.has(id)) {
      const pending = new Promise((resolve, reject) => session.client.sftp((err, sftp) => {
        if (err) return reject(err);
        sftp.once('close', () => this.channels.delete(id)); resolve(sftp);
      }));
      this.channels.set(id, pending); pending.catch(() => this.channels.delete(id));
    }
    return this.channels.get(id);
  }
  track(task) {
    if (this.closed) return Promise.reject(Error('File session is closing'));
    const result = Promise.resolve().then(task); this.pending.add(result);
    result.finally(() => this.pending.delete(result)).catch(() => {}); return result;
  }
  async init() {
    if (this.db) return;
    if (!this.initializing) this.initializing = (async () => {
      this.dir = await fs.mkdtemp(path.join(this.root, 'terminal-session-'));
      this.db = new DatabaseSync(path.join(this.dir, 'cache.sqlite'));
      this.db.exec('CREATE TABLE files (token TEXT PRIMARY KEY, session TEXT, remote TEXT, local TEXT, size INTEGER, mtime INTEGER, status TEXT)');
    })();
    await this.initializing;
  }
  async list(id, folder, withCreated = false) {
    const sftp = await this.sftp(id);
    const location = await call(sftp, 'realpath', remotePath(folder));
    const entries = await call(sftp, 'readdir', location);
    const birthtimes = withCreated ? await creationTimes(this.sessions.items.get(id).client, entries.map(e => posix.join(location, e.filename))) : new Map();
    return { path: location, entries: entries.filter(e => !['.', '..'].includes(e.filename)).map(e => ({
      name: e.filename, directory: e.attrs.isDirectory(), link: e.attrs.isSymbolicLink(), size: e.attrs.size, modified: e.attrs.mtime, created: e.attrs.birthtime ?? e.attrs.createtime ?? birthtimes.get(posix.join(location, e.filename)) ?? null
    })).sort((a, b) => Number(b.directory) - Number(a.directory) || a.name.localeCompare(b.name)) };
  }
  cache(id, remote) {
    remote = remotePath(remote); const key = JSON.stringify([id, remote]);
    if (this.downloads.has(key)) return this.downloads.get(key);
    const task = this.cacheFile(id, remote); this.downloads.set(key, task);
    task.finally(() => this.downloads.delete(key)).catch(() => {}); return task;
  }
  async cacheFile(id, remote) {
    remote = remotePath(remote); const sftp = await this.sftp(id); const stat = await call(sftp, 'stat', remote);
    if (!stat.isFile() && !stat.isDirectory()) throw Error('Only files and folders can be cached');
    await fs.mkdir(this.root, { recursive: true }); await this.init();
    const old = this.db.prepare("SELECT * FROM files WHERE session=? AND remote=? AND size=? AND mtime=? AND status='ready'").get(id, remote, stat.size, stat.mtime);
    if (old && stat.isFile()) return old;
    const token = randomUUID(); const folder = path.join(this.dir, token); await fs.mkdir(folder);
    // The remote name never controls the local directory structure.
    const name = posix.basename(remote).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/, '') || 'file';
    const local = path.join(folder, name);
    this.db.prepare('INSERT INTO files VALUES (?,?,?,?,?,?,?)').run(token, id, remote, local, stat.size, stat.mtime, 'downloading');
    try {
      await this.withTransfer(id, 'cache', async progress => {
        await this.measureRemote(id, remote, progress, true);
        if (stat.isDirectory()) await this.download(id, remote, local, progress);
        else {
          progress.startFile(remote);
          await pipeline(sftp.createReadStream(remote), progress.meter(), require('node:fs').createWriteStream(local + '.part', { flags: 'wx' }));
          await fs.rename(local + '.part', local); progress.finishFile();
        }
        this.db.prepare("UPDATE files SET status='ready' WHERE token=?").run(token);
      });
      return { token, session: id, remote, local };
    } catch (e) { await fs.rm(folder, { recursive: true, force: true }); this.db.prepare('DELETE FROM files WHERE token=?').run(token); throw e; }
  }
  async withTransfer(id, operation, task) {
    const progress = new TransferProgress(id, operation, this.send);
    try { const result = await task(progress); progress.complete(); return result; }
    catch (error) { progress.fail(error); throw error; }
  }
  async measureLocal(local, progress) {
    const stat = await fs.lstat(local);
    if (stat.isSymbolicLink()) throw Error('Uploading local symbolic links is not supported');
    if (stat.isDirectory()) for (const name of await fs.readdir(local)) await this.measureLocal(path.join(local, name), progress);
    else if (stat.isFile()) { progress.totalBytes += stat.size; progress.totalFiles++; }
    progress.emit();
  }
  async measureRemote(id, remote, progress, follow = false) {
    const sftp = await this.sftp(id), stat = await call(sftp, follow ? 'stat' : 'lstat', remote);
    if (stat.isSymbolicLink()) throw Error('Downloading symbolic links is not supported');
    if (stat.isDirectory()) {
      for (const entry of await call(sftp, 'readdir', remote)) if (!['.', '..'].includes(entry.filename)) await this.measureRemote(id, posix.join(remote, safeName(entry.filename)), progress);
    } else if (stat.isFile()) { progress.totalBytes += stat.size; progress.totalFiles++; }
    progress.emit();
  }
  async uploadBatch(id, paths, folder, resolveConflict) {
    return this.withTransfer(id, 'upload', async progress => {
      progress.resolveConflict = resolveConflict;
      for (const local of paths) await this.measureLocal(local, progress);
      for (const local of paths) await this.upload(id, local, posix.join(folder, path.basename(local)), progress);
    });
  }
  async downloadBatch(id, paths, folder) {
    return this.withTransfer(id, 'download', async progress => {
      for (const remote of paths) await this.measureRemote(id, remote, progress);
      for (const remote of paths) await this.download(id, remote, path.join(folder, posix.basename(remote)), progress);
    });
  }

  cached(token) {
    const row = typeof token === 'string' && this.db?.prepare("SELECT * FROM files WHERE token=? AND status='ready'").get(token);
    if (!row) throw Error('File is not cached yet'); return row.local;
  }
  async upload(id, local, target, progress) {
    if (!progress) return this.withTransfer(id, 'upload', async value => { await this.measureLocal(local, value); return this.upload(id, local, target, value); });
    const sftp = await this.sftp(id); target = remotePath(target); const stat = await fs.lstat(local);
    if (stat.isSymbolicLink()) throw Error('Uploading local symbolic links is not supported');
    if (stat.isDirectory()) {
      try { await call(sftp, 'mkdir', target); } catch (e) { if (!(await call(sftp, 'stat', target)).isDirectory()) throw e; }
      for (const name of await fs.readdir(local)) await this.upload(id, path.join(local, name), posix.join(target, name), progress);
    } else if (stat.isFile()) {
      let existing;
      try { existing=await call(sftp,'lstat',target); } catch(error) {if(error.code!==2)throw error;}
      if(existing){
        if(!existing.isFile())throw Error('Destination is not a regular file: '+target);
        if(!progress.resolveConflict)throw Error('Destination already exists: '+target);
        const decision=await progress.resolveConflict({target,size:stat.size,existingSize:existing.size});
        if(decision==='skip'){progress.totalBytes-=stat.size;progress.totalFiles--;progress.skippedFiles=(progress.skippedFiles||0)+1;progress.emit(true);return;}
        if(decision!=='replace')throw Error('Upload cancelled');
      }
      const temp = posix.join(posix.dirname(target), '.terminal-upload-' + randomUUID());
      try {
        progress.startFile(target);
        await pipeline(require('node:fs').createReadStream(local), progress.meter(), sftp.createWriteStream(temp, { flags: 'wx', mode: existing ? existing.mode & 0o777 : 0o644 }));
        // Recheck new destinations to avoid overwriting a file created during upload.
        if(!existing)try { await call(sftp,'lstat',target);throw Error('Destination already exists: '+target); }catch(error){if(error.code!==2)throw error;}
        await publishUpload(sftp,temp,target,Boolean(existing));progress.finishFile();
      } catch (e) { await call(sftp, 'unlink', temp).catch(() => {}); throw e; }
    }
  }
  async download(id, remote, local, progress) {
    if (!progress) return this.withTransfer(id, 'download', async value => { await this.measureRemote(id, remote, value); return this.download(id, remote, local, value); });
    const sftp = await this.sftp(id); remote = remotePath(remote); const stat = await call(sftp, 'lstat', remote);
    if (stat.isSymbolicLink()) throw Error('Downloading symbolic links is not supported');
    if (stat.isDirectory()) {
      await fs.mkdir(local);
      for (const entry of await call(sftp, 'readdir', remote)) {
        if (['.', '..'].includes(entry.filename)) continue;
        const name = safeName(entry.filename);
        if (process.platform === 'win32' && /[<>:"|?*]/.test(name)) throw Error('Unsupported local file name: ' + name);
        await this.download(id, posix.join(remote, name), path.join(local, name), progress);
      }
    } else {
      const temp = local + '.terminal-' + randomUUID();
      try {
        progress.startFile(remote);
        await pipeline(sftp.createReadStream(remote), progress.meter(), require('node:fs').createWriteStream(temp, { flags: 'wx' }));
        await fs.copyFile(temp, local, require('node:fs').constants.COPYFILE_EXCL); progress.finishFile();
      } finally { await fs.rm(temp, { force: true }); }
    }
  }
  async copy(id, source, target) {
    const sftp = await this.sftp(id); source = remotePath(source); target = remotePath(target);
    if (target === source || target.startsWith(source.replace(/\/$/, '') + '/')) throw Error('Cannot copy a folder into itself');
    const stat = await call(sftp, 'lstat', source);
    if (stat.isSymbolicLink()) throw Error('Copying symbolic links is not supported');
    if (stat.isDirectory()) {
      await call(sftp, 'mkdir', target);
      for (const e of await call(sftp, 'readdir', source)) if (!['.', '..'].includes(e.filename)) await this.copy(id, posix.join(source, safeName(e.filename)), posix.join(target, e.filename));
    } else await pipeline(sftp.createReadStream(source), sftp.createWriteStream(target, { flags: 'wx' }));
  }
  async mutate(id, action, source, target) {
    const sftp = await this.sftp(id); source = remotePath(source);
    if (action === 'mkdir') return call(sftp, 'mkdir', source);
    if (action === 'rename') {
      target = remotePath(target);
      if (source === '/' || target === source || target.startsWith(source + '/')) throw Error('Invalid move');
      try { await call(sftp, 'lstat', target); throw Error('Destination already exists'); } catch (e) { if (e.code !== 2) throw e; }
      return call(sftp, 'rename', source, target);
    }
    if (action === 'copy') return this.copy(id, source, target);
    if (action === 'delete') {
      if (source === '/') throw Error('Cannot delete the root directory');
      const stat = await call(sftp, 'lstat', source);
      if (stat.isDirectory()) {
        for (const e of await call(sftp, 'readdir', source)) if (!['.', '..'].includes(e.filename)) await this.mutate(id, 'delete', posix.join(source, safeName(e.filename)));
        return call(sftp, 'rmdir', source);
      }
      return call(sftp, 'unlink', source);
    }
    throw Error('Unknown file operation');
  }
  cleanup() {
    return this.cleaning ||= this.dispose();
  }
  async dispose() {
    this.closed = true; await Promise.allSettled([...this.pending]);
    this.db?.close(); this.db = null;
    if (this.dir) {
      const resolved = path.resolve(this.dir);
      if (path.dirname(resolved) !== path.resolve(this.root) || !path.basename(resolved).startsWith('terminal-session-')) throw Error('Invalid cache cleanup path');
      await fs.rm(resolved, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  }
}
module.exports = { FileService, remotePath, safeName, call };
