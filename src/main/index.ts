import { app, BrowserWindow, ipcMain, nativeTheme } from 'electron';
import { join } from 'path';
import log from './logger';
import { createTray } from './tray';
import { registerHotkey, unregisterAll } from './hotkey';
import { captureSelectedText, pasteText, backupClipboard, restoreClipboard } from './clipboard';
import { enhanceText } from './api';
import { loadApiKey, saveApiKey } from './secrets';
import store from './store';
import { isAccessibilityGranted, openAccessibilitySettings } from './permissions';
import {
  NoSelectionError,
  NetworkError,
  AuthError,
  QuotaError,
  TimeoutError,
} from './errors';

// ── Window management ─────────────────────────────────────────────────────

let settingsWindow: BrowserWindow | null = null;
let toastWindow: BrowserWindow | null = null;

function createSettingsWindow(): void {
  if (settingsWindow) {
    settingsWindow.focus();
    return;
  }

  settingsWindow = new BrowserWindow({
    width: 480,
    height: 400,
    title: 'Text Enhancer — Settings',
    resizable: false,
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

// ── Core enhancement flow ─────────────────────────────────────────────────

async function runEnhancement(): Promise<void> {
  log.info('[flow] hotkey triggered');

  if (!isAccessibilityGranted()) {
    log.warn('[flow] Accessibility not granted');
    showToast('error', 'Accessibility permission required. Click to open Settings.');
    dismissToast(5000);
    return;
  }

  const apiKey = loadApiKey();
  if (!apiKey) {
    log.warn('[flow] no API key configured');
    showToast('error', 'No API key. Open Settings to configure.');
    dismissToast(5000);
    return;
  }

  const model = store.get('model');
  const originalClipboard = backupClipboard();

  try {
    const { text: selectedText, sourceApp } = await captureSelectedText();
    log.info(`[flow] captured ${selectedText.length} chars from ${sourceApp}`);

    showToast('processing', 'Enhancing...');

    const result = await enhanceText(selectedText, apiKey, model);
    log.info('[flow] enhancement complete');

    await pasteText(result, originalClipboard, sourceApp);
    showToast('success', 'Done ✓');
    dismissToast(1500);

  } catch (err) {
    restoreClipboard(originalClipboard);
    log.error('[flow] error:', err);

    if (err instanceof NoSelectionError) {
      showToast('error', 'No text selected');
    } else if (err instanceof AuthError) {
      showToast('error', 'Invalid API key — check Settings');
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
}

// ── IPC handlers ──────────────────────────────────────────────────────────

ipcMain.handle('settings:get', () => ({
  hotkey: store.get('hotkey'),
  model: store.get('model'),
  hasApiKey: !!loadApiKey(),
}));

ipcMain.handle('settings:save', (_event, { apiKey, model, hotkey }: {
  apiKey?: string;
  model: string;
  hotkey: string;
}) => {
  if (apiKey !== undefined) saveApiKey(apiKey);
  store.set('model', model);
  store.set('hotkey', hotkey);

  // re-register hotkey if changed
  registerHotkey(hotkey, runEnhancement);
  log.info('[ipc] settings saved');
});

ipcMain.handle('permissions:openSettings', () => {
  openAccessibilitySettings();
});

// ── App bootstrap ─────────────────────────────────────────────────────────

app.setActivationPolicy('accessory'); // Menu Bar only, no Dock icon

app.whenReady().then(() => {
  log.info('[app] starting');

  createTray(createSettingsWindow);

  const hotkey = store.get('hotkey');
  registerHotkey(hotkey, runEnhancement);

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
