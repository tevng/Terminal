const manifest = require('../assets/file-icons/manifest.json');
const seti = require('../assets/file-icons/seti/theme.json');
const themes = ['material', 'vscode', 'seti'];
const normalizeTheme = value => themes.includes(value) ? value : 'material';
const extensions = Object.create(null);
for (const [kind, values] of Object.entries({javascript:'js mjs cjs jsx',typescript:'ts tsx mts cts',python:'py pyw pyi ipynb',java:'java class jar',c:'c h',cpp:'cpp cc cxx hpp hxx',rust:'rs',go:'go',html:'html htm',css:'css scss sass less',json:'json jsonc jsonl',yaml:'yaml yml',xml:'xml svg xsl',markdown:'md markdown mdx rst',pdf:'pdf',image:'png jpg jpeg gif webp avif bmp ico tiff tif heic',video:'mp4 mkv mov avi webm m4v',audio:'mp3 wav flac ogg m4a aac',archive:'zip gz tgz bz2 xz tar zst rar 7z',shell:'sh bash zsh fish ps1 bat cmd',database:'db sqlite sqlite3 sql',config:'conf cfg ini toml env properties',font:'woff woff2 ttf otf',word:'doc docx odt rtf',spreadsheet:'xls xlsx ods csv tsv',slides:'ppt pptx odp',latex:'tex bib sty',lock:'lock'})) for (const ext of values.split(' ')) extensions[ext] = kind;
const directoryKinds={src:'folderSrc',source:'folderSrc',lib:'folderSrc',docs:'folderDocs',doc:'folderDocs',images:'folderImages',pictures:'folderImages',assets:'folderImages','.git':'folderGit',node_modules:'folderNode',config:'folderConfig','.config':'folderConfig','.ssh':'folderConfig',tests:'folderTest',test:'folderTest','__tests__':'folderTest'};
function category(entry, opened=false) {
 const name=String(entry.name).toLowerCase();
 if(entry.directory)return (Object.hasOwn(directoryKinds,name)?directoryKinds[name]:null) || (opened?'folderOpen':'folder');
 if(/^dockerfile(?:\.|$)/.test(name)||/^docker-compose\./.test(name))return 'docker';
 if(/^\.git/.test(name))return 'git';
 if(name==='makefile'||name==='.bashrc'||name==='.zshrc')return 'shell';
 if(/(?:^|\.)env(?:\.|$)/.test(name))return 'config';
 if(/(?:^|[-.])lock(?:\.json|\.yaml)?$/.test(name))return 'lock';
 return extensions[name.split('.').pop()] || 'file';
}
function resolveIcon(entry, theme, opened=false) {
 theme=normalizeTheme(theme);const kind=category(entry,opened),name=String(entry.name).toLowerCase();
 if(theme==='seti'&&!entry.directory){
   let key=Object.hasOwn(seti.fileNames,name)?seti.fileNames[name]:undefined;
   const parts=name.split('.');for(let i=1;!key&&i<parts.length;i++){const suffix=parts.slice(i).join('.');if(Object.hasOwn(seti.fileExtensions,suffix))key=seti.fileExtensions[suffix];}
   const language={shell:'shellscript',config:'properties',docker:'dockerfile',git:'ignore',database:'sql',latex:'latex'}[kind]||kind;
   key ||= seti.languageIds[language];
   const definition=seti.iconDefinitions[key||seti.file];
   return {theme,kind,character:String.fromCodePoint(parseInt(definition.fontCharacter.replace(/^\\/,''),16)),color:definition.fontColor};
 }
 if(theme==='seti')return {theme,kind,folder:true};
 return {theme,kind,src:`file-icons/${theme}/${manifest[theme][kind]||manifest[theme].file}`};
}
module.exports={resolveIcon,normalizeTheme,category};
