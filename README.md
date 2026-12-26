# Terminal

Terminal brings local shells and SSH sessions into one tabbed desktop app built with Electron and xterm.js. Browse remote files in a separate SFTP window or read Markdown alongside your shell.

[User guide](docs/guide.md) · [Keyboard shortcuts](docs/guide.md#shortcuts) · [Changelog](CHANGELOG.md)

![Three SSH tabs with an unread badge, multilingual terminal output, and a Markdown preview with a table and LaTeX formula](docs/terminal.png)

## Highlights

- **Sessions** — Connect with `~/.ssh/config`, group tabs, split panes, and track unread notifications on tabs and the Windows taskbar.
- **Rendering** — Set separate fonts for Latin, CJK, math, and emoji. Choose a color scheme and keep up to 500,000 lines of scrollback per session.
- **Markdown** — Press **Ctrl+Shift+M** to preview selected text or recent output, including tables, code, and LaTeX.
- **Remote files** — Transfer files by drag and drop, open them locally, or start a terminal in a remote folder.

## Run from source

Install Node.js 22.12 or later. Linux builds also require a C/C++ toolchain, make, and Python.

```sh
git clone https://github.com/tevng/Terminal.git
cd Terminal
npm ci
npm start
```

Choose **+ SSH** to connect to a server or **+ Local Terminal** for CMD on Windows, Bash on Linux, or Zsh on macOS.

On Windows x64, run `npm run dist` to build a portable ZIP in `release/`. Extract the entire archive and launch `Terminal.exe`.
