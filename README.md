# Text Enhancer

A macOS Menu Bar app that enhances text via AI. Press a global hotkey, type your text, pick a mode, and the result is pasted directly into whatever app you're using.

```
>_ TEXT_ENHANCER :: v2.0
```

## Features

- **Translate** — EN → 繁中, 中文 → EN, mixed → EN
- **Correct** — fix typos and grammar while keeping the same language (繁中 stays 繁中, EN stays EN)
- **Custom modes** — create, reorder, enable/disable, and edit prompts for any number of modes
- **Global hotkey** — trigger from any app, no switching required
- **Auto-paste** — result is pasted back to the source app automatically
- **Menu Bar only** — no Dock icon, stays out of the way
- **Secure API key storage** — encrypted via macOS Keychain (`safeStorage`)
- **Config corruption recovery** — if `config.json` is malformed, a backup is saved automatically and defaults are restored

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
OPENROUTER_API_KEY="sk-or-v1-..." ./node_modules/.bin/electron-vite dev
```

The env var bypasses the keychain so you don't need to configure the API key via Settings during development.

## Setup

1. Launch the app — a `>_` icon appears in the Menu Bar
2. Click the icon → **Settings**
3. Paste your OpenRouter API key and click **> WRITE CONFIG**
4. Grant **Accessibility** permission when prompted (required for keyboard simulation)

## Usage

1. Press **Option+Space** (default hotkey) from any app
2. A floating input box appears — Tab cycles through enabled modes, Esc cancels
3. Type your text and press **Enter** to submit (Shift+Enter for a newline)
4. A toast notification shows progress — the result is pasted automatically into the original app

## Configuration

Accessible via Menu Bar icon → **Settings**.

### General

| Field | Description |
|-------|-------------|
| API Key | OpenRouter API key (`sk-or-v1-...`) |
| Model | AI model (default: `google/gemini-2.5-flash-lite`) |
| Hotkey | Global trigger shortcut (default: `Option+Space`) |

### Supported models (via OpenRouter)

- `google/gemini-2.5-flash-lite` ← default (fast, cheap)
- `google/gemini-2.5-flash`
- `openai/gpt-4o-mini`
- Any custom OpenRouter model ID

### Modes

Modes define the system prompt used for each enhancement. The built-in modes are **CORRECT** and **TRANSLATE**. You can:

- **Create** custom modes with your own system prompt (+ ADD MODE)
- **Edit** the label, placeholder hint, and system prompt of any mode
- **Reset** a built-in mode's prompt to its original default (RESET button, shown when editing)
- **Reorder** modes with ▲ / ▼ (determines Tab cycle order in the input box)
- **Enable / disable** modes (disabled modes are skipped by Tab)
- **Set a default** mode (pre-selected when the input box opens)

### Config files

All settings are stored in `~/.config/text-enhancer/config.json`. You can open this directory from Settings → **> OPEN CONFIG DIR**.

If `config.json` is corrupted (invalid JSON), the app automatically renames it to `config.json.bak.<timestamp>`, restores defaults, and shows a toast with the backup filename.

## Architecture

```
src/
├── main/
│   ├── index.ts       # App bootstrap, window management, IPC handlers
│   ├── api.ts         # OpenRouter API calls
│   ├── store.ts       # electron-store (modes, hotkey, model) + corruption recovery
│   ├── config.ts      # Config dir setup, prompts/ folder (legacy)
│   ├── keyboard.ts    # osascript ⌘C / ⌘V simulation
│   ├── clipboard.ts   # Sentinel-based clipboard capture
│   ├── secrets.ts     # safeStorage encrypt/decrypt
│   ├── hotkey.ts      # globalShortcut registration
│   ├── tray.ts        # Menu Bar tray icon
│   ├── permissions.ts # Accessibility permission check
│   ├── errors.ts      # Typed API error classes
│   └── logger.ts      # electron-log wrapper
├── preload/
│   └── index.ts       # contextBridge API surface
└── renderer/src/
    ├── InputBox.tsx   # Floating input window
    ├── Toast.tsx      # Status notification overlay
    ├── Settings.tsx   # Configuration panel
    └── App.tsx        # Window routing (?window=input|settings|toast)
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
