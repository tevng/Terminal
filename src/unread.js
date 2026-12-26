export function installUnread({sessions, current, api, t}) {
  let pending;
  // Chromium can retain DOM focus even while the native window is minimized.
  let focused = false;
  const viewing = s => focused && s === current();
  function refresh() {
    // Coalesce bursts without relying on animation frames in minimized windows.
    if (pending) return;
    pending = setTimeout(() => {
      pending = null;
      let total = 0;
      for (const s of sessions.values()) {
        const count = s.unread;
        total += count;
        const badge = s.badge;
        badge.hidden = !count;
        badge.textContent = count > 99 ? '99+' : count ? String(count) : '';
        badge.title = count ? t('terminal.unread', {count}) : '';
        if (count) s.label.setAttribute('aria-description', badge.title);
        else s.label.removeAttribute('aria-description');
      }
      api.setUnread(total);
    }, 60);
  }
  function read() {
    const s = current();
    if (s?.unread && viewing(s)) {
      s.unread = 0;
      refresh();
    }
  }
  function setFocus(value) {
    focused = value;
    if (focused) read();
  }
  function attach(s) {
    s.unread = 0;
    const badge = s.badge = document.createElement('span');
    badge.hidden = true;
    badge.className = 'tab-unread';
    badge.setAttribute('aria-hidden','true');
    badge.onclick = () => s.label.click();
    s.label.after(badge);
    function notify() {
      if (!viewing(s) && sessions.has(s.key)) {
        s.unread++;
        refresh();
      }
    }
    s.term.onBell(notify);
    s.term.parser.registerOscHandler(9, value => {
      // ConEmu uses numeric subcommands, including 9;4 for progress.
      if (!value.trim() || /^\d+(?:;|$)/.test(value)) return false;
      notify();
      return true;
    });
    s.term.parser.registerOscHandler(777, value => {
      if (!value.startsWith('notify;')) return false;
      notify();
      return true;
    });
  }
  return {attach, read, refresh, setFocus};
}
