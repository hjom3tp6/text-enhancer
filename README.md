# Text Enhancer

A macOS Menu Bar app that translates and corrects text via AI. Press a global hotkey, type your text, and the result is pasted directly into whatever app you're using.

```
>_ TEXT_ENHANCER :: v2.0
```

## Features

- **Translate** — EN → 繁中, 中文 → EN, mixed → EN
- **Correct** — fix typos and grammar while keeping the same language (繁中 stays 繁中, EN stays EN)
- **Global hotkey** — trigger from any app, no switching required
- **Auto-paste** — result is pasted back to the source app automatically
- **Menu Bar only** — no Dock icon, stays out of the way
- **Secure API key storage** — encrypted via macOS Keychain (`safeStorage`)

## Requirements

- macOS 13+
- [OpenRouter](https://openrouter.ai) API key

## Installation

### From source

```bash
git clone <repo>
cd text-enhancer
npm install
npm run build && npm run dist
```

Open `release/mac-arm64/Text Enhancer.app` (or mount the `.dmg` in `release/`).

On first launch, macOS may block the unsigned app — right-click → Open to bypass Gatekeeper.

### Development

```bash
npm install
OPENROUTER_API_KEY="sk-or-v1-..." npm run dev
```

The env var bypasses the keychain so you don't need to configure the API key via Settings during development.

## Setup

1. Launch the app — a `>_` icon appears in the Menu Bar
2. Click the icon → **Settings**
3. Paste your OpenRouter API key and click **> WRITE CONFIG**
4. Grant **Accessibility** permission when prompted (required for keyboard simulation)

## Usage

1. Press **Option+Space** (default hotkey) from any app
2. A floating input box appears:

```
┌─────────────────────────────────────────────────────┐
│ ▶ CORRECT   TRANSLATE              [TAB] switch · [ESC] quit │
│                                                     │
│  >_ Type your text here...                          │
│                                                     │
│                          [CANCEL]  > CORRECT ↵      │
└─────────────────────────────────────────────────────┘
```

3. Type your text
4. Press **Tab** to switch between CORRECT and TRANSLATE modes
5. Press **Enter** to submit (Shift+Enter for newline)
6. A toast notification shows progress — the result is pasted automatically

## Configuration

Accessible via Menu Bar icon → Settings:

| Field | Description |
|-------|-------------|
| API Key | OpenRouter API key (`sk-or-v1-...`) |
| Model | AI model to use (default: GPT-4o Mini) |
| Hotkey | Global trigger shortcut (default: `Option+Space`) |

### Supported models (via OpenRouter)

- `openai/gpt-4o-mini` ← recommended (fast, cheap)
- `anthropic/claude-3-5-haiku`
- `google/gemini-flash-1.5`
- `openai/gpt-4o`
- Any custom OpenRouter model ID

## Architecture

```
src/
├── main/
│   ├── index.ts       # App bootstrap, window management, IPC handlers
│   ├── api.ts         # OpenRouter API calls + prompts per mode
│   ├── keyboard.ts    # osascript ⌘C / ⌘V simulation
│   ├── clipboard.ts   # Sentinel-based clipboard capture
│   ├── secrets.ts     # safeStorage encrypt/decrypt
│   ├── store.ts       # electron-store (hotkey, model)
│   ├── hotkey.ts      # globalShortcut registration
│   ├── tray.ts        # Menu Bar tray icon
│   └── permissions.ts # Accessibility permission check
├── preload/
│   └── index.ts       # contextBridge API surface
└── renderer/src/
    ├── InputBox.tsx   # Floating input window (translate/correct)
    ├── Toast.tsx      # Status notification overlay
    ├── Settings.tsx   # Configuration panel
    └── index.css      # Terminal Noir theme + CRT scanline
```

**Key flows:**

- **Hotkey fires** → record frontmost app → open InputBox
- **User submits text** → close InputBox → 200ms focus settle → enhance via API → paste to original app
- **Clipboard safety** → original clipboard backed up before paste, restored after

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Electron 30 |
| Bundler | electron-vite |
| UI | React 18 + TypeScript 5.4 |
| Keyboard sim | osascript (`System Events`) |
| API | OpenRouter (OpenAI-compatible) |
| Storage | electron-store v7 + safeStorage |
| Logging | electron-log |
| Packaging | electron-builder |

## Logs

```
~/Library/Logs/text-enhancer/main.log
```

## License

MIT
