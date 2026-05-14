import { existsSync, mkdirSync, writeFileSync, readFileSync, unlinkSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';
import log from './logger';

export const CONFIG_DIR = join(homedir(), '.config', 'text-enhancer');
const PROMPTS_DIR = join(CONFIG_DIR, 'prompts');

export const DEFAULT_PROMPTS: Record<string, string> = {
  translate: `You are a professional translator.
- English text → translate to Traditional Chinese (繁體中文). Return ONLY the Chinese translation.
- Chinese text → translate to natural, professional English. Return ONLY the English translation.
- Mixed Chinese/English → translate entirely to English. Return ONLY the English translation.

Return ONLY the final result. No explanations, no quotes, no markdown formatting.`,

  correct: `You are a proofreader.
- Chinese input → Fix ONLY typos caused by phonetic (pinyin/zhuyin) input: wrong homophones or near-homophones (e.g. 再→在, 以→已, 處裡→處理, 嗯等→等等). Do NOT change punctuation, tone, style, or sentence structure. Return corrected Traditional Chinese (繁體中文). Do NOT translate to English.
- English input → Correct spelling and grammar errors. Do NOT translate to Chinese.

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

export function savePrompt(modeId: string, content: string): void {
  const file = join(PROMPTS_DIR, `${modeId}.txt`);
  writeFileSync(file, content, 'utf-8');
}

export function deletePrompt(modeId: string): void {
  const file = join(PROMPTS_DIR, `${modeId}.txt`);
  try {
    if (existsSync(file)) unlinkSync(file);
  } catch (err) {
    log.warn(`[config] failed to delete prompt file for ${modeId}:`, err);
  }
}

export function loadAllPrompts(modeIds: string[]): Record<string, string> {
  const result: Record<string, string> = {};
  for (const id of modeIds) {
    result[id] = loadPrompt(id);
  }
  return result;
}
