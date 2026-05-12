import { systemPreferences, shell } from 'electron';
import log from './logger';

const ACCESSIBILITY_URL = 'x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility';

export function isAccessibilityGranted(): boolean {
  return systemPreferences.isTrustedAccessibilityClient(false);
}

export function promptAccessibility(): void {
  log.info('[permissions] requesting Accessibility permission prompt');
  systemPreferences.isTrustedAccessibilityClient(true);
}

export function openAccessibilitySettings(): void {
  shell.openExternal(ACCESSIBILITY_URL);
}
