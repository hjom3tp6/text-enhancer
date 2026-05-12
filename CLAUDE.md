# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
# Development (hot-reload, uses OPENROUTER_API_KEY env var to skip keychain)
OPENROUTER_API_KEY="sk-or-v1-..." ./node_modules/.bin/electron-vite dev

# Type-check only
npx tsc --noEmit

# Compile to out/
./node_modules/.bin/electron-vite build

# Package into .app (no DMG, fast)
npm run build && npm run pack
# Output: release/mac-arm64/Text Enhancer.app

# Package into DMG (arm64 + x64)
npm run build && npm run dist
# Output: release/
```

> `npx` triggers an interactive shell prompt on this machine — always use `./node_modules/.bin/` instead.

## Architecture

This is an Electron 30 + React 18 + TypeScript 5.4 macOS Menu Bar app built with `electron-vite`.

### Core flow

1. **Hotkey fires** (`src/main/hotkey.ts` → `globalShortcut`) → `runEnhancement()` in `src/main/index.ts`
2. `getFrontmostApp()` records the source app **before** the input window steals focus
3. Input window (`?window=input`) opens — user types text, picks mode (Tab to cycle), presses Enter
4. `input:submit` IPC fires → 200ms delay (let window fully close) → `enhanceText()` → `pasteText()`
5. `simulatePaste()` in `src/main/keyboard.ts` uses osascript to re-activate the source app and send `key code 9 using command down` (⌘V) — uses key code not `keystroke "v"` to avoid Chinese IME interception

### Window routing

All three windows (settings, toast, input) share a single renderer bundle. The active window is determined by `?window=<type>` query param at load time (`src/renderer/src/App.tsx`).

### API modes (`src/main/api.ts`)

`Mode = 'translate' | 'correct'` — each has a distinct system prompt. `correct` explicitly requires 繁體中文 output for Chinese input.

### Key constraints

- **electron-store v7 locked** (v8 is ESM-only, breaks CJS main process)
- **No `type: 'panel'`** on BrowserWindow — causes `NSWindow does not support nonactivating panel styleMask` warning on macOS
- **Tray icon path**: use `process.resourcesPath` when `app.isPackaged`, `__dirname + ../../resources/` in dev
- **Paste key**: `key code 9 using command down` (not `keystroke "v"`) — Chinese IME intercepts keystroke-based shortcuts
- **IME guard**: check `e.nativeEvent.isComposing` before submitting on Enter in InputBox

### IPC surface (`src/preload/index.ts`)

`window.api` exposes: `getSettings`, `saveSettings`, `openAccessibilitySettings`, `onToast`, `submitInput(text, mode)`, `cancelInput`

### Secrets

API key stored via `safeStorage` (macOS Keychain). `OPENROUTER_API_KEY` env var takes precedence — use this in dev to skip keychain setup.

### Logs

`~/Library/Logs/text-enhancer/main.log`
