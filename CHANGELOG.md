# Changelog

[README](README.md) · [Current user guide](docs/guide.md)

## 0.6.9 — Unread notifications

Background SSH and local tabs count bells (BEL), OSC 9 messages and OSC 777 notify requests. Ordinary output and OSC 9;4 progress do not count. While the window is unfocused or minimized, the selected tab accumulates notifications too. Viewing a tab or closing it clears its count. Hover over a badge for the exact count above 99. The Windows taskbar overlay shows the total. Other platforms use Electron's app badge where supported.

## 0.6.8 — Platform defaults

Local terminals use Windows CMD (`%SystemRoot%\System32\cmd.exe`), Linux Bash and macOS Zsh. The Windows selection is native CMD, and the Linux/macOS executables resolve from PATH. Window labels, local tab names, status and exit messages follow the selected platform shell. No shell preference or WSL/Git Bash substitution is used. This replaces the earlier Bash-only setup.

`npm run test:local` launches the desktop app, evaluates the native shell identity, checks output and verifies that exit closes the tab. Platform-selection unit tests cover all three systems. The desktop test runs on the current host.

## 0.6.7 — Native Windows Bash

Local terminals on Windows launch the installed Git Bash directly, with MSYS2/other native Bash installations on PATH as fallback. Git for Windows is searched in standard installation locations and relative to git.exe on PATH. The Windows system-directory bash.exe launcher is excluded, and WSL is never used. Missing native Bash installations produce a localized install/PATH message. Linux/macOS continue to resolve Bash from PATH. Existing local shell preferences remain retired.

Run `npm run test:native-bash` on Windows for the desktop PTY check covering the Bash version, MINGW/MSYS runtime, command output and clean tab closure on shell exit.

## 0.6.5 — Reader links and transient transfer rows

Markdown Reader web links open in the default browser (HTTP/HTTPS only). Remote file/path links use the SSH connection associated with the reader snapshot. Directories open in Remote files, and regular files download into the session cache before opening with the local default application. Relative links resolve against the reported snapshot directory, or the server default directory when unavailable. Absolute paths and standalone inline-code paths are clickable. Code blocks and formula markup remain unchanged. Explicit file/SFTP URLs must refer to the connected server. Unsupported protocols and local Windows paths are blocked. Remote links require a live SSH connection.

Upload, download and cache task rows now all disappear ten seconds after completion or failure. Active transfers remain visible. The list still shows at most three rows with scrolling for further tasks.

## 0.6.4 — Markdown Reader clipboard

Select text in the rendered reader or source editor and use Ctrl+C, Ctrl+Shift+C, or right-click to copy. The main Copy Selection toolbar button also recognizes reader selections. Reader shortcuts take priority over terminal copy/interrupt handling while a reader selection is active.

The reader's **Copy text** button copies the selected text, or the entire rendered preview if no text is selected. **Copy Markdown** copies the source including Markdown/LaTeX notation. Both use the main-process clipboard bridge, preserving Unicode and multi-line code. Terminal clipboard behavior remains covered by the regular desktop suite. Run `npm run test:reader` for the dedicated clipboard regression test.

## 0.6.3 — Upload replacement and delete confirmation

Uploading an existing regular file offers **Replace**, **Skip** and **Cancel**, with an option to apply the choice to all conflicts in the current batch. New files are streamed to a temporary path before publication. Replacement prefers OpenSSH atomic rename. Standard SFTP preserves the original in a temporary backup and rolls back if publication fails. A failed rollback retains the backup and reports its path. Interrupted folder transfers may leave already completed items. Remote symlink/type conflicts are not silently replaced. Skipped files are excluded from byte totals and shown in task details.

Deleting files or folders opens a confirmation dialog listing the selected paths. Confirm with **Delete**, or cancel. No text or filename entry is needed. Folder contents are deleted recursively only after confirmation.

## 0.6.2 — Terminal-to-files navigation

From a connected SSH tab, **Remote files** now opens an independent SFTP connection to that same server automatically. Repeated clicks reuse its associated file tab. Authenticated connection plans, including config aliases and jump hosts, remain in the main process. Credentials are copied only in memory for the new connection. Interactive credentials may still need a new response when reuse is not applicable.

If the shell reports a directory with OSC 7 (`file://host/path`) or OSC 1337 (`CurrentDir=/path`), the browser navigates there. A directory supplied by **Open Terminal here** is also known initially. Submitting terminal input invalidates the old hint until the shell reports again. Unsupported reporting or inaccessible directories fall back to the server's default directory. No directory-probing commands are inserted into the active shell, so vim and interactive CLI programs are not disturbed. Local/empty terminal windows and taskbar launches keep the manual connection entry.

