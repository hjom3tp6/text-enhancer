import { exec } from 'child_process';
import { promisify } from 'util';
import log from './logger';

const execAsync = promisify(exec);

// 200ms: let the previously focused app fully regain focus after Electron
// captures the global hotkey event.
const PRE_COPY_DELAY_MS = 200;

const COPY_SCRIPT = [
  'tell application "System Events"',
  '  tell (first application process whose frontmost is true)',
  '    keystroke "c" using command down',
  '  end tell',
  'end tell',
].join('\n');

function buildPasteScript(processName: string): string {
  return [
    'tell application "System Events"',
    `  tell process "${processName}"`,
    '    keystroke "v" using command down',
    '  end tell',
    'end tell',
  ].join('\n');
}

// Returns process name of the current frontmost app.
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

// Uses "first frontmost process" — fastest path, no app-name lookup needed.
// The 200ms delay gives the target app time to regain focus.
export async function simulateCopy(): Promise<void> {
  await new Promise(r => setTimeout(r, PRE_COPY_DELAY_MS));
  const { stderr } = await execAsync(`osascript << 'EOF'\n${COPY_SCRIPT}\nEOF`);
  if (stderr) log.warn('[keyboard] ⌘C stderr:', stderr);
  log.debug('[keyboard] ⌘C sent');
}

// Re-activates the target app by process name and sends ⌘V.
// Uses System Events to activate (works with process name, unlike
// "tell application X to activate" which requires bundle name).
export async function simulatePaste(targetApp: string): Promise<void> {
  log.debug(`[keyboard] ⌘V → ${targetApp}`);
  const script = [
    'tell application "System Events"',
    `  set frontmost of process "${targetApp}" to true`,
    '  delay 0.2',
    `  tell process "${targetApp}"`,
    '    key code 9 using command down',
    '  end tell',
    'end tell',
  ].join('\n');
  const { stderr } = await execAsync(`osascript << 'EOF'\n${script}\nEOF`);
  if (stderr) log.warn('[keyboard] ⌘V stderr:', stderr);
  log.debug('[keyboard] ⌘V sent');
}
