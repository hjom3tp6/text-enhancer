import { exec } from 'child_process';
import { promisify } from 'util';
import log from './logger';

const execAsync = promisify(exec);

function buildKeystroke(key: 'c' | 'v'): string {
  return [
    'tell application "System Events"',
    '  tell (first application process whose frontmost is true)',
    `    keystroke "${key}" using command down`,
    '  end tell',
    'end tell',
  ].join('\n');
}

// 200ms delay before ⌘C: ensures the previously focused app has regained
// focus after the global hotkey was captured by Electron.
const PRE_COPY_DELAY_MS = 200;

export async function simulateCopy(): Promise<void> {
  await new Promise(r => setTimeout(r, PRE_COPY_DELAY_MS));
  const { stderr } = await execAsync(`osascript << 'EOF'\n${buildKeystroke('c')}\nEOF`);
  if (stderr) log.warn('[keyboard] ⌘C stderr:', stderr);
  log.debug('[keyboard] ⌘C sent');
}

export async function getFrontmostApp(): Promise<string> {
  try {
    const { stdout } = await execAsync(
      `osascript -e 'tell application "System Events" to get name of first process whose frontmost is true'`
    );
    return stdout.trim();
  } catch {
    return '';
  }
}

export async function simulatePaste(targetApp?: string): Promise<void> {
  if (targetApp) {
    // re-activate target app in case toast window stole focus
    try {
      await execAsync(`osascript -e 'tell application "${targetApp}" to activate'`);
      await new Promise(r => setTimeout(r, 100));
    } catch { /* ignore — best effort */ }
  }
  const { stderr } = await execAsync(`osascript << 'EOF'\n${buildKeystroke('v')}\nEOF`);
  if (stderr) log.warn('[keyboard] ⌘V stderr:', stderr);
  log.debug('[keyboard] ⌘V sent');
}
