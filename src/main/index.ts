import { app, BrowserWindow, ipcMain, nativeTheme, shell } from 'electron';
import { join } from 'path';
import log from './logger';
import { createTray } from './tray';
import { registerHotkey, unregisterAll } from './hotkey';
import { pasteText, backupClipboard, restoreClipboard } from './clipboard';
import { getFrontmostApp } from './keyboard';
import { enhanceText } from './api';
import { enhanceViaClaude, prewarmClaude, discardClaudeWarm, getClaudeAuthStatus, claudeLogin, claudeLogout, listClaudeModels, resolveClaudePath } from './claude';
import { loadApiKey, saveApiKey } from './secrets';
import store, { storeCorruption, migrateLegacyPrompts, type ModeConfig, type Provider } from './store';
import { isAccessibilityGranted, openAccessibilitySettings } from './permissions';
import { ensureConfigDir, CONFIG_DIR, loadPrompt, savePrompt, deletePrompt, loadAllPrompts, DEFAULT_PROMPTS } from './config';
import {
  NetworkError,
  AuthError,
  QuotaError,
  TimeoutError,
  ClaudeCliMissingError,
} from './errors';

// ── Window management ─────────────────────────────────────────────────────

let settingsWindow: BrowserWindow | null = null;
let toastWindow: BrowserWindow | null = null;
let inputWindow: BrowserWindow | null = null;
let pendingTargetApp = '';

