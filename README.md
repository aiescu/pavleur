# Pavleur

Pavleur is an open-source AI meeting assistant and AI note taker for Windows. It listens to your calls in Zoom, Google Meet and Teams without joining as a bot, writes a live transcript, answers questions as they come up, and saves every meeting with AI meeting notes you can search and reopen later. It is free: everything runs on your own API keys, your own AI command-line tools or a local model. There is no account, no license and no telemetry.

An open-source alternative to Cluely, Granola and Otter for people who want their meeting data on their own computer.

![Pavleur dashboard on Windows](images/pavleur-dashboard.png)

## Features

**Listen during a call**
- Live transcript of the call audio, with your microphone as a separate "Me" track.
- Answers on questions, after every pause, only when you ask (Ctrl+G), or transcription only with zero AI requests.
- Modes: General, Interview, Coding, Translate and Meeting. Interview mode works as an AI interview assistant for practice and live calls.
- Suggested follow-ups after each answer, and push-to-talk (hold Ctrl+Alt+Space).
- Speech-to-text outages of up to 45 seconds are bridged without losing or repeating lines.

**AI meeting notes**
- Every Listen session is saved locally with its full transcript.
- Recap with summary, decisions (with owner and deadline), action items and open questions.
- Your own notes, search across titles, recaps and notes, and Markdown export.
- Optional meeting summary by email from your own mail account.

**Ask**
- Type, dictate or capture the screen or a selected area, and attach images and documents.
- Files library for PDF, Word, PowerPoint, Excel, text and images, with text recognition for scans.
- One search across chats, meetings and files.

**AI providers**
- OpenAI, Anthropic, Google Gemini, OpenRouter, Groq, Mistral, xAI, Perplexity, Cohere, or any endpoint through a curl template.
- Command-line tools as the AI: Claude Code, Codex, Gemini CLI, Qwen Code and Ollama.
- Speech-to-text: OpenAI, Groq, Deepgram, ElevenLabs, Google, and more, or a custom endpoint.

**Desktop**
- Overlay that stays on top, with size presets and a model picker.
- A switch that hides or shows Pavleur in screen captures and screen sharing.
- Detects Zoom, Google Meet, Teams, Webex and Slack calls and offers to start transcription.
- Interface in 22 languages.

![Ask overlay](images/pavleur-ask-overlay.png)
![Listen overlay](images/pavleur-listen-overlay.png)

## Install

Download the installer for your system from [Releases](../../releases). Each release lists the SHA-256 checksum of every file in `SHA256SUMS.txt`.

| System | File | First launch |
|---|---|---|
| Windows 10 and 11 | `.exe` or `.msi` | SmartScreen may warn about a new publisher: choose **More info**, then **Run anyway**. |
| macOS (Intel and Apple Silicon) | `.dmg` | The app is not notarized yet: right-click it and choose **Open**, or allow it in System Settings, Privacy & Security. |
| Linux | `.deb`, `.rpm` or `.AppImage` | System audio uses PulseAudio or PipeWire. |

Open the dashboard from the P button on the overlay or with **Ctrl+Alt+Shift+D**, then add an AI provider and a speech-to-text provider under **Providers**.

Pavleur is tested on Windows 11. The macOS and Linux builds come from the same code but have not been tested on those systems yet; reports are welcome. Text recognition in scanned files and meeting detection work on Windows only for now. See the [roadmap](ROADMAP.md).

## Privacy

- No account and no sign-in.
- No analytics or telemetry. The app only connects to the AI and speech providers you configure.
- Chats, meetings, transcripts and files are stored in a local SQLite database on your computer.
- Email passwords are kept in your system's password store: Windows Credential Manager, the macOS Keychain or the Linux Secret Service.

## Build from source

Install Node.js, Rust and the [Tauri 2 prerequisites](https://tauri.app/start/prerequisites/) for your system (on Windows: Microsoft C++ Build Tools and WebView2), then:

```
npm ci
npm run tauri dev      # run in development
npm run tauri build    # build the installer
```

## Contributing

Bug reports, translations and pull requests are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md) and the [roadmap](ROADMAP.md); issues labelled **good first issue** are a good place to begin. Report security problems privately, as described in [SECURITY.md](SECURITY.md).

## License

Pavleur is free software under the [GNU General Public License v3.0 or later](LICENSE). Copyright notices are in [COPYRIGHT](COPYRIGHT).
