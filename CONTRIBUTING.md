# Contributing to Pavleur

Thanks for helping. Bug reports, translations, tests and code are all welcome.

## Before you start

- Look at [open issues](../../issues) and the [roadmap](ROADMAP.md). Issues labelled **good first issue** are small and self-contained.
- For anything larger than a bug fix, open an issue first so we can agree on the approach before you spend time on it.

## Set up

1. Install Node.js 20, Rust (stable) and the [Tauri 2 prerequisites](https://tauri.app/start/prerequisites/) for your OS. On Windows that means Microsoft C++ Build Tools and WebView2.
2. Clone the repo and install dependencies:

   ```
   npm ci
   npm run tauri dev
   ```

3. Before opening a pull request, run:

   ```
   npx tsc --noEmit
   npm run build
   cd src-tauri && cargo check
   ```

## Where things are

| Path | What |
|------|------|
| `src/` | React and TypeScript interface (overlay and dashboard) |
| `src/locales/` | Interface translations: English string to translation, one JSON file per language |
| `src/lib/database/` | Chats, meetings and files stored in SQLite |
| `src-tauri/src/` | Rust: windows, shortcuts, system audio capture, OCR, email, command-line AI providers |
| `src-tauri/src/speaker/` | System audio capture per OS (`windows.rs` today) |
| `src-tauri/src/db/migrations/` | SQL migrations |

## Rules that keep the app working

- **Never edit an existing SQL migration.** Its checksum is stored in every user's database, and a changed migration stops the app from starting. Add a new migration instead.
- Keep SQL files with LF line endings (`.gitattributes` enforces it).
- No telemetry, no accounts and no calls to any server the user did not configure.
- Write interface text in plain English in the component. Translations are looked up by the exact English string, so changing a string means updating it in every file in `src/locales/` (or leaving it to fall back to English until a translator does).

## Pull requests

- One topic per pull request, with a short description of what changed and how you tested it.
- Add screenshots for visible changes.
- By contributing you agree your work is licensed under GPL-3.0-or-later, the same as the project.

## Translations

Each file in `src/locales/` maps the exact English strings to one language. To review a language, switch to it inside the app (Dashboard, Settings, Interface language) and fix strings that sound wrong or are cut off.

## Reporting bugs

Use the bug report template. Include your Windows version, Pavleur version, the AI and speech providers you use, and steps to reproduce. Remove API keys and personal conversations from logs and screenshots.