function createSettingsWindow(): void {
  if (settingsWindow) {
    settingsWindow.focus();
    return;
  }

  settingsWindow = new BrowserWindow({
    width: 520,
    height: 580,
    minWidth: 400,
    minHeight: 450,
    title: 'Text Enhancer — Settings',
    resizable: true,
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  settingsWindow.on('closed', () => { settingsWindow = null; });
  settingsWindow.on('ready-to-show', () => settingsWindow?.show());

  if (process.env['ELECTRON_RENDERER_URL']) {
    settingsWindow.loadURL(process.env['ELECTRON_RENDERER_URL'] + '?window=settings');
  } else {
    settingsWindow.loadFile(join(__dirname, '../renderer/index.html'), {
      query: { window: 'settings' },
    });
  }
}

type ToastStatus = 'processing' | 'success' | 'error';
interface ToastMessage { status: ToastStatus; message: string }

function showToast(status: ToastStatus, message: string): void {
  if (!toastWindow || toastWindow.isDestroyed()) {
    toastWindow = new BrowserWindow({
      width: 320,
      height: 60,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      focusable: false,
      skipTaskbar: true,
      resizable: false,
      hasShadow: false,
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        contextIsolation: true,
        nodeIntegration: false,
      },
    });

    // position: bottom-right, above dock
    const { screen } = require('electron');
    const display = screen.getPrimaryDisplay();
    const { width, height } = display.workAreaSize;
    toastWindow.setPosition(width - 340, height - 80);

    if (process.env['ELECTRON_RENDERER_URL']) {
      toastWindow.loadURL(process.env['ELECTRON_RENDERER_URL'] + '?window=toast');
    } else {
      toastWindow.loadFile(join(__dirname, '../renderer/index.html'), {
        query: { window: 'toast' },
      });
    }
  }

  toastWindow.webContents.once('did-finish-load', () => {
    toastWindow?.webContents.send('toast', { status, message } as ToastMessage);
  });
  // if already loaded, send directly
  if (!toastWindow.webContents.isLoading()) {
    toastWindow.webContents.send('toast', { status, message } as ToastMessage);
  }
}

function dismissToast(delayMs: number): void {
  setTimeout(() => {
    if (toastWindow && !toastWindow.isDestroyed()) {
      toastWindow.close();
      toastWindow = null;
    }
  }, delayMs);
}

// ── Input window ──────────────────────────────────────────────────────────

// Pre-warm at startup so the window is ready to show instantly on hotkey.
function preWarmInputWindow(): void {
  const { screen } = require('electron');
  const display = screen.getPrimaryDisplay();
  const { width, height } = display.workAreaSize;
  const winW = 560;
  const winH = 190;

  inputWindow = new BrowserWindow({
    width: winW,
    height: winH,
    x: Math.round((width - winW) / 2),
    y: Math.round(height * 0.35),
    frame: false,
    transparent: false,
    alwaysOnTop: true,
    resizable: false,
    skipTaskbar: true,
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  inputWindow.on('closed', () => { inputWindow = null; });

  if (process.env['ELECTRON_RENDERER_URL']) {
    inputWindow.loadURL(process.env['ELECTRON_RENDERER_URL'] + '?window=input');
  } else {
    inputWindow.loadFile(join(__dirname, '../renderer/index.html'), {
      query: { window: 'input' },
    });
  }
}

function showInputWindow(): void {
  if (!inputWindow || inputWindow.isDestroyed()) {
    preWarmInputWindow();
  }
  inputWindow!.webContents.send('input:reset');
  inputWindow!.show();
}

// ── Core enhancement flow ─────────────────────────────────────────────────

async function runEnhancement(): Promise<void> {
  log.info('[flow] hotkey triggered');

  if (!isAccessibilityGranted()) {
    log.warn('[flow] Accessibility not granted');
    showToast('error', 'Accessibility permission required. Click to open Settings.');
    dismissToast(5000);
    return;
  }

  if (store.get('provider') === 'claude') {
    if (!resolveClaudePath()) {
      log.warn('[flow] Claude Code CLI not found');
      showToast('error', 'Claude Code CLI not found. Install it first.');
      dismissToast(5000);
      return;
    }
  } else if (!loadApiKey()) {
    log.warn('[flow] no API key configured');
    showToast('error', 'No API key. Open Settings to configure.');
    dismissToast(5000);
    return;
  }

  // Capture frontmost app BEFORE the input window steals focus.
  pendingTargetApp = await getFrontmostApp();
  log.info(`[flow] target app: ${pendingTargetApp}`);

  showInputWindow();
}

// ── IPC handlers ──────────────────────────────────────────────────────────

ipcMain.handle('input:cancel', () => {
  inputWindow?.hide();
  discardClaudeWarm();
});

// The input window reports its mode when opened and on every change, so the
// Claude process for that mode can start while the user is still typing.
ipcMain.handle('input:mode', (_event, modeId: string) => {
  if (store.get('provider') !== 'claude' || !inputWindow?.isVisible()) return;
  prewarmClaude(store.get('claudeModel'), loadPrompt(modeId));
});

ipcMain.handle('input:submit', async (_event, text: string, modeId: string) => {
  inputWindow?.hide();

  const targetApp = pendingTargetApp;
  const provider = store.get('provider');
  const originalClipboard = backupClipboard();
  const systemPrompt = loadPrompt(modeId);

  // Start the request right away; it runs while we wait for focus to settle.
  const pending = provider === 'claude'
    ? enhanceViaClaude(text, store.get('claudeModel'), systemPrompt)
    : enhanceText(text, loadApiKey(), store.get('model'), systemPrompt);
  pending.catch(() => {}); // handled below; avoids an unhandled rejection during the delay

  // Give the input window time to fully close and release focus before we
  // try to re-activate the target app. Without this delay the ⌘V fires
  // while the window is still visible and gets absorbed by Electron.
  await new Promise(r => setTimeout(r, 200));

  showToast('processing', 'Enhancing...');

  try {
    const result = await pending;
    log.info('[flow] enhancement complete');

    await pasteText(result, originalClipboard, targetApp);
    showToast('success', 'Done ✓');
    dismissToast(1500);
  } catch (err) {
    restoreClipboard(originalClipboard);
    log.error('[flow] error:', err);

    if (err instanceof ClaudeCliMissingError) {
      showToast('error', 'Claude Code CLI not found');
    } else if (err instanceof AuthError) {
      showToast('error', provider === 'claude'
        ? 'Claude login required — check Settings'
        : 'Invalid API key — check Settings');
    } else if (err instanceof QuotaError) {
      showToast('error', 'API quota exceeded');
    } else if (err instanceof TimeoutError) {
      showToast('error', 'Request timed out — try again');
    } else if (err instanceof NetworkError) {
      showToast('error', 'Network error — check connection');
    } else {
      showToast('error', 'Error — check logs');
    }
    dismissToast(4000);
  }
});

ipcMain.handle('settings:get', () => ({
  hotkey: store.get('hotkey'),
  provider: store.get('provider'),
  model: store.get('model'),
  claudeModel: store.get('claudeModel'),
  hasApiKey: !!loadApiKey(),
}));

ipcMain.handle('settings:save', (_event, { apiKey, provider, model, claudeModel, hotkey }: {
  apiKey?: string;
  provider: Provider;
  model: string;
  claudeModel: string;
  hotkey: string;
}) => {
  if (apiKey !== undefined) saveApiKey(apiKey);
  store.set('provider', provider);
  store.set('model', model);
  store.set('claudeModel', claudeModel);
  store.set('hotkey', hotkey);

  // re-register hotkey if changed
  registerHotkey(hotkey, runEnhancement);
  log.info('[ipc] settings saved');
});

ipcMain.handle('modes:get', () => {
  const modes = store.get('modes') as ModeConfig[];
  const prompts = loadAllPrompts(modes.map(m => m.id));
  return {
    modes,
    defaultMode: store.get('defaultMode'),
    prompts,
    defaultPrompts: DEFAULT_PROMPTS,
  };
});

ipcMain.handle('modes:save', (_event, payload: {
  modes: ModeConfig[];
  defaultMode: string;
  prompts: Record<string, string>;
  deletedModeIds?: string[];
}) => {
  store.set('modes', payload.modes);
  store.set('defaultMode', payload.defaultMode);
  for (const [id, content] of Object.entries(payload.prompts)) {
    savePrompt(id, content);
  }
  for (const id of payload.deletedModeIds ?? []) {
    deletePrompt(id);
  }
  log.info('[ipc] modes saved');
});

ipcMain.handle('claude:status', () => getClaudeAuthStatus());
ipcMain.handle('claude:login', () => claudeLogin());
ipcMain.handle('claude:logout', () => claudeLogout());
ipcMain.handle('claude:models', () => listClaudeModels());

ipcMain.handle('permissions:openSettings', () => {
  openAccessibilitySettings();
});

ipcMain.handle('config:openDir', () => {
  shell.openPath(CONFIG_DIR);
});

// ── App bootstrap ─────────────────────────────────────────────────────────

app.setActivationPolicy('accessory'); // Menu Bar only, no Dock icon

app.whenReady().then(() => {
  log.info('[app] starting');
  ensureConfigDir();
  migrateLegacyPrompts(savePrompt);

  if (storeCorruption.wasCorrupted) {
    const backupName = storeCorruption.backupPath
      ? require('path').basename(storeCorruption.backupPath)
      : 'config.json.bak';
    log.warn(`[app] config was corrupted — restored defaults, backup: ${backupName}`);
    showToast('error', `Config corrupted — defaults restored. Backup: ${backupName}`);
    dismissToast(8000);
  }

  createTray(createSettingsWindow);

  const hotkey = store.get('hotkey');
  registerHotkey(hotkey, runEnhancement);

  preWarmInputWindow();

  if (!isAccessibilityGranted()) {
    log.warn('[app] Accessibility not granted — showing onboarding');
    createSettingsWindow();
  }

  nativeTheme.on('updated', () => {
    // tray icon auto-adapts via Template image
  });

  log.info('[app] ready');
});

app.on('will-quit', () => {
  unregisterAll();
});

// Prevent default quit on all windows closed (Menu Bar app stays alive)
app.on('window-all-closed', () => {
  // intentionally do nothing
});
