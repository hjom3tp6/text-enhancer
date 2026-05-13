import Store from 'electron-store';
import { existsSync, renameSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';

export interface ModeConfig {
  id: string;
  label: string;
  placeholder: string;
  prompt: string;
  enabled: boolean;
  isBuiltIn: boolean;
}

export const DEFAULT_MODES: ModeConfig[] = [
  {
    id: 'translate',
    label: 'TRANSLATE',
    placeholder: 'EN → 繁中  |  中文 → EN  |  mixed → EN',
    prompt: `You are a professional translator.
- English text → translate to Traditional Chinese (繁體中文). Return ONLY the Chinese translation.
- Chinese text → translate to natural, professional English. Return ONLY the English translation.
- Mixed Chinese/English → translate entirely to English. Return ONLY the English translation.

Return ONLY the final result. No explanations, no quotes, no markdown formatting.`,
    enabled: true,
    isBuiltIn: true,
  },
  {
    id: 'correct',
    label: 'CORRECT',
    placeholder: '繁中 → corrected 繁中  |  EN → corrected EN',
    prompt: `You are a proofreader.
Correct all spelling mistakes, grammar errors, and punctuation.
- Chinese input → return corrected Traditional Chinese (繁體中文). Do NOT translate to English.
- English input → return corrected English. Do NOT translate to Chinese.
Preserve the original tone and meaning.

Return ONLY the corrected text. No explanations, no quotes, no markdown formatting.`,
    enabled: true,
    isBuiltIn: true,
  },
];

interface StoreSchema {
  hotkey: string;
  model: string;
  modes: ModeConfig[];
  defaultMode: string;
}

const STORE_OPTIONS = {
  cwd: join(homedir(), '.config', 'text-enhancer'),
  defaults: {
    hotkey: 'Option+Space',
    model: 'google/gemini-2.5-flash-lite',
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
