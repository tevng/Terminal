export function installFiles({ api, report, current }) {
  document.getElementById('files-open').onclick = () => {const session=current();const remote=session?.state==='ready'&&!session.profile.local;return api.filesWindow(remote?session.sessionId:undefined,remote?session.cwd:undefined).catch(report);};
  const label = document.createElement('label');
  label.innerHTML = '<span data-i18n="files.cacheRoot"></span><div class="row"><input id="files-cache-root" readonly><button id="files-cache-choose" type="button" data-i18n="files.choose"></button></div><small data-i18n="files.cacheHint"></small>';
  const form = document.getElementById('settings-form');form.insertBefore(label, form.querySelector('.dialog-actions'));
  api.filesRoot().then(root => document.getElementById('files-cache-root').value = root).catch(report);
  document.getElementById('files-cache-choose').onclick = async () => {try {const root=await api.filesChooseRoot();if(root)document.getElementById('files-cache-root').value=root;}catch(error){report(error);}};
}
