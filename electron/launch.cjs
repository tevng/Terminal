const path = require('node:path');
function launchMode(argv) { return argv.includes('--files') ? 'files' : 'terminal'; }
function userTasks(executable, appPath, packaged, t) {
  const prefix=packaged?'':JSON.stringify(appPath)+' ';
  return [{program:executable,arguments:prefix+'--files',iconPath:executable,iconIndex:0,title:t('taskbar.files'),description:t('taskbar.filesDescription'),workingDirectory:path.dirname(executable)},
    {program:executable,arguments:prefix+'--terminal',iconPath:executable,iconIndex:0,title:t('taskbar.terminal'),description:t('taskbar.terminalDescription'),workingDirectory:path.dirname(executable)}];
}
function directoryCommand(folder) {
  if(typeof folder!=='string'||!folder.startsWith('/')||folder.includes('\0')||Buffer.byteLength(folder)>8192)throw Error('Invalid remote directory');
  if(/[\x01-\x1f\x7f]/.test(folder)) {
    const octal=[...Buffer.from(folder)].map(byte=>'\\0'+byte.toString(8).padStart(3,'0')).join('');
    return "__terminal_dir=$(printf '%b_' '"+octal+"'); cd -- \"${__terminal_dir%_}\"; unset __terminal_dir\r";
  }
  return "cd -- '"+folder.replace(/'/g,"'\\''")+"'\r";
}
module.exports={launchMode,userTasks,directoryCommand};
