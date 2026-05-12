import { safeStorage } from 'electron';
import store from './store';

const KEY = 'encryptedApiKey';

export function saveApiKey(plaintext: string): void {
  if (!safeStorage.isEncryptionAvailable()) {
    // fallback: store as-is (dev environments without keychain)
    store.set(KEY as never, plaintext);
    return;
  }
  const encrypted = safeStorage.encryptString(plaintext);
  store.set(KEY as never, encrypted.toString('base64'));
}

export function loadApiKey(): string {
  // dev convenience: env var takes precedence
  const envKey = process.env['OPENROUTER_API_KEY'];
  if (envKey) return envKey;

  const stored = store.get(KEY as never, '') as string;
  if (!stored) return '';

  if (!safeStorage.isEncryptionAvailable()) return stored;

  try {
    const buf = Buffer.from(stored, 'base64');
    return safeStorage.decryptString(buf);
  } catch {
    return '';
  }
}
