import Store from 'electron-store';
import { existsSync, renameSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';

export interface ModeConfig {
  id: string;
  label: string;
  placeholder: string;
  enabled: boolean;
  isBuiltIn: boolean;
}

export const DEFAULT_MODES: ModeConfig[] = [
  {
    id: 'translate',
    label: 'TRANSLATE',
    placeholder: 'EN → 繁中  |  中文 → EN  |  mixed → EN',
    enabled: true,
    isBuiltIn: true,
  },
  {
    id: 'correct',
    label: 'CORRECT',
    placeholder: '繁中 → corrected 繁中  |  EN → corrected EN',
    enabled: true,
    isBuiltIn: true,
  },
];

export type Provider = 'openrouter' | 'claude';

interface StoreSchema {
  hotkey: string;
  provider: Provider;
  model: string;
  claudeModel: string;
  modes: ModeConfig[];
  defaultMode: string;
}

const STORE_OPTIONS = {
  cwd: join(homedir(), '.config', 'text-enhancer'),
  defaults: {
    hotkey: 'Option+Space',
    provider: 'openrouter' as Provider,
    model: 'google/gemini-2.5-flash-lite',
    claudeModel: 'haiku',
    modes: DEFAULT_MODES,
    defaultMode: 'correct',
  },
} as const;

export const storeCorruption: { wasCorrupted: boolean; backupPath: string | null } = {
  wasCorrupted: false,
  backupPath: null,
};

let store: Store<StoreSchema>;
try {
  store = new Store<StoreSchema>(STORE_OPTIONS);
} catch {
  const configFile = join(homedir(), '.config', 'text-enhancer', 'config.json');
  if (existsSync(configFile)) {
    const backupPath = `${configFile}.bak.${Date.now()}`;
    renameSync(configFile, backupPath);
    storeCorruption.wasCorrupted = true;
    storeCorruption.backupPath = backupPath;
  }
  store = new Store<StoreSchema>(STORE_OPTIONS);
}

export default store;

export function migrateLegacyPrompts(
  savePromptFn: (id: string, content: string) => void
): void {
  const modes = store.get('modes') as Array<ModeConfig & { prompt?: string }>;
  let mutated = false;
  const cleaned = modes.map(m => {
    if (typeof m.prompt === 'string' && m.prompt.length > 0) {
      savePromptFn(m.id, m.prompt);
      mutated = true;
      const { prompt: _drop, ...rest } = m;
      return rest as ModeConfig;
    }
    return m;
  });
  if (mutated) store.set('modes', cleaned);
}
