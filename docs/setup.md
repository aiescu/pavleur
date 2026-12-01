# Set up Pavleur

Five minutes from install to your first transcribed call.

## 1. Install

Download the installer for your system from [Releases](https://github.com/aiescu/pavleur/releases/latest) and run it.

- **Windows:** SmartScreen may warn about a new publisher. Choose **More info**, then **Run anyway**.
- **macOS:** the app is not notarized yet. Right-click it and choose **Open**, or allow it in System Settings, Privacy & Security.
- **Linux:** system audio uses PulseAudio or PipeWire.

## 2. Open the dashboard

Pavleur starts as a small overlay. Open the dashboard with the **P** button on the overlay or with **Ctrl+Alt+Shift+D**.

## 3. Add a speech-to-text provider

In **Providers**, add the service that turns speech into text. A good start is OpenAI with the model `gpt-4o-mini-transcribe`: accurate on call audio and about $0.18 per hour. Groq, Deepgram, ElevenLabs and Google work too, or any compatible endpoint (for example a local Whisper server) through a custom curl template.

## 4. Add an AI provider

Also in **Providers**, add the AI that writes answers and recaps. Either:

- an API key (OpenAI, Anthropic, Google Gemini, OpenRouter, Groq, Mistral, xAI and others), or
- an AI command-line tool you already use: Claude Code, Codex, Gemini CLI, Qwen Code, or Ollama for local models.

## 5. Check the audio

In **Audio**, leave system audio on **Follow system default** so Pavleur hears whatever Windows plays, including headphones. Pick the microphone you talk into.

## 6. Start listening

Join your call, open **Listen** on the overlay and press **Start listening**.

- Set the spoken language in the Listen bar (English by default).
- Your microphone is transcribed as **Me**; turn it off under **Auto responses**, "Transcribe my microphone too".
- Choose when answers appear under **Auto responses**: on questions, after every pause, only when you press **Ctrl+G**, or never (transcription only).

When you stop, the meeting is saved with its transcript and recap. Find it later under **Meetings**, search it, or export it to Markdown.

## Something not working?

- **No lines appear:** if the warning "No sound from ... for 15 seconds" shows, the call plays on another device. Choose **Follow system default** in Audio.
- **Wrong language in the transcript:** set the spoken language in the Listen bar instead of Auto.
- Still stuck? Open an [issue](https://github.com/aiescu/pavleur/issues) with what you tried.
