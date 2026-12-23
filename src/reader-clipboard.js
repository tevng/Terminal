export function wireReaderClipboard({panel,content,source,api,t,notify,error,copyTextButton,copySourceButton}) {
  function selectedText(){
    if(document.activeElement===source&&!source.hidden&&source.selectionEnd>source.selectionStart)return source.value.slice(source.selectionStart,source.selectionEnd);
    const selection=window.getSelection();
    if(!selection||selection.isCollapsed||!selection.rangeCount)return '';
    const range=selection.getRangeAt(0);
    if(!content.contains(range.startContainer)||!content.contains(range.endContainer))return '';
    return selection.toString();
  }
  async function write(text){
    if(!text){notify(t('clipboard.noSelection'));return;}
    try{await api.writeClipboard(text);notify(t('clipboard.copied'));}catch(reason){error(reason);}
  }
  const visible=()=>!panel.hidden;
  function copySelection(){const text=visible()?selectedText():'';if(!text)return false;void write(text);return true;}
  for(const button of [copyTextButton,copySourceButton])button.addEventListener('mousedown',event=>event.preventDefault());
  copyTextButton.onclick=()=>void write(selectedText()||content.innerText);
  copySourceButton.onclick=()=>void write(source.value);
  content.tabIndex=0;
  content.addEventListener('pointerdown',event=>{if(event.button===0)content.focus({preventScroll:true});});
  document.addEventListener('pointerdown',event=>{
    if(event.target.closest?.('.terminal-host')&&selectedText())window.getSelection()?.removeAllRanges();
  },true);
  // Capture before xterm's textarea and document-wide terminal shortcuts. A DOM
  // selection in the reader can exist while xterm still owns keyboard focus.
  document.addEventListener('keydown',event=>{
    if(document.querySelector('dialog[open]')||!visible()||event.isComposing||event.keyCode===229||!(event.ctrlKey||event.metaKey)||event.altKey||event.key.toLowerCase()!=='c')return;
    if(!selectedText()&&!panel.contains(document.activeElement))return;
    event.preventDefault();event.stopImmediatePropagation();void write(selectedText());
  },true);
  document.addEventListener('copy',event=>{
    if(document.querySelector('dialog[open]')||!visible())return;const text=selectedText();if(!text)return;
    event.preventDefault();event.stopImmediatePropagation();
    if(event.clipboardData)event.clipboardData.setData('text/plain',text);
    else void write(text);
  },true);
  panel.addEventListener('mousedown',event=>{if(event.button===2&&selectedText())event.preventDefault();},true);
  panel.addEventListener('contextmenu',event=>{
    if(!selectedText())return;event.preventDefault();event.stopPropagation();void write(selectedText());
  });
  return {copySelection,selectedText};
}
