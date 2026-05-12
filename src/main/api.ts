import { classifyApiError, TimeoutError } from './errors';
import log from './logger';

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const API_TIMEOUT_MS = 30_000;

const SYSTEM_PROMPT = `You are a text enhancement assistant.
Analyze the input and automatically decide the best action:

- Chinese text (with or without typos):
  correct any typos/errors, then translate to natural, professional English.
  Return ONLY the English translation.
- English text:
  correct grammar and improve clarity and naturalness. Keep the original tone.
  Return ONLY the improved English text.
- Mixed text:
  treat the dominant language as the base and apply the rule above.

Return ONLY the final result. No explanations, no quotes, no markdown formatting.`;

export async function enhanceText(text: string, apiKey: string, model: string): Promise<string> {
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
          { role: 'system', content: SYSTEM_PROMPT },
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