Cache progress rows expire ten seconds after success or failure. Running transfers remain visible. The task list is a compact, scrollable list showing at most three rows at once.

## 0.6.1 — Windows taskbar and terminal handoff

Right-click Terminal's Windows taskbar icon and choose **Open file manager** to start directly in the independent file window. **Open Terminal** opens or restores the terminal window. The original **Remote files** button remains available. Launches use `--files` or `--terminal`. The running process reuses the corresponding window, and a files-only cold start creates no hidden terminal window. User tasks are registered for installed launches, using the same application ID as the desktop and Start Menu shortcuts. Isolated test launches do not replace the user's taskbar tasks.

Right-click a remote folder (or empty space in a directory column) and choose **Open Terminal here**. This creates an SSH tab in the terminal window on the same server and enters that directory. The terminal uses its own connection, so closing either side does not disconnect the other. Previously supplied manual credentials may be reused in memory. Config/agent/interactive authentication may prompt again. Credentials and launch capabilities are never stored on disk. Directory paths are quoted, with PTY control characters encoded before sending them to the shell.

Run `npm run test:launch` to verify cold launches, real second-process routing, window reuse and retained terminal entry points.

## 0.6.0 — File icons and transfer progress

The file browser's **File icons** selector offers Material Icon Theme, vscode-icons and VS Code Seti. Selections are remembered and switching updates icons locally without reconnecting, fetching the directory again, or changing the selection. Material/vscode-icons bundle a common-type subset, with generic fallback icons. Seti uses its upstream font, file-name/extension associations and inferred language IDs. Folder categories and symlink overlays are supported. All resources are offline, with pinned upstream revisions in `assets/file-icons/sources.json` and licenses alongside the assets and in the distribution notices.

The bottom **Transfers** panel shows upload, download and cache-download tasks. Directory and multi-selection transfers are measured before streaming, then show current file, overall bytes, completed file count and percentage. Scanning is indeterminate. Completion reaches 100% only after the destination is finalized. Errors remain visible as failed tasks. Collapse the panel or clear finished tasks. Running tasks remain. Progress events are throttled to roughly ten per second per transfer (plus state transitions) and history is bounded to 60 finished/running entries unless more running tasks exist.

## 0.5.0 — Remote files

Choose **Remote files** to open a separate browser window. SSH and local terminals share the terminal window. The file window owns its own SSH/SFTP connections and tabs. Closing a terminal connection or the terminal window does not close file connections. Use **New connection** to select an SSH config alias or enter a host manually. Config identities, host verification, ProxyJump and interactive authentication are supported without starting a remote shell.

The Finder-style column browser keeps ancestors visible. Click a directory to expand its children to the right. Double-click a file to cache and open it locally. Columns can be resized. Each tab preserves its directory columns and selection.

Dotfiles are hidden initially. **Show hidden files**, sorting field and direction are remembered. Sorting offers name, modification time, creation time, size and type, with folders first. Creation time is fetched on demand using safely quoted GNU `stat` commands. SFTP-only accounts, missing GNU stat, or filesystems without birthtime leave creation time unavailable. Unknown timestamps sort last and are never replaced with modification or inode-change time.

- Upload files/folders using the toolbar or drop local items onto a specific directory column. Download selected items to a local folder. Downloads refuse existing files. Uploads offer replace, skip or cancel.
- Right-click to open, copy, cut, paste, rename, download, create folders, prepare dragging, or delete. Copy/paste is within one connection. Deleting requires a confirmation click.
- Select a file to prepare its cached drag copy. For folders, use **Prepare to drag** or initiate a drag to start preparation. Wait for the ready message, then drag to the local file manager. Native dragging copies cached items.
- Cache settings are in the terminal Settings dialog and apply after restart. Files opened locally are recorded in a per-file-window-session SQLite manifest. Closing the file window or normally exiting the application clears its cached files and database. Local edits are not automatically uploaded. Forced termination or external applications holding file locks can prevent cleanup.

Transfers stream data. A failed folder transfer can leave completed items. Recursive transfer/copy rejects symbolic links. Links can be browsed or opened and renamed/deleted without traversing them. Windows-incompatible remote names cannot be downloaded as-is.

Run `npm run test:files` for isolated SFTP desktop tests. OS opening and native drag delivery are stubbed. Actual editor and Explorer drag interaction require manual validation.
