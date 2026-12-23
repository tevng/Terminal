# Terminal repository guide

Terminal is an Electron and xterm.js desktop client for local terminal sessions and Linux SSH hosts. The README documents Node.js 22.12 or newer and Windows x64 portable packaging.

## Code map

- `electron/main.cjs` and `electron/preload.cjs` define the Electron window and its IPC bridge. The main process owns SSH credentials, key file selection, host key verification, and settings persistence.
- `electron/config.cjs` resolves user SSH configuration, including `Include` and `ProxyJump`. `electron/ssh.cjs` manages authentication, PTYs, session cleanup, and output backpressure. The renderer acknowledges each output batch after xterm parses it.
- `electron/files.cjs` implements SFTP operations over existing SSH sessions and owns the per-process SQLite cache. `electron/files-window.cjs` owns the independent file window and its SFTP-only connections. `src/browser.js`, `src/browser.css`, and `src/file-sort.cjs` implement tabs, columns, filtering, sorting and file interactions. `src/files.js` opens the window and configures caching from the terminal window.
- `src/file-icons.cjs` resolves vendored icon themes from `assets/file-icons/`; keep upstream revisions and licenses with those assets. `electron/transfer-progress.cjs` reports streamed byte progress, and `src/transfers.js` renders task cards.
- `electron/launch.cjs` defines Windows taskbar actions, launch mode parsing and safe SSH directory commands. `electron/main.cjs` routes single-instance launches and keeps one-use terminal handoff capabilities in memory.
- `electron/local.cjs` launches the platform default: Windows CMD, Linux Bash, macOS Zsh. Windows must launch the native system cmd.exe, never WSL or Git Bash. SSH and local sessions share terminal event and input handling.
- `src/app.js` manages terminal tabs and connects xterm to the IPC bridge. `src/fonts.js`, `src/appearance.js`, `src/themes.js`, and `src/themes.css` handle font calibration and appearance. `src/clipboard.js` handles terminal copy and paste.
- `src/reader-clipboard.js` owns reader selection, keyboard/right-click copying and text/source copy buttons; reader clipboard actions must not reach xterm input.
- `electron/reader-links.cjs` is the shared reader-link allowlist. Web links must be revalidated in the main process; remote links must stay on the snapshot SSH host and use the file-service cache.
- `src/markdown.js` renders terminal selections and buffer snapshots with Marked, DOMPurify, and KaTeX. The renderer loads this module when the reading panel needs it.
- `i18n/` contains the shared message catalogs and multilingual text samples. English is the default locale. Keep documentation and comments in English and non-English text in `i18n/`.
- `build.mjs` bundles the renderer with esbuild. `patches/xterm-ime.mjs` applies Windows and Linux IME compatibility changes against xterm.js 6.0.0. Review the patch and its UI coverage when updating xterm.

## Development and validation

- `npm ci` installs dependencies. `npm start` builds and starts Electron.
- `npm test` runs Node tests for local shells, SSH configuration, and the SSH protocol against local fixtures.
- `npm run test:ui` builds the renderer and runs the Playwright Electron suite with isolated app data, SSH configuration, and a loopback SSH server. Screenshots and results go to `test-results/`.
- `npm run test:files` exercises the file browser against an isolated SFTP server; OS file-open and native drag handlers are stubbed.
- `npm run pack` creates the Windows portable directory under `release/`. `npm run dist` also creates the Windows ZIP.
- See `README.md` for supported behavior and `VALIDATION.md` for previous test results and platform-specific coverage.
