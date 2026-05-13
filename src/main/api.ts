import { classifyApiError, TimeoutError } from './errors';
import { loadPrompt } from './config';
import log from './logger';

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const API_TIMEOUT_MS = 30_000;

export type Mode = 'translate' | 'correct';

export async function enhanceText(text: string, apiKey: string, model: string, mode: Mode = 'translate'): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

  log.debug(`[api] calling ${model}, text length: ${text.length}`);
  const start = Date.now();

  try {
    const response = await fetch(OPENROUTER_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: loadPrompt(mode) },
          { role: 'user', content: text },
        ],
        max_tokens: 1024,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const body = await response.text();
      throw classifyApiError(response.status, body);
    }

    const data = await response.json() as {
      choices: Array<{ message: { content: string } }>;
    };
    const result = data.choices[0]?.message?.content?.trim() ?? '';
    log.debug(`[api] response in ${Date.now() - start}ms`);
    return result;

  } catch (err) {
    if ((err as Error).name === 'AbortError') {
      throw new TimeoutError(`Request timed out after ${API_TIMEOUT_MS}ms`);
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}
