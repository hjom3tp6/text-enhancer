import { clipboard } from 'electron';
import { simulateCopy, simulatePaste, getFrontmostApp } from './keyboard';
import { NoSelectionError } from './errors';
import log from './logger';

const SENTINEL_PREFIX = '__TEXT_ENHANCER_';
const POLL_INTERVAL_MS = 25;
const POLL_TIMEOUT_MS = 600;
// Extra wait after ⌘V before checking if paste completed
const POST_PASTE_WAIT_MS = 200;

function makeSentinel(): string {
  return `${SENTINEL_PREFIX}${Date.now()}__`;
}

export interface CaptureResult {
  text: string;
  sourceApp: string;
}

export async function captureSelectedText(): Promise<CaptureResult> {
  const sentinel = makeSentinel();
  clipboard.writeText(sentinel);

  await simulateCopy();

  // poll until clipboard changes from sentinel
  const start = Date.now();
  while (Date.now() - start < POLL_TIMEOUT_MS) {
    const current = clipboard.readText();
    if (current !== sentinel && current.length > 0) {
      const sourceApp = await getFrontmostApp();
      log.debug(`[clipboard] captured in ${Date.now() - start}ms from ${sourceApp}`);
      return { text: current, sourceApp };
    }
    await new Promise(r => setTimeout(r, POLL_INTERVAL_MS));
  }

  log.debug(`[clipboard] polling timeout after ${POLL_TIMEOUT_MS}ms`);
  throw new NoSelectionError();
}

export async function pasteText(text: string, originalClipboard: string, targetApp: string): Promise<void> {
  clipboard.writeText(text);
  await simulatePaste(targetApp);

  await new Promise(r => setTimeout(r, POST_PASTE_WAIT_MS));

  // only restore original if clipboard still has our result (race condition guard)
  const afterPaste = clipboard.readText();
  if (afterPaste === text) {
    clipboard.writeText(originalClipboard);
    log.debug('[clipboard] original restored');
  } else {
    log.debug('[clipboard] user copied something else — not restoring');
  }
}

export function backupClipboard(): string {
  return clipboard.readText();
}

export function restoreClipboard(text: string): void {
  clipboard.writeText(text);
}
