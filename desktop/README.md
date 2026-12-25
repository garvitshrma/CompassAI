# Compass Buddy (Windows)

Hold **Ctrl + Alt**, ask out loud, let go. Compass Buddy looks at your screen,
answers by voice, and flies a small blue cursor to the button or menu you need.

It's a Windows port of [Clicky](https://github.com/farzaa/clicky) by Farza
(MIT licence, see `LICENSE-CLICKY`), rebuilt in Electron.

## What you need

| What | Why | Cost |
|---|---|---|
| [Node.js](https://nodejs.org) 22 or newer | to run and build the app | free |
| A **Gemini** API key from [Google AI Studio](https://aistudio.google.com/apikey) | the model that sees your screen and answers | free tier |
| A **Groq** API key from [console.groq.com/keys](https://console.groq.com/keys) | turns your voice into text (Whisper) | free tier |

Claude (Anthropic) or any OpenAI-compatible vision model also works. Pick it in Settings.
Replies are spoken with the voices built into Windows, so speech costs nothing.

## Run it

```powershell
cd C:\Personal\Compass\desktop
npm install
npm start
```

The settings window opens on first run. Paste both keys, press **Test setup**,
then **Save**. The app lives in the system tray (the Compass icon near the clock).

## Use it

- **Hold Ctrl + Alt**, ask something like "where do I change the font size?", then let go.
- While you talk, a waveform shows next to the cursor. While it thinks, a spinner.
- The reply is spoken and shown in a bubble. If it helps, the cursor flies to the thing.
- It remembers the last 10 exchanges. Tray menu → **Start a new conversation** clears them.
- If Ctrl + Alt clashes with something, switch to **Ctrl + Alt + Space** (press to start, press again to send) in Settings.

## Journal

Compass Buddy can keep an encrypted diary of your day.

1. Tray menu → **Journal…** → choose a password (8+ characters). **If you forget it, nobody can open the journal.**
2. Recording starts. It notes which app and window you're in, and when you switch to something
   new it takes a screenshot, turns it into one line ("editing main.js for compass buddy") and
   deletes the screenshot. Screenshots never touch the disk.
3. Talk to it: hold Ctrl + Alt and say **"note: finished the discord feature"**, or ask
   **"what did I do today?"**
4. At 10 pm (change it in Settings) it writes a summary of your day. Open **Journal…** any time,
   unlock it, and read, summarise or export a day as `.md`.

Privacy rules:
- Entries are encrypted the moment they're written (`Documents\Compass Journal\*.journal`).
  Writing doesn't need the password; reading does. The password is never stored.
- Sign-in and password pages, banking and UPI apps, and private browsing windows are never
  recorded. Add your own (for example "whatsapp") in Settings → Journal.
- Turn off "Describe screenshots with the AI model" to record only app and window names. Then
  nothing about your screen leaves your PC.
- Pause it from the tray for an hour. It also stops while you're away (2 minutes idle) or
  your PC is locked.

## Build an installer

```powershell
npm run dist
```

This makes `dist\Compass Buddy Setup 0.1.0.exe`.

## How it works

```
Ctrl+Alt held  ──►  microphone (engine window)  ──►  Groq Whisper  ──►  text
                                                                        │
screenshots of every display (1280px) ◄─────────────────────────────────┘
        │
        ▼
vision model reply: "click the file menu. [POINT:24,12:file menu]"
        │
        ├──►  Windows voice reads the text
        └──►  overlay cursor flies to (24,12) mapped onto the real screen
```

| File | Job |
|---|---|
| `src/main/main.js` | tray, windows, push-to-talk → answer pipeline |
| `src/main/hotkey.js` | global Ctrl+Alt hold detection (uiohook-napi), with a fallback shortcut |
| `src/main/capture.js` | screenshots of all displays, cursor screen first |
| `src/main/ai.js` | Whisper transcription, Gemini/Claude/OpenAI-compatible chat, the system prompt |
| `src/main/pointing.js` | reads the `[POINT:x,y:label:screenN]` tag and maps it to screen coordinates |
| `src/main/settings.js` | settings and API keys (encrypted with Windows DPAPI) |
| `src/main/journal/` | journal: active-window tracking, encryption (`vault.js`), day files, summaries |
| `src/renderer/overlay.*` | the blue cursor, waveform, spinner and reply bubble |
| `src/renderer/engine.*` | hidden window: microphone recording and text-to-speech |
| `src/renderer/settings.*` | the settings window |

## Privacy

- The screen is captured **only** when you use the shortcut, and sent to the AI provider you chose.
- API keys are stored encrypted for your Windows account and never leave the main process.
- The buddy's own windows are excluded from screenshots.

## Tests

```powershell
npm test
```
