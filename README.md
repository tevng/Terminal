# Terminal

Terminal is an Electron and xterm.js desktop terminal for local shell sessions and SSH connections to Linux hosts.

## Unread notifications (0.6.9)

Background SSH and local tabs count bells (BEL), OSC 9 messages and OSC 777 notify requests. Ordinary output and OSC 9;4 progress do not count. While the window is unfocused or minimized, the selected tab accumulates notifications too. Viewing a tab or closing it clears its count. Hover over a badge for the exact count above 99. The Windows taskbar overlay shows the total. Other platforms use Electron's app badge where supported.

## Getting started

Development requires Node.js 22.12 or later. Linux builds also require a C/C++ toolchain, make, and Python to compile `node-pty`. A portable build is available for Windows x64.

```sh
cd Terminal
npm ci
npm start
```

On Windows, `npm run pack` produces `release/Terminal-<version>/Terminal.exe` alongside its runtime files. `npm run dist` also creates a distributable ZIP. Extract the entire directory and launch the executable from there. The first development run downloads Electron. The portable build stores settings in the current user's application data directory. The app and its shortcuts display the Terminal name and supplied icon. Packaging embeds a multi-size Windows ICO. Terminal reuses an existing settings directory from earlier releases when it finds one, preserving connection profiles, fonts, and host fingerprints.

## Language

Terminal opens in English by default, regardless of the system language. To use Simplified Chinese, open **Settings**, select it under **Language**, and save. The interface updates immediately and remembers your choice.

## Local terminals

Click **+ Local Terminal** in the header or **Open Local Terminal** on the home screen to start Bash in your home directory. Local and SSH tabs share fonts, themes, search, clipboard shortcuts, and the Markdown reader. Type `exit` to close a local tab.

Bash is the only supported local shell. Linux and macOS use the `bash` on your `PATH`. Windows runs Bash in the default WSL distribution, so WSL must be installed.

## Tabs, groups, and split view

- Drag tab labels left or right to reorder tabs. **Ctrl+Tab** follows the displayed order. A tab's **⋯** menu also has **Move Earlier** and **Move Later**.
- Open **⋯** or right-click a tab to create a named group or add the tab to an existing group. Tab groups support SSH sessions and local shells. Choose **No Group** to remove one tab. Click a group name to rename or ungroup it, or drag its label to move the whole group.
- Choose **Split View**, select two or more open tabs, then choose **Side by Side** or **Stacked**. Drag a divider to resize neighboring panes. With a divider focused, use the corresponding arrow keys to resize it.
- Click a pane to direct input and toolbar actions to it. Selecting a tab outside the split replaces the focused pane. **Return to Single View** shows the focused tab. Split changes preserve open sessions and their scrollback.

## Themes and color schemes

Open **Appearance** to choose a UI theme and terminal color scheme. The preview includes a multilingual font sample, emoji, and all 16 ANSI colors. Apply the selection with **Save Appearance**, or dismiss the preview with **Cancel**.

The eight UI themes are Midnight, Graphite, Deep Sea, Forest, Plum, Paper, Sand, and High Contrast. **Follow System** adapts the light or dark UI to the operating system. Themes cover the tabs, toolbar, forms, search, reading panel, and notifications.

The twelve terminal schemes are Mint Night, Graphite Gold, Ocean Blue, Forest Green, Nebula, Ember, Glacier, Phosphor Green, Paper, Sepia, Celadon, and High Contrast. Pick a scheme independently or select **Follow UI Theme**. Saving updates existing tabs and new connections in place and preserves their scrollback. Theme choices persist across restarts and remain independent of font and performance settings.

Schemes control the background, foreground, cursor, selection, and the 16 ANSI colors. xterm handles other colors, including explicit 24-bit RGB values from the remote program. If an application uses fixed light-colored text, choose a compatible terminal scheme or adjust the application's colors.

Theme definitions are in `src/themes.js`, UI style tokens are in `src/themes.css`, and localized theme names are in `i18n/`.

## Fonts and character widths

In **Settings**, enter each font chain as comma-separated names without quotes.

| Use | Default order |
| --- | --- |
| English, digits, and Latin characters | Comic Mono, Consolas |
| Chinese and other CJK characters | NSimSun, SimSun |
| Greek letters and mathematical symbols | Cambria Math, STIX Two Math, Segoe UI Symbol |
| Emoji | Segoe UI Emoji, Noto Color Emoji |
| Other characters | Consolas, NSimSun, Segoe UI Symbol, monospace |

Terminal creates `@font-face local()` aliases with `unicode-range` rules to direct each script or symbol group to its own fallback chain. A global fallback covers remaining glyphs. The app uses fonts already installed on the system.

