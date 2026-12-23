export function createFileIcon(entry, theme, opened, resolveIcon) {
 const definition=resolveIcon(entry,theme,opened),node=document.createElement('span');
 node.className='file-icon themed-icon';node.dataset.iconKind=definition.kind;node.dataset.iconTheme=definition.theme;node.setAttribute('aria-hidden','true');
 if(definition.src){const image=document.createElement('img');image.src=definition.src;image.alt='';image.draggable=false;node.append(image);}
 else if(definition.folder)node.classList.add('seti-folder');
 else {node.classList.add('seti-glyph');node.textContent=definition.character;node.style.color=definition.color;}
 if(entry.link){const badge=document.createElement('span');badge.className='icon-link-badge';badge.textContent='↗';node.append(badge);}
 return node;
}
