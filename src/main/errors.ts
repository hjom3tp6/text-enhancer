export class NetworkError extends Error {
  constructor(message: string) { super(message); this.name = 'NetworkError'; }
}
export class AuthError extends Error {
  constructor(message: string) { super(message); this.name = 'AuthError'; }
}
export class QuotaError extends Error {
  constructor(message: string) { super(message); this.name = 'QuotaError'; }
}
export class TimeoutError extends Error {
  constructor(message: string) { super(message); this.name = 'TimeoutError'; }
}
export class NoSelectionError extends Error {
  constructor() { super('No text selected'); this.name = 'NoSelectionError'; }
}
export class ClaudeCliMissingError extends Error {
  constructor() { super('Claude Code CLI not found'); this.name = 'ClaudeCliMissingError'; }
}

export function classifyApiError(status: number, body: string): Error {
  if (status === 401 || status === 403) return new AuthError(`Auth failed (${status}): ${body}`);
  if (status === 429) return new QuotaError(`Quota exceeded (429): ${body}`);
  if (status >= 500) return new NetworkError(`Server error (${status}): ${body}`);
  return new Error(`API error (${status}): ${body}`);
}
