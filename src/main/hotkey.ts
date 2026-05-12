import { globalShortcut } from 'electron';
import log from './logger';

let currentHotkey = '';

export function registerHotkey(accelerator: string, callback: () => void): boolean {
  if (currentHotkey) {
    globalShortcut.unregister(currentHotkey);
  }

  const success = globalShortcut.register(accelerator, callback);
  if (success) {
    currentHotkey = accelerator;
    log.info(`[hotkey] registered: ${accelerator}`);
  } else {
    log.error(`[hotkey] failed to register: ${accelerator}`);
  }
  return success;
}

export function unregisterAll(): void {
  globalShortcut.unregisterAll();
  currentHotkey = '';
}
