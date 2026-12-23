const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {resolveIcon,normalizeTheme}=require('../src/file-icons.cjs');
test('three vendored icon themes recognize file names, multi-part extensions and unknown files',()=>{
 for(const theme of ['material','vscode','seti']){
   for(const name of ['index.ts','main.py','README.md','image.png','Dockerfile','.gitignore','backup.tar.gz','unknown.nosuchext']){
     const icon=resolveIcon({name,directory:false},theme);assert.equal(icon.theme,theme);
     if(icon.src)assert.ok(fs.existsSync(path.join(__dirname,'../assets',icon.src)));
     else assert.ok(icon.character.codePointAt(0)>0);
   }
 }
 assert.equal(resolveIcon({name:'program.py'},'material').kind,'python');assert.equal(resolveIcon({name:'src',directory:true},'vscode').kind,'folderSrc');assert.equal(normalizeTheme('__proto__'),'material');
 assert.notEqual(resolveIcon({name:'index.ts'},'seti').character,resolveIcon({name:'main.py'},'seti').character);
 assert.notEqual(resolveIcon({name:'index.ts'},'seti').character,resolveIcon({name:'image.png'},'seti').character);
});