Terminal measures local fonts against the Latin cell width, using Comic Mono when available, and uses `size-adjust` to calibrate CJK characters and emoji. In the xterm grid, English occupies one cell, CJK and complete emoji graphemes occupy two, and Greek letters and common math symbols occupy one. Settings shows alignment and reports whether the preferred fonts loaded. Visible glyph width can differ from the number of grid cells a character occupies. Settings from older versions migrate the default Latin and CJK fonts once to Comic Mono and NSimSun, then retain user changes.

The experimental xterm Unicode 15 grapheme addon is enabled by default to improve the widths of combined emoji such as 🧑‍💻. Switch to Unicode 11 for remote programs that use older `wcwidth` tables. Alignment still depends on the remote libc and application agreeing with the terminal's width rules. English ligatures use the terminal's standard behavior.

For Microsoft Pinyin, Terminal uses the text committed by the composition-end event. This preserves committed text when Windows Text Services Framework (TSF) replaces the entire hidden input field. The build applies the compatibility patch in `patches/xterm-ime.mjs` to the pinned xterm.js 6.0.0 sources. Application shortcuts yield during composition. The input path handles commit and cancel separately and sends only committed text over SSH. See [xterm.js issue #6049](https://github.com/xtermjs/xterm.js/issues/6049) and [pull request #6051](https://github.com/xtermjs/xterm.js/pull/6051).

## SSH

Terminal supports passwords, encrypted and unencrypted private keys, and the SSH agent. Saved connection profiles store the name, host, port, username, and authentication type. Credentials and private key contents stay in memory. Pick a private key from the file chooser for a manual connection, or use the `IdentityFile` in your SSH config. Agent authentication uses `SSH_AUTH_SOCK` and falls back to the OpenSSH agent named pipe on Windows.

Terminal reads the current user's `~/.ssh/config` when it starts and when you open the connection dialog. On Windows this file is typically `C:\Users\<username>\.ssh\config`. Select an alias in the `~/.ssh/config` group or type the alias and select **Use ~/.ssh/config** as the authentication method. Terminal rereads the file for each connection and treats it as read-only. **Refresh SSH Config** updates the host list immediately.

Supported directives and syntax include multiple `Host` aliases, wildcard and negated patterns, case-insensitive directive names, first-value precedence, `HostName`, `User`, `Port`, multiple `IdentityFile` entries, quoted paths with spaces, `~`, the common `%d/%h/%n/%p/%r` tokens, globbed `Include` paths, `IdentityAgent`, `IdentitiesOnly`, `PreferredAuthentications`, `ServerAliveInterval`, and `ConnectTimeout`. Relative `Include` paths resolve from the user's `.ssh` directory. The host list shows explicit aliases. For a wildcard rule, type an alias that matches it.

`ProxyJump` supports single and multiple hops, including chained jump hosts. Terminal verifies each host fingerprint and can use a separate `IdentityFile` for each hop. A password or passphrase entered in the connection form applies to each hop for that connection.

If key authentication fails and a server permits password login, Terminal prompts for the password for that host. Jump hosts and the destination authenticate separately. Keyboard-interactive challenges, including verification codes, are supported. Terminal can also prompt to unlock an encrypted key. Closing the session cancels outstanding prompts.

After a password dialog closes, Terminal blurs the password field, returns focus to the terminal's plain-text input, and restores Windows WebView focus when the app is in the foreground. This lets the existing input method resume with the system settings intact and without changing how the password is displayed.

Supported `Match` conditions are `all`, `host`, `originalhost`, `user`, and `localuser`. Terminal reports unsupported conditions such as `Match exec` and leaves their commands unexecuted. For jump hosts, use `ProxyJump`. General `ProxyCommand` execution, hardware-key interaction, system-wide `ssh_config`, algorithm overrides, port forwarding, and `RemoteCommand` are outside the current implementation.

On first connection, verify the server's SHA-256 host fingerprint before trusting it. Terminal prompts again if the host key changes. Trusted fingerprints live in `known-hosts.json` in Electron's `userData` directory. This trust store is independent of OpenSSH's `known_hosts`, and the verification prompt remains in place regardless of `StrictHostKeyChecking`.

## Vim, Codex CLI, and Claude CLI

SSH opens a remote PTY using `TERM=xterm-256color`. Terminal also requests `COLORTERM=truecolor` and `TERM_PROGRAM=SilkTerminal`, which the server may reject. The terminal supports 16 and 256 ANSI colors, 24-bit color, the alternate screen, cursor styles, application cursor keys, mouse reporting, bracketed paste, and Unicode. Vim and Neovim receive their usual keys, including Ctrl+C, Ctrl+W, Escape, Alt, and vi commands. Hold Shift to select text when a TUI captures the mouse.

A remote shell exit, channel EOF, or SSH disconnection automatically closes its tab. Closing a background tab keeps the current tab active. Closing the current tab selects a neighbor. When the last tab closes, Terminal returns to the home screen. It shows connection errors in a notification and asks for confirmation when you manually close an active session.

Install and launch Codex CLI and Claude CLI on the remote host as usual. Terminal provides generic terminal protocol support. End-to-end compatibility with Vim, Codex CLI, and Claude CLI on real Linux hosts remains unverified. For multiline input, use the application's own shortcuts, such as backslash followed by Enter in Claude, or use paste. Test complex tmux and emoji layouts against your remote configuration. Terminal sends input only while connected. For long-running tasks, you can use tmux on the host and resume with **Reconnect**.

## Markdown reader

Select Markdown in a terminal and open **Markdown Reader**. With no selection, the reader takes up to 4,000 recent lines or 500,000 characters from the current buffer and joins soft wraps. It supports headings, lists, code blocks, tables, and quotations. You can edit the source text or refresh it manually. To read a file, print it in the terminal, for example with `cat README.md`.

DOMPurify sanitizes the rendered HTML. The reader blocks scripts, images, embedded content, and external link navigation. Markdown parsing runs on demand in the reading panel, leaving the interactive terminal in its VT grid.

## LaTeX math

The reader renders `$...$` and `\(...\)` inline and `$$...$$` and `\[...\]` as display math. KaTeX supports Greek letters, fractions, scripts, integrals, sums, and matrices.

```latex
Inline: $\alpha+\beta=\gamma$

$$
\int_0^\infty e^{-x}\,dx=1
\qquad \begin{pmatrix}a&b\\c&d\end{pmatrix}
$$
```

Rendered math uses the bundled KaTeX fonts. Greek letters in the terminal grid use the Cambria Math chain. Code blocks, inline code, and the terminal grid display the original LaTeX source.

KaTeX and its fonts load on demand from the app bundle. The renderer disables trusted commands and external resources, limits macro expansion and formula size, and allows up to 500 formulas per snapshot and 8,192 characters per formula. Invalid expressions are displayed as source.

## Performance

- The default scrollback is 50,000 lines per session, configurable from 1,000 to 500,000. Older lines roll off when the buffer fills. Actual memory use depends on line width, color attributes, and the number of tabs. Terminal supports up to 24 concurrent sessions.
- SSH and local PTYs pause output after sending each batch. They resume when xterm finishes parsing it and acknowledges the sequence number. UTF-8 decoding preserves split characters across chunks.
- Each tab retains its own xterm instance and buffer. Hidden tabs stop visible drawing and continue parsing output, which can still use CPU under a heavy workload.
- The default DOM renderer avoids WebGL context and texture overhead. With WebGL enabled, only the focused tab holds a context. Other visible panes use DOM. Changing focus releases the previous context and rebuilds the glyph atlas when needed. If initialization fails or the context is lost, Terminal falls back to DOM.
- By default, cursor blinking, smooth scrolling, and transparency are off. Terminal throttles resize events and avoids background resource polling.
- Each input or paste is limited to 1 MiB. When the SSH input queue exceeds 2 MiB, Terminal drops the new input and shows a notification.
- Electron has a baseline Chromium resource cost. The current release keeps scrollback in memory and bounds its size.

## Shortcuts

| Shortcut | Action |
| --- | --- |
| Ctrl+Shift+T | New SSH connection |
| Ctrl+Tab / Ctrl+Shift+Tab | Next / previous tab |
| Ctrl+Shift+W | Close the tab, with confirmation for active sessions |
| Ctrl+Shift+F | Search scrollback. Enter finds the next result, Shift+Enter finds the previous one |
| Ctrl+Shift+M | Markdown reader |
| Ctrl+Shift+C / Ctrl+Shift+V | Copy selection / paste |
| Right-click | Copy and clear a selection, or paste if nothing is selected |
| Ctrl+C | Copy a selection, or send the interrupt key if nothing is selected |

The terminal handles right-click locally. If a TUI captures the mouse, Shift+drag selects text for right-click to copy. Paste honors xterm's bracketed paste mode when the receiving program enables it and keeps the 1 MiB limit.

## Validation

```sh
npm test
npm run test:ui
npm audit
```

`npm test` covers local shells and tests SSH against a loopback ssh2 server. SSH coverage includes PTYs, terminal input, UTF-8 and truecolor output, resizing, output acknowledgments, a 30,000-line transfer, untrusted host rejection, and cleanup.

`npm run test:ui` launches Electron with isolated settings and a loopback SSH service. It tests local and SSH tabs, multilingual fonts, Markdown sanitization, a 30,000-line transfer, tab switching, background output, the alternate screen, DOM fallback, and language settings. Only the test process automatically trusts the fixture host key. Screenshots and measurements are saved in `test-results/`. The measurements include automation delays.

See [xterm.js flow control](https://xtermjs.org/docs/guides/flowcontrol/), [xterm.js terminal options](https://xtermjs.org/docs/api/terminal/interfaces/iterminaloptions/), the [Electron security guide](https://www.electronjs.org/docs/latest/tutorial/security/), and [ssh2](https://github.com/mscdex/ssh2).


## Remote files (0.5.0)

Choose **Remote files** to open a separate browser window. SSH and local terminals share the terminal window; the file window owns its own SSH/SFTP connections and tabs. Closing a terminal connection or the terminal window does not close file connections. Use **New connection** to select an SSH config alias or enter a host manually. Config identities, host verification, ProxyJump and interactive authentication are supported without starting a remote shell.

The Finder-style column browser keeps ancestors visible. Click a directory to expand its children to the right; double-click a file to cache and open it locally. Columns can be resized. Each tab preserves its directory columns and selection.

Dotfiles are hidden initially. **Show hidden files**, sorting field and direction are remembered. Sorting offers name, modification time, creation time, size and type, with folders first. Creation time is fetched on demand using safely quoted GNU `stat` commands; SFTP-only accounts, missing GNU stat, or filesystems without birthtime leave creation time unavailable. Unknown timestamps sort last and are never replaced with modification or inode-change time.

- Upload files/folders using the toolbar or drop local items onto a specific directory column. Download selected items to a local folder. Downloads refuse existing files; uploads offer replace, skip or cancel.
- Right-click to open, copy, cut, paste, rename, download, create folders, prepare dragging, or delete. Copy/paste is within one connection; deleting requires a confirmation click.
- Select a file to prepare its cached drag copy. For folders, use **Prepare to drag** or initiate a drag to start preparation; wait for the ready message, then drag to the local file manager. Native dragging copies cached items.
- Cache settings are in the terminal Settings dialog and apply after restart. Files opened locally are recorded in a per-file-window-session SQLite manifest. Closing the file window or normally exiting the application clears its cached files and database. Local edits are not automatically uploaded. Forced termination or external applications holding file locks can prevent cleanup.

Transfers stream data. A failed folder transfer can leave completed items. Recursive transfer/copy rejects symbolic links; links can be browsed or opened and renamed/deleted without traversing them. Windows-incompatible remote names cannot be downloaded as-is.

Run `npm run test:files` for isolated SFTP desktop tests. OS opening and native drag delivery are stubbed; actual editor and Explorer drag interaction require manual validation.


## File icons and transfer progress (0.6.0)

The file browser's **File icons** selector offers Material Icon Theme, vscode-icons and VS Code Seti. Selections are remembered and switching updates icons locally without reconnecting, fetching the directory again, or changing the selection. Material/vscode-icons bundle a common-type subset, with generic fallback icons; Seti uses its upstream font, file-name/extension associations and inferred language IDs. Folder categories and symlink overlays are supported. All resources are offline, with pinned upstream revisions in `assets/file-icons/sources.json` and licenses alongside the assets and in the distribution notices.

The bottom **Transfers** panel shows upload, download and cache-download tasks. Directory and multi-selection transfers are measured before streaming, then show current file, overall bytes, completed file count and percentage. Scanning is indeterminate; completion reaches 100% only after the destination is finalized. Errors remain visible as failed tasks. Collapse the panel or clear finished tasks; running tasks remain. Progress events are throttled to roughly ten per second per transfer (plus state transitions) and history is bounded to 60 finished/running entries unless more running tasks exist.


## Windows taskbar and terminal handoff (0.6.1)

Right-click Terminal's Windows taskbar icon and choose **Open file manager** to start directly in the independent file window. **Open Terminal** opens or restores the terminal window. The original **Remote files** button remains available. Launches use `--files` or `--terminal`; the running process reuses the corresponding window, and a files-only cold start creates no hidden terminal window. User tasks are registered for installed launches, using the same application ID as the desktop and Start Menu shortcuts. Isolated test launches do not replace the user's taskbar tasks.

Right-click a remote folder (or empty space in a directory column) and choose **Open Terminal here**. This creates an SSH tab in the terminal window on the same server and enters that directory. The terminal uses its own connection, so closing either side does not disconnect the other. Previously supplied manual credentials may be reused in memory; config/agent/interactive authentication may prompt again. Credentials and launch capabilities are never stored on disk. Directory paths are quoted, with PTY control characters encoded before sending them to the shell.

Run `npm run test:launch` to verify cold launches, real second-process routing, window reuse and retained terminal entry points.


## Terminal-to-files navigation (0.6.2)

From a connected SSH tab, **Remote files** now opens an independent SFTP connection to that same server automatically. Repeated clicks reuse its associated file tab. Authenticated connection plans, including config aliases and jump hosts, remain in the main process; credentials are copied only in memory for the new connection. Interactive credentials may still need a new response when reuse is not applicable.

If the shell reports a directory with OSC 7 (`file://host/path`) or OSC 1337 (`CurrentDir=/path`), the browser navigates there. A directory supplied by **Open Terminal here** is also known initially. Submitting terminal input invalidates the old hint until the shell reports again. Unsupported reporting or inaccessible directories fall back to the server's default directory. No directory-probing commands are inserted into the active shell, so vim and interactive CLI programs are not disturbed. Local/empty terminal windows and taskbar launches keep the manual connection entry.

Cache progress rows expire ten seconds after success or failure. Running transfers remain visible. The task list is a compact, scrollable list showing at most three rows at once.


## Upload replacement and delete confirmation (0.6.3)

Uploading an existing regular file offers **Replace**, **Skip** and **Cancel**, with an option to apply the choice to all conflicts in the current batch. New files are streamed to a temporary path before publication. Replacement prefers OpenSSH atomic rename; standard SFTP preserves the original in a temporary backup and rolls back if publication fails. A failed rollback retains the backup and reports its path. Interrupted folder transfers may leave already completed items. Remote symlink/type conflicts are not silently replaced. Skipped files are excluded from byte totals and shown in task details.

Deleting files or folders opens a confirmation dialog listing the selected paths. Confirm with **Delete**, or cancel; no text or filename entry is needed. Folder contents are deleted recursively only after confirmation.


## Markdown Reader clipboard (0.6.4)

Select text in the rendered reader or source editor and use Ctrl+C, Ctrl+Shift+C, or right-click to copy. The main Copy Selection toolbar button also recognizes reader selections. Reader shortcuts take priority over terminal copy/interrupt handling while a reader selection is active.

The reader's **Copy text** button copies the selected text, or the entire rendered preview if no text is selected. **Copy Markdown** copies the source including Markdown/LaTeX notation. Both use the main-process clipboard bridge, preserving Unicode and multi-line code. Terminal clipboard behavior remains covered by the regular desktop suite. Run `npm run test:reader` for the dedicated clipboard regression test.


## Reader links and transient transfer rows (0.6.5)

Markdown Reader web links open in the default browser (HTTP/HTTPS only). Remote file/path links use the SSH connection associated with the reader snapshot: directories open in Remote files, and regular files download into the session cache before opening with the local default application. Relative links resolve against the reported snapshot directory, or the server default directory when unavailable. Absolute paths and standalone inline-code paths are clickable; code blocks and formula markup remain unchanged. Explicit file/SFTP URLs must refer to the connected server. Unsupported protocols and local Windows paths are blocked. Remote links require a live SSH connection.

Upload, download and cache task rows now all disappear ten seconds after completion or failure. Active transfers remain visible; the list still shows at most three rows with scrolling for further tasks.


## Native Windows Bash (0.6.7)

Local terminals on Windows launch the installed Git Bash directly, with MSYS2/other native Bash installations on PATH as fallback. Git for Windows is searched in standard installation locations and relative to git.exe on PATH. The Windows system-directory bash.exe launcher is excluded, and WSL is never used. Missing native Bash installations produce a localized install/PATH message. Linux/macOS continue to resolve Bash from PATH. Existing local shell preferences remain retired.

Run `npm run test:native-bash` on Windows for the real desktop PTY check: Bash version, MINGW/MSYS runtime, command output and clean tab closure on shell exit.


## Platform defaults (0.6.8)

Local terminals use Windows CMD (`%SystemRoot%\System32\cmd.exe`), Linux Bash and macOS Zsh. The Windows selection is native CMD, and the Linux/macOS executables resolve from PATH. Window labels, local tab names, status and exit messages follow the selected platform shell. No shell preference or WSL/Git Bash substitution is used. This supersedes the local-shell behavior described for versions 0.6.6 and 0.6.7.

`npm run test:local` launches the desktop app, evaluates the native shell identity, checks output and verifies that exit closes the tab. Platform-selection unit tests cover all three systems; the desktop test runs on the current host.
