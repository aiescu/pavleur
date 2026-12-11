<p align="center">
  <img src="images/pavleur-logo.png" alt="Pavleur logo" width="96">
</p>

<h1 align="center">Pavleur</h1>

<p align="center">
  <strong>Open-source AI meeting assistant and note taker for Zoom, Google Meet and Teams.</strong><br>
  Live transcript, answers while you talk, and searchable meeting notes. No bot joins the call.<br>
  Free, on your own AI keys or local models. Nothing leaves your computer except calls to the providers you choose.
</p>

<p align="center">
  <a href="https://github.com/aiescu/pavleur/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/aiescu/pavleur?label=download"></a>
  <a href="https://github.com/aiescu/pavleur/releases"><img alt="Downloads" src="https://img.shields.io/github/downloads/aiescu/pavleur/total"></a>
  <a href="LICENSE"><img alt="License GPL-3.0" src="https://img.shields.io/badge/license-GPL--3.0-blue"></a>
  <img alt="Windows, macOS, Linux" src="https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-informational">
</p>

<p align="center">
  <a href="https://github.com/aiescu/pavleur/releases/latest"><strong>Download</strong></a> ·
  <a href="docs/features.md">Features</a> ·
  <a href="docs/setup.md">Setup guide</a> ·
  <a href="https://github.com/aiescu/pavleur/discussions">Discussions</a> ·
  <a href="ROADMAP.md">Roadmap</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

<p align="center">
  <b>Works in</b><br>
  <img alt="Zoom" src="https://img.shields.io/badge/Zoom-0B5CFF?logo=zoom&logoColor=white">
  <img alt="Google Meet" src="https://img.shields.io/badge/Google%20Meet-00897B?logo=googlemeet&logoColor=white">
  <img alt="Microsoft Teams" src="https://img.shields.io/badge/Microsoft%20Teams-5059C9">
  <img alt="Webex" src="https://img.shields.io/badge/Webex-000000?logo=webex&logoColor=white">
  <img alt="Slack huddles" src="https://img.shields.io/badge/Slack%20huddles-4A154B">
</p>

<p align="center">
  <b>Runs on your AI</b><br>
  <img alt="Claude Code" src="https://img.shields.io/badge/Claude%20Code-D97757?logo=claude&logoColor=white">
  <img alt="Codex CLI" src="https://img.shields.io/badge/Codex%20CLI-111111">
  <img alt="Gemini CLI" src="https://img.shields.io/badge/Gemini%20CLI-8E75B2?logo=googlegemini&logoColor=white">
  <img alt="Ollama local models" src="https://img.shields.io/badge/Ollama-000000?logo=ollama&logoColor=white">
  <img alt="OpenAI API" src="https://img.shields.io/badge/OpenAI%20API-412991">
  <img alt="Anthropic API" src="https://img.shields.io/badge/Anthropic%20API-191919?logo=anthropic&logoColor=white">
  <img alt="Groq, Deepgram and more" src="https://img.shields.io/badge/%2B%20Groq%2C%20Deepgram%2C%20Gemini%2C%20OpenRouter-555555">
</p>

<p align="center">
  <img src="images/pavleur-listen-demo.gif" alt="Pavleur hears a question in a call, writes it to the live transcript and answers it" width="720">
</p>

## What it does

- **Listens without a bot.** Records your computer's sound and your microphone, so nobody sees an extra participant.
- **Live transcript** of the call, with your own lines marked as Me.
- **Answers while you talk.** When someone asks a question, the answer appears in a small overlay that you can hide from screen sharing. Modes for meetings, interviews, coding and translation.
- **AI meeting notes.** Every call is saved with a recap: summary, decisions with owner and deadline, action items. Search across all meetings, export to Markdown.
- **Your AI, your data.** Use your own API keys, the AI command-line tools you already pay for, or local models through Ollama. No account, no telemetry; meetings stay in a local database.

![Pavleur dashboard with saved meeting notes on Windows](images/pavleur-dashboard.png)

[All features](docs/features.md)

## Pavleur, Cluely, Granola and Otter

| | Pavleur | Cluely | Granola | Otter |
|---|---|---|---|---|
| Open source | Yes (GPL-3.0) | No | No | No |
| Bot joins the call | No | No | No | Yes by default; desktop app can record without |
| Price | Free; you pay your AI provider, or nothing with local models | Free tier + paid plans | Free tier + paid plans | Free tier + paid plans |
| Your own AI keys or local models | Yes | No | No | No |
| Where meetings are stored | Your computer | Their cloud | Their cloud | Their cloud |

Based on each product's public website in December 2026. Plans change; check their pages for current details.

## Install

Download from [Releases](https://github.com/aiescu/pavleur/releases/latest): `.exe` or `.msi` for Windows 10 and 11, `.dmg` for macOS, `.deb`, `.rpm` or `.AppImage` for Linux. Then open the dashboard with **Ctrl+Alt+Shift+D** and add an AI provider and a speech-to-text provider. The [setup guide](docs/setup.md) walks through it.

Pavleur is tested on Windows 11. The macOS and Linux builds are not tested yet, and meeting detection and text recognition in scans are Windows only for now.

## FAQ

<details>
<summary><b>Does a bot join my meeting?</b></summary>

No. Pavleur records the sound your computer plays and your microphone, the same way a screen recorder does. Nothing is added to the call. Let the other people know you take notes; some companies and countries require it.
</details>

<details>
<summary><b>Does it work with Google Meet, Zoom and Teams?</b></summary>

Yes, and with any other app that plays sound on your computer: Webex, Slack huddles, Discord, a YouTube video. On Windows it also notices when a Zoom, Meet, Teams, Webex or Slack call starts and offers to begin.
</details>

<details>
<summary><b>Is it free?</b></summary>

The app is free and open source. Transcription and answers use the provider you choose, so you pay that provider directly (for example about $0.18 per hour of audio with OpenAI's gpt-4o-mini-transcribe at $0.003 a minute), or nothing if you run local models. It stays free: this edition has no paid tier, and nothing in it will move behind a paywall.
</details>

<details>
<summary><b>Can I run it fully offline with local models?</b></summary>

Answers and recaps can run on Ollama. For speech-to-text you can point Pavleur at any compatible endpoint, including a local Whisper server, through a custom provider.
</details>

<details>
<summary><b>Can I use it as an AI interview assistant?</b></summary>

Yes. Interview mode answers interview questions from the transcript, and it works for practice sessions as well as live calls. Check the rules of the company you interview with.
</details>

<details>
<summary><b>Where is my data?</b></summary>

Chats, meetings, transcripts and files are in a local SQLite database on your computer. Email passwords are kept in Windows Credential Manager, the macOS Keychain or the Linux Secret Service.
</details>

## Contributing

Bug reports, translations and pull requests are welcome: start with [CONTRIBUTING.md](CONTRIBUTING.md), the [roadmap](ROADMAP.md) and issues labelled **good first issue**. Build from source with Node.js, Rust and the [Tauri 2 prerequisites](https://tauri.app/start/prerequisites/), then `npm ci` and `npm run tauri dev`. Report security problems privately as described in [SECURITY.md](SECURITY.md).

## License

Free software under the [GNU General Public License v3.0 or later](LICENSE). Copyright notices are in [COPYRIGHT](COPYRIGHT).
