# Roadmap

Pavleur 1.0 is tested on Windows 11. Each release also ships macOS and Linux builds from the same code, not yet tested on those systems. This file lists what is planned next, what is known to be unfinished, and what each 1.0 feature was tested against. Items marked **good first issue** have an open issue with the same name.

## Next

| Item | Why | Size |
|------|-----|------|
| Test the macOS build | Builds and installs from each release; system audio, overlay hiding in screen shares and shortcuts are untested on a Mac | Medium |
| Test the Linux build | Builds as deb, rpm and AppImage; system audio through PulseAudio or PipeWire is untested | Medium |
| OCR and meeting detection on macOS and Linux | Both use Windows APIs today and are turned off elsewhere | Medium |
| Update the screenshot library | Linux builds are held on Rust 1.92 until `xcap` moves from 0.0.12 to a current version | Small |
| Automated tests | The 1.0 acceptance tests ran as scripts outside the repo; they should run in CI | Medium |
| Push-to-talk reliability | About 1 press in 13 was lost in testing; the cause is not found | Medium |
| Speaker names beyond Me and Them | Separate the other participants in a call | Large |
| Local speech-to-text out of the box | Bundle or auto-detect a local Whisper server | Medium |

## Known gaps in 1.0

- **Not tested here:** Gemini CLI, Qwen Code and Ollama as AI providers. Claude Code and Codex were tested.
- **Needs real audio:** the Me track (microphone as a second track) and saving the last sentence when Listen stops were checked with test audio only.
- **Auto stop after 30 minutes paused** is built but was not run end to end. Auto stop after 5 minutes of silence passed.
- **Translations:** 21 of the 22 interface languages are machine translations and need a native speaker's review. Dates in lists stay in English.
- **First text recognition after launch** takes about 9 seconds while Windows loads its OCR engine. Later calls take under 0.1 seconds.

## What 1.0 was tested against

Each line passed on the release build, against a mock AI and speech server and the real Claude Code CLI.

- Live answers: 7 transcript lines answered once each and in order; filler ("Yeah") and a repeated question get no answer; a 10-second speech-to-text outage is bridged with no lost or repeated lines.
- Transcription only: 3 lines make 3 speech requests and zero AI requests, recap included.
- Meetings: Stop saves the meeting; the recap lists decisions with owner and deadline; the meeting reopens after a restart.
- Email: the meeting summary arrives at To and Cc after Stop.
- Command-line AI: two turns keep context; Cancel stops the answer and ends the process.
- Files: a price inside a PDF is found by search after a restart; scanned PDFs and PNGs are read exactly; an attached PDF reaches the AI.
- Meeting detection: a Google Meet window shows the banner, which disappears when the window closes.
- Screen sharing: the switch hides and shows both windows in screen captures.
- Overlay: sizes from 560x420 to full screen, Reduce motion, Romanian and Japanese interface.

## Not planned

- Accounts, a hosted service or telemetry.
- Joining calls as a bot participant.
