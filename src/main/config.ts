import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';

export const CONFIG_DIR = join(homedir(), '.config', 'text-enhancer');
const PROMPTS_DIR = join(CONFIG_DIR, 'prompts');

const DEFAULT_PROMPTS: Record<string, string> = {
  translate: `You are a professional translator.
- English text → translate to Traditional Chinese (繁體中文). Return ONLY the Chinese translation.
- Chinese text → translate to natural, professional English. Return ONLY the English translation.
- Mixed Chinese/English → translate entirely to English. Return ONLY the English translation.

Return ONLY the final result. No explanations, no quotes, no markdown formatting.`,

  correct: `You are a proofreader.
Correct all spelling mistakes, grammar errors, and punctuation.
- Chinese input → return corrected Traditional Chinese (繁體中文). Do NOT translate to English.
- English input → return corrected English. Do NOT translate to Chinese.
Preserve the original tone and meaning.

Return ONLY the corrected text. No explanations, no quotes, no markdown formatting.`,
};

export function ensureConfigDir(): void {
  if (!existsSync(CONFIG_DIR)) mkdirSync(CONFIG_DIR, { recursive: true });
  if (!existsSync(PROMPTS_DIR)) mkdirSync(PROMPTS_DIR, { recursive: true });

  for (const [mode, prompt] of Object.entries(DEFAULT_PROMPTS)) {
    const file = join(PROMPTS_DIR, `${mode}.txt`);
    if (!existsSync(file)) writeFileSync(file, prompt, 'utf-8');
  }
}

export function loadPrompt(mode: string): string {
  const file = join(PROMPTS_DIR, `${mode}.txt`);
  if (existsSync(file)) return readFileSync(file, 'utf-8').trim();
  return DEFAULT_PROMPTS[mode] ?? '';
}
